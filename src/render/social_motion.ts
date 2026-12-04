// Presentation only. Fire-side posture and conversation gesture, read from the record the
// animation already chose. Nothing here is saved or written back, and no random number is drawn.
// Time is simulation seconds (`simT`), so a pause freezes the motion and a replay repeats it.
import { stageOf } from '../sim/people';
import type { Building, Conversation, Person, World } from '../sim/types';
import { R } from './rig';
import type { Rig } from './rig';
import { companyFace } from './tells';

/** How often a sitter's posture may change, in simulation seconds (about 8s at 10 ticks a second). */
export const BUCKET_SECONDS = 8;
const FIRE_NEAR = 8;
const SONG_TICKS = 140;
const COMPANY_NEAR = 14;

export type FireSeat = 'palms' | 'rub' | 'recline' | 'glance' | 'poke' | 'fidget';
export type SocialTone = 'warm' | 'tense' | 'teach' | 'comfort';
export type TalkRole = 'speaker' | 'listener';

export interface TalkPose {
  tone: SocialTone;
  role: TalkRole;
  lean: number;
  head: number;
  elbows: number;
  /** Hands open (warm) or held in (tense). */
  spread: number;
  /** Listener nod, 0..1, following the speaker's wave. */
  nod: number;
  bob: number;
  /** Speaker's demonstrating hand. Listeners stay near 0. */
  point: number;
  mouth: number;
}

const TEACH_PURPOSE = new Set(['teach_technique', 'learn_technique', 'learn_foraging', 'learn_skill', 'info', 'ask_info', 'report']);
const TENSE_PURPOSE = new Set(['warn', 'mediate', 'cancel_request', 'cancel_meeting']);
const CYCLE: FireSeat[] = ['palms', 'recline', 'glance', 'rub'];

export function timeBucket(simT: number): number {
  return Math.floor(simT / BUCKET_SECONDS);
}

/** 0..1. Different for each person, and different again in the next bucket. */
export function personPhase(id: number, bucket: number): number {
  const x = Math.sin(id * 12.9898 + bucket * 78.233) * 43758.5453;
  return x - Math.floor(x);
}

function people(world: World): Person[] {
  return world.persons ?? [];
}

function buildings(world: World): Building[] {
  return world.buildings ?? [];
}

function partner(world: World, p: Person, conv: Conversation | undefined): Person | null {
  if (!conv || !world.byId) return null;
  const id = conv.a === p.id ? conv.b : conv.a;
  const e = world.byId.get(id);
  return e && e.ent === 'person' ? e as Person : null;
}

function dist(p: Person, x: number, y: number): number {
  return Math.hypot(p.x - x, p.y - y);
}

function firePoint(b: Building): { x: number; y: number } {
  return { x: b.x + b.w / 2, y: b.y + b.h / 2 };
}

function nearestLitFire(world: World, p: Person): { x: number; y: number; d: number } | null {
  let best: { x: number; y: number; d: number } | null = null;
  for (const b of buildings(world)) {
    if (b.type !== 'fire' || b.fuel <= 0) continue;
    const at = firePoint(b);
    const d = dist(p, at.x, at.y);
    if (!best || d < best.d) best = { x: at.x, y: at.y, d };
  }
  return best;
}

/** The person closest to a lit fire, among those already sitting near it. Ties go to the lower id. */
function emberPoker(world: World, p: Person): boolean {
  const fire = nearestLitFire(world, p);
  if (!fire || fire.d > 6) return false;
  let best = p;
  let bestD = fire.d;
  for (const q of people(world)) {
    if (!q.alive || q.id === p.id) continue;
    const d = dist(q, fire.x, fire.y);
    if (d > 6) continue;
    if (d < bestD - 0.05 || (Math.abs(d - bestD) <= 0.05 && q.id < best.id)) {
      best = q;
      bestD = d;
    }
  }
  return best.id === p.id;
}

function speakerNear(world: World, p: Person): boolean {
  const tick = world.tick;
  for (const q of people(world)) {
    if (q.id === p.id || !q.alive || !q.speech || q.speech.until <= tick || q.speech.kind === 'think') continue;
    if (dist(q, p.x, p.y) <= FIRE_NEAR) return true;
  }
  return false;
}

function childOf(world: World, p: Person): boolean {
  return stageOf(world, p) === 'child';
}

export function fireSeatOf(world: World, p: Person, simT: number): FireSeat {
  const bucket = timeBucket(simT);
  const phase = personPhase(p.id, bucket);
  const warmth = p.needs?.warmth ?? 70;
  if (childOf(world, p) && warmth >= 35) return phase < 0.22 ? 'glance' : 'fidget';
  if (emberPoker(world, p) && phase < 0.2) return 'poke';
  if (speakerNear(world, p) && phase >= 0.62) return 'glance';
  if (warmth < 35) return (p.id + bucket) % 2 === 0 ? 'rub' : 'palms';
  if (warmth >= 70) return (p.id + bucket) % 2 === 0 ? 'recline' : 'palms';
  return CYCLE[(p.id + bucket) % CYCLE.length];
}

/**  -1..1 bite or sip, offset per person so a shared table does not lift its hands together. */
export function biteLift(id: number, simT: number): number {
  return Math.sin(simT * 1.55 + personPhase(id, 0) * Math.PI * 2);
}

function songNear(world: World, p: Person): boolean {
  const tick = world.tick;
  for (const b of buildings(world)) {
    if (b.type !== 'fire' || b.sung === undefined) continue;
    const age = tick - b.sung;
    if (age < 0 || age > SONG_TICKS) continue;
    const at = firePoint(b);
    if (dist(p, at.x, at.y) <= COMPANY_NEAR) return true;
  }
  return false;
}

function occasionNear(world: World, p: Person): boolean {
  for (const o of world.occasions ?? []) {
    if (o.status !== 'gathering') continue;
    if (dist(p, o.x, o.y) <= COMPANY_NEAR) return true;
  }
  for (const q of people(world)) {
    if (q.id === p.id || !q.alive) continue;
    const dance = q.activity?.data?.dance as { done?: true } | undefined;
    if (dance && !dance.done && dist(q, p.x, p.y) <= COMPANY_NEAR) return true;
  }
  return false;
}

export function rhythmNear(world: World, p: Person): boolean {
  return songNear(world, p) || occasionNear(world, p);
}

function nearFire(world: World, p: Person): boolean {
  const fire = nearestLitFire(world, p);
  if (fire && fire.d <= FIRE_NEAR) return true;
  for (const m of world.meals ?? []) {
    if (m.placeName !== 'the fire') continue;
    if (m.host === p.id || m.arrived?.includes(p.id) || m.accepted?.includes(p.id) || m.ate?.includes(p.id)) return true;
  }
  return false;
}

function bereaved(world: World, p: Person | null): boolean {
  const le = p?.lifeEvent;
  return !!le && le.kind === 'bereaved' && le.until > world.tick;
}

function spokenKind(world: World, p: Person | null): string | null {
  if (!p?.speech || p.speech.until <= world.tick || p.speech.kind === 'think') return null;
  return p.speech.kind;
}

export function socialToneOf(world: World, p: Person, conv: Conversation | undefined): SocialTone {
  const other = partner(world, p, conv);
  if (bereaved(world, p) || bereaved(world, other) || p.activity?.data?.grief !== undefined) return 'comfort';
  if (!conv && companyFace(world, p, undefined)?.quiet) return 'comfort';
  if (conv && TEACH_PURPOSE.has(conv.purpose)) return 'teach';
  if (other && (p.apprentice?.master === other.id || other.apprentice?.master === p.id)) return 'teach';
  if (spokenKind(world, p) === 'angry' || spokenKind(world, p) === 'warn' || spokenKind(world, other) === 'angry' || spokenKind(world, other) === 'warn') return 'tense';
  if (conv && TENSE_PURPOSE.has(conv.purpose)) return 'tense';
  if (other) {
    const rel = p.relations?.[other.id];
    const warm = rel?.favorWarmth && rel.favorWarmth.until > world.tick;
    if (!warm && rel && (rel.affinity < 8 || (rel.grievance?.weight ?? 0) >= 10 || (rel.courtRefused ?? 0) > 0 || rel.avoidUntil > world.tick)) return 'tense';
  }
  return 'warm';
}

export function talkRole(world: World, p: Person): TalkRole {
  return spokenKind(world, p) ? 'speaker' : 'listener';
}

export function talkPoseOf(world: World, p: Person, conv: Conversation | undefined, simT: number): TalkPose {
  const tone = socialToneOf(world, p, conv);
  const role = talkRole(world, p);
  const other = partner(world, p, conv);
  const speakerId = role === 'speaker' ? p.id : other?.id ?? p.id;
  const rate = tone === 'tense' ? 7.4 : tone === 'comfort' ? 1.15 : tone === 'teach' ? 3.1 : 5.2;
  const wave = Math.sin(simT * rate + speakerId * 0.7);
  const nod = role === 'listener' ? Math.max(0, wave) : 0;
  const laugh = tone === 'warm' && role === 'speaker' && wave > 0.82 ? 0.75 : 0;
  if (tone === 'tense') {
    return {
      tone, role,
      lean: role === 'speaker' ? 0.02 : -0.06,
      head: Math.sin(simT * 9 + p.id) * (role === 'speaker' ? 0.5 : 0.38),
      elbows: role === 'speaker' ? 0.14 : 0.12,
      spread: role === 'speaker' ? 0.05 : 0.02,
      nod: 0,
      bob: 0.04,
      point: role === 'speaker' ? 0.1 : 0,
      mouth: role === 'speaker' && wave > 0 ? 1 : 0,
    };
  }
  if (tone === 'teach') {
    return {
      tone, role,
      lean: role === 'speaker' ? 0.11 : 0.06,
      head: role === 'listener' ? -0.35 - nod * 0.8 : wave * 0.16,
      elbows: 0.03,
      spread: role === 'speaker' ? 0.1 : 0.04,
      nod,
      bob: 0.05,
      point: role === 'speaker' ? 0.36 : 0.04,
      mouth: role === 'speaker' && wave > -0.2 ? 1 : 0,
    };
  }
  if (tone === 'comfort') {
    return {
      tone, role,
      lean: role === 'speaker' ? 0.04 : 0.06,
      head: role === 'listener' ? -0.22 - nod * 0.4 : -0.18,
      elbows: 0.01,
      spread: role === 'speaker' ? 0.05 : 0.03,
      nod: nod * 0.55,
      bob: Math.sin(simT * 0.8 + p.id) * 0.12,
      point: role === 'speaker' ? 0.04 : 0,
      mouth: 0,
    };
  }
  return {
    tone, role,
    lean: role === 'speaker' ? 0.08 : 0.045,
    head: role === 'speaker' ? wave * 0.18 : -0.12 - nod * 0.75,
    elbows: 0.02,
    spread: role === 'speaker' ? 0.2 : 0.09,
    nod,
    bob: laugh + nod * 0.2,
    point: role === 'speaker' ? 0.06 : 0,
    mouth: role === 'speaker' && wave > -0.15 ? 1 : 0,
  };
}

function paintFireSeat(r: Rig, seat: FireSeat, p: Person, simT: number): void {
  const phase = personPhase(p.id, timeBucket(simT));
  const sway = Math.sin(simT * 0.65 + phase * Math.PI * 2);
  r[R.SIT] = 1;
  r[R.HEAD_U] = sway * 0.02;
  switch (seat) {
    case 'palms':
      r[R.LEAN] = 0.14;
      r[R.HEAD_Z] = -0.35 + sway * 0.12;
      r[R.ELB] = 0.02;
      r[R.HLU] = 0.34;
      r[R.HRU] = 0.34;
      r[R.HLV] = 0.09;
      r[R.HRV] = -0.09;
      r[R.HLZ] = 13.5 + sway;
      r[R.HRZ] = 13.5 - sway;
      break;
    case 'rub':
      r[R.LEAN] = 0.1;
      r[R.HEAD_Z] = -0.15;
      r[R.ELB] = 0.06;
      r[R.HLU] = 0.2;
      r[R.HRU] = 0.2;
      r[R.HLV] = sway * 0.035;
      r[R.HRV] = -sway * 0.035;
      r[R.HLZ] = 15.2;
      r[R.HRZ] = 15.2;
      r[R.BOB] += sway * 0.35;
      break;
    case 'recline':
      r[R.LEAN] = -0.07;
      r[R.HEAD_Z] = 0.5;
      r[R.ELB] = 0.02;
      r[R.HLU] = -0.2;
      r[R.HRU] = 0.16;
      r[R.HLV] = 0.1;
      r[R.HRV] = -0.04;
      r[R.HLZ] = 4;
      r[R.HRZ] = 8.5;
      break;
    case 'glance':
      r[R.LEAN] = 0.05;
      r[R.SPIN] += (phase < 0.5 ? -1 : 1) * (0.22 + phase * 0.2);
      r[R.HEAD_Z] = 0.28 + sway * 0.15;
      r[R.ELB] = 0.02;
      r[R.HLU] = 0.1;
      r[R.HRU] = 0.16;
      r[R.HLV] = 0.06;
      r[R.HRV] = -0.05;
      r[R.HLZ] = 11;
      r[R.HRZ] = 12.5;
      break;
    case 'poke': {
      const jab = Math.max(0, sway);
      r[R.LEAN] = 0.17 + jab * 0.04;
      r[R.HEAD_Z] = -0.45;
      r[R.ELB] = 0.03;
      r[R.HLU] = 0.12;
      r[R.HRU] = 0.44 + jab * 0.08;
      r[R.HLV] = 0.06;
      r[R.HRV] = -0.02;
      r[R.HLZ] = 10;
      r[R.HRZ] = 5.5 - jab * 2;
      break;
    }
    case 'fidget':
      r[R.LEAN] = 0.13 + sway * 0.03;
      r[R.HEAD_Z] = sway * 0.35;
      r[R.ELB] = 0.03;
      r[R.CROUCH] = 5.1;
      r[R.BOB] += Math.abs(sway) * 0.95;
      r[R.HLU] = 0.22 + sway * 0.06;
      r[R.HRU] = 0.14;
      r[R.HLV] = 0.08;
      r[R.HRV] = -0.06;
      r[R.HLZ] = 12 + sway * 2;
      r[R.HRZ] = 10.5;
      break;
  }
}

function paintBite(r: Rig, p: Person, simT: number, drink: boolean): void {
  const lift = Math.max(0, biteLift(p.id, simT));
  r[R.MOUTH] = lift > (drink ? 0.62 : 0.7) ? 1 : 0;
  r[R.HRU] = drink ? 0.08 : 0.12;
  r[R.HRV] = -0.05;
  r[R.HRZ] = (drink ? 14 : 9) + lift * (drink ? 9 : 11);
  r[R.HEAD_Z] = drink ? 0.25 + lift * 0.35 : -lift * 0.5;
  r[R.LEAN] += lift * 0.02;
}

function paintRhythm(r: Rig, p: Person, simT: number): void {
  const beat = Math.sin(simT * 2.4 + personPhase(p.id, timeBucket(simT)) * Math.PI * 2);
  r[R.BOB] += Math.abs(beat) * 0.55;
  if (beat > 0.72) {
    r[R.HLV] = 0.03;
    r[R.HRV] = -0.03;
    r[R.HLZ] = Math.max(r[R.HLZ], 16.5);
    r[R.HRZ] = Math.max(r[R.HRZ], 16.5);
  }
}

function paintTalk(r: Rig, pose: TalkPose): void {
  r[R.LEAN] = pose.lean;
  r[R.HEAD_Z] = pose.head;
  r[R.ELB] = pose.elbows;
  r[R.BOB] += pose.bob;
  r[R.HLU] = 0.14;
  r[R.HRU] = 0.12 + pose.point;
  r[R.HLV] = 0.04 + pose.spread;
  r[R.HRV] = -0.04 - pose.spread;
  r[R.HLZ] = pose.tone === 'tense' ? 16.5 : 13.5;
  r[R.HRZ] = (pose.tone === 'tense' ? 16.2 : 13.5) + pose.point * 10;
  r[R.MOUTH] = pose.mouth;
}

function accentListen(r: Rig, pose: TalkPose): void {
  if (pose.role !== 'listener') return;
  r[R.HEAD_Z] += -pose.nod * 0.7;
  r[R.LEAN] += pose.tone === 'comfort' ? 0.02 : pose.lean * 0.2;
  r[R.BOB] += pose.bob * 0.5;
}

/**
 * Overlay the fire, meal and talk motion onto a rig the ordinary animation already filled.
 * Specialised work and the storyteller's own arms are left as they were, apart from a shared beat.
 */
export function applySocialMotion(r: Rig, world: World, p: Person, anim: string, simT: number, conv: Conversation | undefined): void {
  const fireSeat = anim === 'fire_sit' || anim === 'fire_listen' || anim === 'warm';
  const fireVoice = anim === 'fire_story' || anim === 'fire_sing' || anim === 'fire_thanks' || anim === 'fire_address';
  const meal = anim === 'meal_eat' || anim === 'meal_sit';
  if (fireSeat) paintFireSeat(r, fireSeatOf(world, p, simT), p, simT);
  if (meal || anim === 'eat' || anim === 'drink') {
    if (meal || nearFire(world, p)) paintBite(r, p, simT, anim === 'drink');
  }
  if ((fireSeat || fireVoice || meal) && rhythmNear(world, p)) paintRhythm(r, p, simT);
  if (anim === 'talk') paintTalk(r, talkPoseOf(world, p, conv, simT));
  else if (anim === 'fire_listen' || anim === 'learn' || anim === 'comfort') accentListen(r, talkPoseOf(world, p, conv, simT));
}
