// Presentation only. Reads villager state and draws on the canvas. Nothing here is saved or written back
// into the world, so rules, save bytes, and world hashes stay as they are.
//
// Three tells, all meant to stay quiet:
//   posture  a small change of step rate, bob, and shoulder/head, plus a turn toward a conversation or quiet company
//   beats    a mark that lives about a second and a half, for a telling, a mediation, a shared meal, or quiet company
//   lens     while one villager is selected, a faint ground arc to their errand and to one or two strong bonds or rivals
import { sameSpace } from '../sim/habitation';
import { QUIET_FROM, QUIET_REACH, quietCompanyPartOn } from '../sim/quiet_company';
import { runsRulesVersion } from '../sim/rulesversion';
import type { Commitment, Conversation, Person, Relation, World } from '../sim/types';
import { clamp } from '../sim/util';
import { project } from './iso';

const TELL_LIFE = 1.6;
const TELL_CAP = 2;
const TELL_GAP = 8;
const QUIET_GAP = 36;

export interface Posture {
  /** how fast the walk cycle advances with the ground covered; 1 is unchanged */
  cadence: number;
  /** scales the existing bob */
  bob: number;
  /** scales the fore-aft step */
  stride: number;
  lean: number;
  head: number;
  shoulder: number;
}

/** A small, continuous lean on top of the walk the animation already chose. */
export function postureOf(p: Person, tick: number): Posture {
  const energy = p.needs.energy;
  const mood = p.mood?.level ?? 0;
  const fever = p.illness ? clamp(p.illness.severity / 80, 0, 1) : 0;
  const grief = p.lifeEvent?.kind === 'bereaved' && p.lifeEvent.until > tick ? 1 : 0;
  const tired = clamp((58 - energy) / 58, 0, 1);
  const lift = clamp(mood / 40, -1, 1);
  // The named walks and the fever/grief overlay already carry the strong pose. Keep this layer a hint then.
  const owned = energy < 25 || mood <= -12 || fever > 0.34 || grief === 1;
  const k = owned ? 0.35 : 1;
  return {
    cadence: clamp(1 - 0.14 * tired - 0.08 * fever - 0.1 * grief + 0.06 * Math.max(0, lift), 0.8, 1.08),
    bob: clamp(1 + k * (-0.28 * tired + 0.16 * lift - 0.12 * grief), 0.7, 1.2),
    stride: clamp(1 - k * (0.12 * tired + 0.06 * fever), 0.84, 1),
    lean: k * (0.022 * tired + 0.016 * grief - 0.01 * Math.max(0, lift)),
    head: k * (-1.15 * tired - 0.85 * grief - 0.7 * fever + 0.55 * Math.max(0, lift)),
    shoulder: k * (0.9 * tired + 0.55 * grief + 0.65 * fever),
  };
}

const RESTING = ['rest', 'warm', 'eat', 'eat_store', 'drink'];

/** The same rest the quiet-company rule uses, read here so the renderer never calls the rule that writes needs. */
function atRest(p: Person): boolean {
  if (!p.alive || p.pose === 'sleep') return false;
  const a = p.activity;
  return !a || (a.phase === 'work' && a.kind !== 'sleep' && (!!a.blocked || RESTING.includes(a.kind)));
}

function quietOn(world: World): boolean {
  return quietCompanyPartOn('quiet') && world.settings.dynamics === 'rich' && runsRulesVersion(world, QUIET_FROM);
}

export interface CompanyFace {
  x: number;
  y: number;
  quiet: boolean;
}

/** Who this person is with: the other half of a conversation, or the nearest person sharing quiet company. */
export function companyFace(world: World, p: Person, conv: Conversation | undefined): CompanyFace | null {
  if (!p.alive || p.pose === 'sleep') return null;
  if (conv) {
    const otherId = conv.a === p.id ? conv.b : conv.a;
    const other = world.byId.get(otherId);
    if (other && other.ent === 'person' && other.alive) {
      const q = other as Person;
      if (Math.hypot(q.x - p.x, q.y - p.y) < 8) return { x: q.x, y: q.y, quiet: false };
    }
  }
  if (!quietOn(world) || !atRest(p)) return null;
  let best: Person | null = null;
  let bestD = QUIET_REACH;
  for (const q of world.persons) {
    if (q.id === p.id || !atRest(q) || !sameSpace(world, p, q)) continue;
    const d = Math.hypot(q.x - p.x, q.y - p.y);
    if (d <= bestD) { best = q; bestD = d; }
  }
  return best ? { x: best.x, y: best.y, quiet: true } : null;
}

export interface HandoverFace {
  x: number;
  y: number;
  role: 'give' | 'receive';
  /** 0 at the side, 1 in the middle of passing something across. */
  reach: number;
}

function giftLine(text: string): 'give' | 'thanks' | null {
  if (
    text.startsWith('Thank you')
    || text.startsWith('Bless you,')
    || text.startsWith('I owe you one,')
    || text.startsWith('That helps a lot')
    || text.startsWith('I would not be here but for ')
  ) return 'thanks';
  if (
    text.startsWith('Here, take ')
    || text.startsWith('Of course')
    || text.startsWith('Take it, you need it more')
    || text.startsWith('You look hungry')
    || text.startsWith('Here, ')
    || text.startsWith('Have some ')
  ) return 'give';
  return null;
}

function handoverReach(progress: number, duration: number, phase: string): number {
  const span = duration > 0 ? duration : 1;
  const k = Math.min(1, Math.max(0, progress / span));
  if (phase === 'travel') return 0.15;
  if (k < 0.2) return k / 0.2;
  if (k > 0.75) return Math.max(0, (1 - k) / 0.25);
  return 1;
}

function alivePerson(world: World, id: number): Person | null {
  const e = world.byId.get(id);
  return e && e.ent === 'person' && (e as Person).alive ? e as Person : null;
}

/**
 * A gift, a delivery, or a thanks said to someone within reach.
 * Both people get the other's place, so the picture can turn them toward each other.
 */
export function handoverFace(world: World, p: Person): HandoverFace | null {
  if (!p.alive || p.pose === 'sleep') return null;
  const close = (q: Person): boolean => {
    const d = Math.hypot(q.x - p.x, q.y - p.y);
    return d > 0.05 && d < 3.6;
  };
  const mine = p.activity;
  if (mine && mine.kind === 'give' && mine.targetType === 'person' && (mine.phase === 'work' || mine.phase === 'travel')) {
    const other = alivePerson(world, mine.targetId);
    if (other && close(other)) {
      return { x: other.x, y: other.y, role: 'give', reach: handoverReach(mine.progress, mine.duration, mine.phase) };
    }
  }
  for (const q of world.persons) {
    if (q.id === p.id || !q.alive) continue;
    const qa = q.activity;
    if (!qa || qa.kind !== 'give' || qa.targetType !== 'person' || qa.targetId !== p.id) continue;
    if ((qa.phase !== 'work' && qa.phase !== 'travel') || !close(q)) continue;
    return { x: q.x, y: q.y, role: 'receive', reach: handoverReach(qa.progress, qa.duration, qa.phase) };
  }
  const sp = p.speech;
  if (sp && sp.until > world.tick && p.convId) {
    const kind = giftLine(sp.text);
    const conv = kind ? world.conversations.find((c) => c.id === p.convId) : undefined;
    if (kind && conv) {
      const other = alivePerson(world, conv.a === p.id ? conv.b : conv.a);
      if (other && close(other)) {
        return { x: other.x, y: other.y, role: kind === 'thanks' ? 'receive' : 'give', reach: 0.85 };
      }
    }
  }
  return null;
}

export interface Beat {
  key: string;
  kind: 'tell' | 'meal' | 'quiet' | 'mediate';
  aId: number;
  bId: number;
  ax: number;
  ay: number;
  bx: number;
  by: number;
}

function pointOf(world: World, id: number): { x: number; y: number } | null {
  const e = world.byId.get(id);
  if (!e) return null;
  if (e.ent === 'person') return (e as Person).alive ? { x: (e as Person).x, y: (e as Person).y } : null;
  if (e.ent === 'building' || e.ent === 'site') return { x: e.x + e.w / 2, y: e.y + e.h / 2 };
  if ('x' in e && 'y' in e) return { x: (e as { x: number; y: number }).x, y: (e as { x: number; y: number }).y };
  return null;
}

function personAt(world: World, id: number): Person | null {
  const e = world.byId.get(id);
  return e && e.ent === 'person' && (e as Person).alive ? e as Person : null;
}

/** A long line just begun, in a conversation whose point is passing something on. Ordinary short chat is left alone. */
function telling(conv: Conversation, speaker: Person, tick: number): boolean {
  const sp = speaker.speech;
  if (!sp || sp.until <= tick || (sp.kind !== 'say' && sp.kind !== 'warn')) return false;
  const left = sp.until - tick;
  if (conv.purpose === 'info' || conv.purpose === 'ask_info' || conv.purpose === 'report') return left > 20;
  return conv.purpose === 'chat' && sp.kind === 'say' && left >= 50;
}

function errandPoint(world: World, p: Person): { id: number; x: number; y: number } | null {
  const open = p.commitments.find((c) => c.status === 'active');
  const fromCommitment = (c: Commitment): { id: number; x: number; y: number } | null => {
    if (c.destId) {
      const at = pointOf(world, c.destId);
      if (at) return { id: c.destId, ...at };
    }
    if (c.to) {
      const at = pointOf(world, c.to);
      if (at) return { id: c.to, ...at };
    }
    return null;
  };
  if (open) {
    const at = fromCommitment(open);
    if (at && Math.hypot(at.x - p.x, at.y - p.y) > 0.8) return at;
  }
  const a = p.activity;
  if (!a) return null;
  if (a.targetId) {
    const at = pointOf(world, a.targetId);
    if (at && Math.hypot(at.x - p.x, at.y - p.y) > 0.8) return { id: a.targetId, ...at };
  }
  if ((a.phase === 'travel' || a.phase === 'work') && Number.isFinite(a.spotX) && Number.isFinite(a.spotY) && Math.hypot(a.spotX - p.x, a.spotY - p.y) > 1.2) {
    return { id: 0, x: a.spotX, y: a.spotY };
  }
  return null;
}

export interface StoryMark {
  kind: 'errand' | 'bond' | 'rival';
  id: number;
  x: number;
  y: number;
}

function bondScore(r: Relation): number {
  const kin = r.kin === 'partner' || r.kin === 'child' || r.kin === 'parent' || r.kin === 'sibling' ? 24 : 0;
  return r.affinity + kin;
}

function rivalScore(r: Relation): number {
  const grievance = r.grievance?.weight ?? 0;
  return Math.max(grievance, r.affinity <= -38 ? -r.affinity : 0);
}

/** The errand, then at most two strong bonds or rivals. Weak acquaintance draws nothing. */
export function storyMarks(world: World, p: Person): StoryMark[] {
  const marks: StoryMark[] = [];
  const errand = errandPoint(world, p);
  if (errand) marks.push({ kind: 'errand', ...errand });
  const bonds: StoryMark[] = [];
  const rivals: StoryMark[] = [];
  for (const key of Object.keys(p.relations)) {
    const id = Number(key);
    const rel = p.relations[id];
    if (!rel) continue;
    const who = personAt(world, id);
    if (!who || Math.hypot(who.x - p.x, who.y - p.y) > 36) continue;
    const bond = bondScore(rel);
    const rival = rivalScore(rel);
    if (rival >= 28 && rival >= bond) rivals.push({ kind: 'rival', id, x: who.x, y: who.y });
    else if (bond >= 32) bonds.push({ kind: 'bond', id, x: who.x, y: who.y });
  }
  bonds.sort((a, b) => bondScore(p.relations[b.id]) - bondScore(p.relations[a.id]));
  rivals.sort((a, b) => rivalScore(p.relations[b.id]) - rivalScore(p.relations[a.id]));
  if (bonds[0]) marks.push(bonds[0]);
  if (rivals[0]) marks.push(rivals[0]);
  else if (bonds[1]) marks.push(bonds[1]);
  return marks;
}

/** High-signal beats only. The deck decides which of these may show. */
export function collectBeats(world: World): Beat[] {
  const beats: Beat[] = [];
  const tick = world.tick;
  for (const conv of world.conversations) {
    const a = personAt(world, conv.a);
    const b = personAt(world, conv.b);
    if (!a || !b) continue;
    if (conv.purpose === 'mediate') {
      beats.push({ key: `med:${conv.id}`, kind: 'mediate', aId: a.id, bId: b.id, ax: a.x, ay: a.y, bx: b.x, by: b.y });
      continue;
    }
    const speaker = telling(conv, a, tick) ? a : telling(conv, b, tick) ? b : null;
    if (!speaker) continue;
    const other = speaker.id === a.id ? b : a;
    const sp = speaker.speech!;
    beats.push({
      key: `tell:${speaker.id}:${sp.until}`, kind: 'tell',
      aId: speaker.id, bId: other.id, ax: speaker.x, ay: speaker.y, bx: other.x, by: other.y,
    });
  }
  for (const meal of world.meals) {
    if (meal.status !== 'eating') continue;
    const company = Math.max(meal.arrived.length, meal.ate.length);
    if (company < 2) continue;
    beats.push({ key: `meal:${meal.id}`, kind: 'meal', aId: 0, bId: 0, ax: meal.x, ay: meal.y, bx: meal.x, by: meal.y });
  }
  if (quietOn(world)) {
    const busy = new Set<number>();
    for (const conv of world.conversations) { busy.add(conv.a); busy.add(conv.b); }
    for (const meal of world.meals) {
      if (meal.status !== 'eating') continue;
      for (const id of meal.arrived) busy.add(id);
      for (const id of meal.ate) busy.add(id);
    }
    let best: Beat | null = null;
    let bestD = QUIET_REACH;
    for (const p of world.persons) {
      if (!atRest(p) || busy.has(p.id)) continue;
      for (const q of world.persons) {
        if (q.id <= p.id || !atRest(q) || busy.has(q.id) || !sameSpace(world, p, q)) continue;
        const d = Math.hypot(q.x - p.x, q.y - p.y);
        if (d <= bestD) {
          bestD = d;
          best = { key: `quiet:${p.id}:${q.id}`, kind: 'quiet', aId: p.id, bId: q.id, ax: p.x, ay: p.y, bx: q.x, by: q.y };
        }
      }
    }
    if (best) beats.push(best);
  }
  return beats;
}

interface LiveBeat extends Beat {
  born: number;
}

/** Remembers which beats have already had their moment, so a meal or a mediation does not glow for its whole life. */
export class SocialCues {
  private live: LiveBeat[] = [];
  private seen = new Map<string, number>();
  private lastTell = -999;

  reset(): void {
    this.live = [];
    this.seen.clear();
    this.lastTell = -999;
  }

  update(world: World, simT: number): void {
    this.live = this.live.filter((c) => simT - c.born < TELL_LIFE);
    for (const beat of collectBeats(world)) {
      if (this.live.length >= TELL_CAP) break;
      if (this.live.some((c) => c.kind === beat.kind || c.key === beat.key)) continue;
      if (beat.kind === 'meal' || beat.kind === 'mediate') {
        if (this.seen.has(beat.key)) continue;
      } else {
        const prev = this.seen.get(beat.key) ?? -999;
        const gap = beat.kind === 'tell' ? TELL_GAP : QUIET_GAP;
        if (simT - prev < gap) continue;
        if (beat.kind === 'tell' && simT - this.lastTell < TELL_GAP) continue;
      }
      this.seen.set(beat.key, simT);
      if (beat.kind === 'tell') this.lastTell = simT;
      this.live.push({ ...beat, born: simT });
    }
  }

  get shown(): number { return this.live.length; }

  draw(ctx: CanvasRenderingContext2D, world: World, alphaT: number, simT: number): void {
    for (const cue of this.live) drawBeat(ctx, world, cue, alphaT, simT);
  }
}

function fadeOf(simT: number, born: number): number {
  const u = clamp((simT - born) / TELL_LIFE, 0, 1);
  return Math.sin(u * Math.PI);
}

function livePoint(world: World, id: number, x: number, y: number, alphaT: number): { x: number; y: number } {
  if (!id) return { x, y };
  const e = world.byId.get(id);
  if (!e || e.ent !== 'person') return { x, y };
  const p = e as Person;
  return { x: p.px + (p.x - p.px) * alphaT, y: p.py + (p.y - p.py) * alphaT };
}

function drawBeat(ctx: CanvasRenderingContext2D, world: World, cue: LiveBeat, alphaT: number, simT: number): void {
  const fade = fadeOf(simT, cue.born);
  if (fade <= 0.02) return;
  const a = livePoint(world, cue.aId, cue.ax, cue.ay, alphaT);
  const b = livePoint(world, cue.bId, cue.bx, cue.by, alphaT);
  ctx.save();
  if (cue.kind === 'meal') {
    const s = project(a.x, a.y);
    ctx.fillStyle = `rgba(214,156,78,${0.16 * fade})`;
    ctx.beginPath();
    ctx.ellipse(s.sx, s.sy + 2, 16, 7, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (cue.kind === 'tell') {
    const u = clamp((simT - cue.born) / TELL_LIFE, 0, 1);
    const x = a.x + (b.x - a.x) * u;
    const y = a.y + (b.y - a.y) * u;
    const s = project(x, y);
    ctx.fillStyle = `rgba(220,210,170,${0.45 * fade})`;
    ctx.beginPath();
    ctx.arc(s.sx, s.sy - 10, 2.1, 0, Math.PI * 2);
    ctx.fill();
  } else {
    const color = cue.kind === 'mediate' ? `rgba(150,168,186,${0.28 * fade})` : `rgba(150,168,158,${0.22 * fade})`;
    strokeArc(ctx, a.x, a.y, b.x, b.y, color, 8);
  }
  ctx.restore();
}

function strokeArc(ctx: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number, color: string, lift: number): void {
  const a = project(x0, y0);
  const b = project(x1, y1);
  const span = Math.hypot(b.sx - a.sx, b.sy - a.sy);
  if (span < 4) return;
  const mx = (a.sx + b.sx) / 2;
  const my = (a.sy + b.sy) / 2 - Math.min(lift, span * 0.12);
  ctx.beginPath();
  ctx.moveTo(a.sx, a.sy + 2);
  ctx.quadraticCurveTo(mx, my, b.sx, b.sy + 2);
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.15;
  ctx.setLineDash([3, 6]);
  ctx.stroke();
  ctx.setLineDash([]);
}

const LENS_COLOR = {
  errand: '214,186,120',
  bond: '168,196,154',
  rival: '176,112,104',
};

/** Faint arcs from the selected villager. No words. */
export function drawStoryLens(ctx: CanvasRenderingContext2D, world: World, p: Person, alphaT: number, simT: number): void {
  const from = { x: p.px + (p.x - p.px) * alphaT, y: p.py + (p.y - p.py) * alphaT };
  ctx.save();
  for (const mark of storyMarks(world, p)) {
    const at = mark.id ? livePoint(world, mark.id, mark.x, mark.y, alphaT) : mark;
    const dist = Math.hypot(at.x - from.x, at.y - from.y);
    if (dist < 0.8 || dist > (mark.kind === 'errand' ? 48 : 36)) continue;
    const fade = 0.22 + 0.05 * Math.sin(simT * 1.6 + p.id);
    strokeArc(ctx, from.x, from.y, at.x, at.y, `rgba(${LENS_COLOR[mark.kind]},${fade})`, mark.kind === 'errand' ? 14 : 10);
    const end = project(at.x, at.y);
    ctx.fillStyle = `rgba(${LENS_COLOR[mark.kind]},${fade + 0.08})`;
    ctx.beginPath();
    ctx.arc(end.sx, end.sy + 2, mark.kind === 'rival' ? 1.7 : 2.1, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}
