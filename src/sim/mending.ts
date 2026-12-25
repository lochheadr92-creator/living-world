import { repaired } from './wellbeing';
import { practiceGain } from './experiment';
// Rules 294 (`docs/MENDING.md`): a worn tool or jar is carried to a mender. Ryan's queue of 20, item 9.
//
// What stood before: a person mended their OWN tool where they stood, with a handle or a piece of wood from their own pack
// (production.ts optToolMaintenance, act_production.ts tool_work). No skill was asked, a jar could not be mended at all, and a
// person with no wood in hand could only go and fetch some. Nobody ever took a tool to somebody else.
//
// From 294, in rich worlds:
//   seek     a person holding a tool of their own household worn to MEND_SEEK_WEAR or more, which they cannot mend by the old rule
//            (a jar, or no handle or wood in hand), may take it to a mender they personally know of: the tool's recorded maker if
//            they have met them, somebody who mended for them before and whose mend held, or somebody they can see at craft work.
//            Nothing else is read: nobody's skill, pack or occupation is consulted to choose. A mender out of sight is walked to
//            (the ordinary seek visit, to where the owner believes them to be) and asked on arrival (the ordinary request talk).
//   answer   the mender says no with a reason (cannot mend that kind, an unpaid debt, too dark, their own pressing need, no
//            material on either of them, no room to carry it), or takes the tool in. Taking it in is an ordinary loan, the owner
//            as lender, with the mender's ordinary promise to return it; a unit of material is set aside, the owner's if the
//            owner carries one (it changes hands with the tool), otherwise the mender's own.
//   work     the mender mends it in daylight (the ordinary tool_work), which takes their time and spends the unit of material.
//            A keyed draw against their skill decides whether the mend holds. A mend that holds lowers the wear and leaves a
//            mark on the tool (`Tool.mended`); one that does not hold spends the material and barely lowers the wear.
//   return   the mender carries the same tool back (the ordinary return of a loan). The owner remembers how it went
//            (`Relation.mend`) and does not go back to a mender whose mend failed, or who refused, for a while. When the mend
//            held and the material was the mender's, the owner owes thanks (kindness.ts, reason 'mend'), and a mender who was
//            not thanked in time refuses that household's next tool.
//
// One switch (`rich-no-mending`). Saved: Tool.mended, Tool.mending, Relation.mend, and the kindness reason 'mend'. One keyed draw
// per finished mend (seed, tool, mender, the tick it was taken in); the shared stream is not touched. Rules 293 and earlier, authored worlds and the
// switch thrown are exactly as they were.
import { newActivity } from './activities';
import type { WorkResult } from './activities';
import { BEDTIME_DARK } from './bedtime';
import { CRITICAL, DAY, SKILL_MAX, TOOL_DEFS, TOOL_REPAIR } from './constants';
import { consume, transfer } from './economy';
import { hasLastingName } from './lasting_name';
import { noteDeed } from './reputation';
import { addEvent, addFx, addLog } from './events';
import { deceasedById } from './historical_index';
import { rememberKindness } from './kindness';
import { MAKE_UP_FROM, noteFailedMend } from './make_up';
import { poorBorrower } from './loan_history';
import { hasOccupations } from './occupation';
import { addOption, pen, Scorer, whereIs } from './optutil';
import type { Ctx } from './optutil';
import { carryCap } from './people';
import { adjustRel, relOf } from './relations';
import { hash3, hashString } from './rng';
import { runsRulesVersion } from './rulesversion';
import { knowsTechnique } from './techniques';
import type { Activity, NeedKey, Person, SeenEntity, SkillKey, Tool, ToolKind, World } from './types';

export const MEND_FROM = 294;
/** the wear at which an owner thinks of a mender (the old self-mend is offered from 52; a tool is dull from 70 and broken at 100) */
export const MEND_SEEK_WEAR = 60;
/** the skill (craft, or kiln for a jar) at which a person with no other standing can mend for others */
export const MEND_SKILL = 1.0;
/** how long the mender may keep the tool: the ordinary loan term */
export const MEND_TERM = DAY;
/** what a jar is mended with: one unit of clay */
export const JAR_MEND = { restore: 45, work: 60 };
/** what a mend that did not hold still takes off the wear */
export const MEND_FAILED_RESTORE = 5;
/** how long an owner stays away from a mender whose mend failed, who brought the tool back untouched, or who refused over a debt or want of skill */
export const MEND_AVOID = 7 * DAY;
/** thanks for a mend with the mender's own material are overdue from here (kindness.ts: a thank-you can be brought from day 2 and lapses at day 7) */
export const MEND_THANKS_DUE = 2 * DAY;

export type MendMaterial = 'handles' | 'wood' | 'clay';
export type MendRefusal = 'not_able' | 'unpaid_debt' | 'too_late' | 'own_need' | 'no_material' | 'no_room' | 'no_tool';
export interface MendMemory {
  at: number;
  outcome: 'held' | 'failed' | 'undone' | 'refused';
  why?: MendRefusal;
  /** rules 313 (make_up.ts): the tick a failed mend was made up with a spare portion; the owner no longer stays away */
  madeUp?: number;
}

// Rules 295, remembered menders (`docs/MENDING.md`, "Rules 295"). In the rules 294 pin world nobody took a tool to a mender. One
// reason read from the code: the third way of knowing a mender needed them in sight at craft work at the very moment of deciding.
// From 295 a person who sees somebody they know, of another household, at craft, carpentry, smith or kiln work keeps a dated note
// of it on their relation to that person (`Relation.craftSeen`, written by perception on the sight it already takes; one note per
// known person, the latest sight replacing the one before, read for 20 days). A fourth way of knowing a mender follows the three
// of rules 294: somebody remembered at the right kind of work, nearest believed position first. The trip and the ask are the ones
// rules 294 already has. One switch (`rich-no-remembered-menders`); nothing is drawn; rules 294 and earlier are as they were.
export const REMEMBERED_FROM = 295;
/** how long a sight of somebody at craft work is acted on */
export const CRAFT_MEMORY = 20 * DAY;
export type CraftWork = 'craft' | 'carpentry' | 'smith' | 'kiln';
export interface CraftSeen { at: number; work: CraftWork }
const CRAFT_WORK: readonly SkillKey[] = ['craft', 'carpentry', 'smith', 'kiln'];

let enabled = true;
let remembered = true;
export const rememberedMendersOn = (): boolean => remembered;
/** Lab switch `rich-no-remembered-menders` (never saved or hashed). */
export function setRememberedMenders(on: boolean): void { remembered = on; }
export const hasRememberedMenders = (w: World): boolean => remembered && hasMending(w) && runsRulesVersion(w, REMEMBERED_FROM);
export const mendingOn = (): boolean => enabled;
/** Lab switch `rich-no-mending` (never saved or hashed). */
export function setMending(on: boolean): void { enabled = on; }
export const hasMending = (w: World): boolean => enabled && w.settings.dynamics === 'rich' && runsRulesVersion(w, MEND_FROM);

const MENDABLE: ReadonlySet<ToolKind> = new Set<ToolKind>(['axe', 'pick', 'hoe', 'basket', 'hammer', 'saw', 'jar', 'spear']);
const MATERIALS: readonly MendMaterial[] = ['handles', 'wood', 'clay'];
const REFUSALS: readonly MendRefusal[] = ['not_able', 'unpaid_debt', 'too_late', 'own_need', 'no_material', 'no_room', 'no_tool'];
const materialsFor = (kind: ToolKind): MendMaterial[] => (kind === 'jar' ? ['clay'] : ['handles', 'wood']);
const materialIn = (p: Person, kind: ToolKind): MendMaterial | null => materialsFor(kind).find((m) => (p.inv[m] ?? 0) >= 1) ?? null;
const repairOf = (mat: MendMaterial): { restore: number; work: number } => (mat === 'clay' ? JAR_MEND : TOOL_REPAIR[mat]);
const skillKey = (t: Tool): SkillKey => (t.kind === 'jar' ? 'kiln' : 'craft');
const labelOf = (t: Tool): string => (t.tier === 1 ? 'iron ' : '') + TOOL_DEFS[t.kind].label;
const nameOf = (w: World, id: number): string => { const e = w.byId.get(id); return e && e.ent === 'person' ? e.name : 'someone'; };

/** the old rule would serve: not a jar, and a handle or a piece of wood in hand (production.ts optToolMaintenance) */
export const canSelfMend = (p: Person, t: Tool): boolean => t.kind !== 'jar' && ((p.inv.handles ?? 0) >= 1 || (p.inv.wood ?? 0) >= 1);

/** Whether this person can mend this tool, from their own knowledge and practice: the answer they give when asked. */
export function canMend(w: World, B: Person, t: Tool): boolean {
  if (!MENDABLE.has(t.kind)) return false;
  // an iron tool is the smith's: the held technique that forges one (techniques.ts)
  if (t.tier === 1 && !knowsTechnique(w, B, 'forging')) return false;
  if (t.maker === B.id) return true;
  if (hasOccupations(w)) {
    const done = B.occupation?.practice;
    if (done && (t.kind === 'jar' ? done.Potter : done.Toolsmith || done.Craftworker || done.Repairer)) return true;
  }
  return B.skills[skillKey(t)] >= MEND_SKILL;
}

/** the chance a mend does not hold, from the mender's skill: 0.35 at 0.8 and below, 0.05 at 1.8 */
export const mendFailChance = (skill: number): number => Math.min(0.35, Math.max(0.05, 0.35 - 0.3 * (skill - 0.8)));
const MEND_SALT = hashString('keyed:mend');
/** one number in [0,1) for one mend, from the seed, the tool, the mender and the tick the tool was taken in: never the shared stream */
export const mendDraw = (w: World, toolId: number, menderId: number, tick: number): number =>
  hash3(hash3(hashString(w.settings.seed), MEND_SALT, tick), toolId, menderId) / 4294967296;

// ───────────────────────── the owner: which tool, and whom to take it to ─────────────────────────
/** The tool a person would take to a mender: their own household's, in their hands, worn, and beyond the old self-mend. */
export function wornToolToTake(w: World, p: Person): Tool | null {
  let best: Tool | null = null;
  for (const t of w.tools) {
    if (t.holder !== p.id || t.ownerHh !== p.hhId || t.loan || t.mending || !MENDABLE.has(t.kind)) continue;
    if (t.wear < MEND_SEEK_WEAR || canSelfMend(p, t)) continue;
    if (!best || t.wear > best.wear) best = t;
  }
  return best;
}

/** how long this memory keeps the owner away from that mender (0: it does not) */
function avoidFor(m: MendMemory): number {
  if (m.outcome === 'held' || m.madeUp !== undefined) return 0;
  if (m.outcome !== 'refused') return MEND_AVOID;
  return m.why === 'unpaid_debt' || m.why === 'not_able' ? MEND_AVOID : m.why === 'no_material' ? DAY : DAY / 4;
}
export const avoidsMender = (w: World, p: Person, menderId: number): boolean => {
  const m = p.relations[menderId]?.mend;
  return !!m && w.tick - m.at < avoidFor(m);
};

const WORK_SEEN: Record<'jar' | 'other', readonly SkillKey[]> = { jar: ['kiln'], other: ['craft', 'carpentry', 'smith'] };

/**
 * Whom this person would take the tool to, best first, from what they themselves know: the maker they have met, somebody whose
 * mend held for them before, somebody in sight at the right kind of work. Their skill, pack and occupation are not read.
 */
export function knownMenders(ctx: Ctx, t: Tool): { id: number; why: string; rank: number }[] {
  const { world, p } = ctx;
  const out: { id: number; why: string; rank: number }[] = [];
  const usable = (id: number): Person | null => {
    const q = world.byId.get(id);
    const rel = p.relations[id];
    if (!q || q.ent !== 'person' || id === p.id || q.hhId === p.hhId || rel?.deathKnown) return null;
    if ((rel && rel.avoidUntil > world.tick) || avoidsMender(world, p, id)) return null;
    return q;
  };
  if (t.maker && p.relations[t.maker] && usable(t.maker)) out.push({ id: t.maker, why: 'they made it', rank: 0 });
  for (const key of Object.keys(p.relations)) {
    const id = Number(key);
    if (p.relations[id].mend?.outcome === 'held' && !out.some((o) => o.id === id) && usable(id)) out.push({ id, why: 'their last mend for me held', rank: 1 });
  }
  const wanted = WORK_SEEN[t.kind === 'jar' ? 'jar' : 'other'];
  const seen = ctx.seenPersons
    .filter((s) => !s.child && s.work !== undefined && wanted.includes(s.work) && !out.some((o) => o.id === s.id) && usable(s.id))
    .sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y) || a.id - b.id);
  for (const s of seen) out.push({ id: s.id, why: 'I can see them at that kind of work', rank: 2 });
  // rules 295: somebody remembered at that kind of work, nearest first by where this person believes them to be. One the owner
  // lately walked to and did not find (the seek cooldown) is passed over, so the next remembered mender is tried.
  if (hasRememberedMenders(world)) {
    const recalled: { id: number; d: number }[] = [];
    for (const key of Object.keys(p.relations)) {
      const id = Number(key);
      const note = p.relations[id].craftSeen;
      if (!note || world.tick - note.at >= CRAFT_MEMORY || !wanted.includes(note.work) || out.some((o) => o.id === id) || !usable(id)) continue;
      if (!ctx.seenPersons.some((s) => s.id === id) && (p.cooldowns['seek' + id] ?? 0) > world.tick) continue;
      const loc = whereIs(ctx, id, 0);
      if (loc) recalled.push({ id, d: Math.hypot(loc.x - p.x, loc.y - p.y) });
    }
    recalled.sort((a, b) => a.d - b.d || a.id - b.id);
    for (const r of recalled) out.push({ id: r.id, why: 'I have seen them at that kind of work', rank: 3 });
  }
  return out;
}

/**
 * Perception only (rules 295): this person has just seen `q`. If `q` is somebody they know, of another household, grown, and
 * visibly at craft, carpentry, smith or kiln work, the sight is kept on their relation to `q`. A note past its time is dropped
 * at the next sight of that person. No relation is made here: a stranger at work is not remembered.
 */
export function noteCraftSeen(w: World, p: Person, seen: SeenEntity, q: Person): void {
  if (!hasRememberedMenders(w)) return;
  const rel = p.relations[q.id];
  if (!rel) return;
  if (seen.work !== undefined && !seen.child && q.hhId !== p.hhId && CRAFT_WORK.includes(seen.work)) rel.craftSeen = { at: w.tick, work: seen.work as CraftWork };
  else if (rel.craftSeen && w.tick - rel.craftSeen.at >= CRAFT_MEMORY) delete rel.craftSeen;
}

/** The walk to a mender who is not in sight: the ordinary seek visit, to where the owner believes them to be. */
export function mendSeekOption(ctx: Ctx, t: Tool, pick: { id: number; why: string }): void {
  const { world, p } = ctx;
  const q = world.byId.get(pick.id);
  if (!q || q.ent !== 'person' || (p.cooldowns['seek' + q.id] ?? 0) > world.tick) return;
  const loc = whereIs(ctx, q.id, 0);
  if (!loc) return;
  const d = Math.hypot(loc.x - p.x, loc.y - p.y);
  const e = (d * 1.18) / Math.max(0.03, ctx.speed);
  const label = TOOL_DEFS[t.kind].label;
  const sc = mendScore(t).add('walking', -pen(e));
  const goal = `to ask them to mend it: ${pick.why}`;
  addOption(ctx, {
    kind: 'visit', label: `Carry my ${label} to ${q.name} to mend`, goal, need: null, util: sc.total, parts: sc.parts, eta: e + 12,
    key: `mendseek:${q.id}:${t.id}`, targetId: q.id, tag: 'request',
    make: () => newActivity(world, p, { kind: 'visit', label: `Carrying my ${label} to ${q.name} to mend`, goal, need: null, targetId: q.id, targetType: 'person',
      tx: loc.x, ty: loc.y, spotX: loc.x, spotY: loc.y, utility: sc.total, minCommit: 60, maxTicks: 900, data: { seek: true, about: q.id, items: {}, sticky: true } }),
  });
}
export const mendScore = (t: Tool): Scorer => new Scorer().add(`my ${TOOL_DEFS[t.kind].label} is nearly worn through`, 30 + (t.wear - MEND_SEEK_WEAR) * 0.4);

// ───────────────────────── the mender's answer ─────────────────────────
/** What this household still owes the mender, as the mender knows it: a tool of theirs overdue or lately late, or thanks not brought. */
export function mendDebt(w: World, B: Person, A: Person): string {
  for (const q of w.persons) {
    if (!q.alive || q.hhId !== A.hhId) continue;
    if (poorBorrower(w, B, q)) return `${q.id === A.id ? 'they' : q.name} kept a borrowed tool of ${B.name}'s past its day`;
    const k = q.kindness;
    if (k && k.reason === 'mend' && k.helper === B.id && w.tick - k.at >= MEND_THANKS_DUE && w.tick - k.at < MEND_AVOID)
      return `the last mend, done with ${B.name}'s own material, has not been thanked`;
  }
  return '';
}

const PRESSING: readonly NeedKey[] = ['hunger', 'thirst', 'energy', 'warmth'];
const NEED_WORD: Partial<Record<NeedKey, string>> = { hunger: 'hungry', thirst: 'thirsty', energy: 'tired', warmth: 'cold' };

export type MendAnswer =
  | { ok: true; tool: Tool; mat: MendMaterial; from: 'owner' | 'mender' }
  | { ok: false; reason: MendRefusal; text: string; tool?: Tool };

/** The mender's answer to "will you mend this?", from the tool in front of them, their own state and their own dealings with the asker. */
export function mendAnswer(w: World, B: Person, A: Person, toolId: number): MendAnswer {
  const tool = w.tools.find((t) => t.id === toolId);
  if (!hasMending(w) || !tool || tool.holder !== A.id || tool.ownerHh !== A.hhId || tool.loan || tool.mending || A.hhId === B.hhId)
    return { ok: false, reason: 'no_tool', text: 'the tool is not there to hand over' };
  const no = (reason: MendRefusal, text: string): MendAnswer => ({ ok: false, reason, text, tool });
  if (!canMend(w, B, tool)) return no('not_able', tool.tier === 1 && !knowsTechnique(w, B, 'forging') ? 'they have not learned to work iron' : `they do not know how to mend ${tool.kind === 'axe' ? 'an' : 'a'} ${TOOL_DEFS[tool.kind].label}`);
  const debt = mendDebt(w, B, A);
  if (debt) return no('unpaid_debt', debt);
  if (w.light < BEDTIME_DARK) return no('too_late', 'it is too dark to work now; come back in the morning');
  const need = PRESSING.find((k) => B.needs[k] < CRITICAL[k]);
  if (need) return no('own_need', `they are too ${NEED_WORD[need]} to take on work`);
  const own = materialIn(A, tool.kind);
  const mat = own ?? materialIn(B, tool.kind);
  if (!mat) return no('no_material', `neither of them has ${tool.kind === 'jar' ? 'clay' : 'a handle or wood'} to mend it with`);
  return { ok: true, tool, mat, from: own ? 'owner' : 'mender' };
}

/** The refusal, remembered by the asker and told in the feed. */
export function mendRefused(w: World, B: Person, A: Person, ans: Extract<MendAnswer, { ok: false }>): string {
  relOf(A, B.id).mend = { at: w.tick, outcome: 'refused', why: ans.reason };
  const what = ans.tool ? labelOf(ans.tool) : 'tool';
  const line = `${B.name} would not mend ${A.name}'s ${what}: ${ans.text}.`;
  addLog(w, A, 'social', line);
  addLog(w, B, 'social', line);
  addEvent(w, 'social', line, [A.id, B.id], A.x, A.y);
  return line;
}

/**
 * The tool changes hands: that exact tool, and the owner's unit of material with it when the owner brought one. The custody is an
 * ordinary loan (owner as lender) with no household store, so death, return and lateness follow the rules loans already have.
 */
export function takeInToMend(w: World, B: Person, A: Person, ans: Extract<MendAnswer, { ok: true }>): { due: number; line: string } | null {
  const t = ans.tool;
  const tagA = 'person:' + A.id, tagB = 'person:' + B.id;
  if (transfer(w, A.inv, B.inv, carryCap(w, B), t.kind, 1, tagA, tagB, 'taken in to mend', t.id) < 1 || t.holder !== B.id) return null;
  if (ans.from === 'owner' && transfer(w, A.inv, B.inv, carryCap(w, B), ans.mat, 1, tagA, tagB, 'material for a mend') < 1) {
    transfer(w, B.inv, A.inv, 1e9, t.kind, 1, tagB, tagA, 'handed back unmended', t.id);
    return null;
  }
  const due = w.tick + MEND_TERM;
  t.loan = { lender: A.id, borrower: B.id, due };
  t.mending = { mat: ans.mat, from: ans.from, at: w.tick };
  const line = `${B.name} took in ${A.name}'s ${labelOf(t)} to mend, ${ans.from === 'owner' ? `with the ${matWord(ans.mat)} ${A.name} brought` : `and will use ${ans.mat === 'handles' ? 'a handle' : ans.mat} of their own`}.`;
  addLog(w, A, 'social', line);
  addLog(w, B, 'social', line);
  addEvent(w, 'social', line, [A.id, B.id], B.x, B.y);
  return { due, line };
}

// ───────────────────────── the mender: the work ─────────────────────────
/** The mender still holds this tool to mend and should not yet carry it back: the work is not done and the day is not up. */
export function heldForMending(w: World, t: Tool, deadline: number): boolean {
  return hasMending(w) && !!t.mending && !t.mending.result && w.tick <= deadline - 500;
}

/** The mend itself, offered to the mender in daylight while the material set aside is still in their pack. */
export function menderOptions(ctx: Ctx): void {
  const { world, p } = ctx;
  if (!hasMending(world) || ctx.criticals.length || ctx.dangers.length || world.light < BEDTIME_DARK) return;
  for (const t of world.tools) {
    const job = t.mending;
    if (!job || job.result || t.holder !== p.id || t.loan?.borrower !== p.id || (p.inv[job.mat] ?? 0) < 1) continue;
    const owner = nameOf(world, t.loan.lender);
    const label = labelOf(t);
    const sc = new Scorer().add(`took in ${owner}'s ${label} to mend`, 46);
    const goal = 'to keep my word to mend it';
    addOption(ctx, {
      kind: 'tool_work', label: `Mend ${owner}'s ${label}`, goal, need: null, util: sc.total, parts: sc.parts, eta: 70,
      key: `mendfor:${t.id}`, targetId: 0, tag: 'promise',
      make: () => newActivity(world, p, { kind: 'tool_work', label: `Mending ${owner}'s ${label}`, goal, here: true, utility: sc.total, minCommit: 40, maxTicks: 400, data: { toolId: t.id, mendFor: t.loan!.lender } }),
    });
  }
}

/** tool_work begin, for a mend taken in (act_production.ts) */
export function mendBegin(w: World, p: Person, a: Activity): string | void {
  const t = w.tools.find((x) => x.id === (a.data.toolId as number));
  const job = t?.mending;
  if (!hasMending(w) || !t || !job || job.result || t.holder !== p.id) return 'the tool is no longer here to mend';
  if ((p.inv[job.mat] ?? 0) < 1) return 'nothing to mend it with';
  a.duration = Math.round(repairOf(job.mat).work / p.skills[skillKey(t)]);
  a.tx = p.x;
  a.ty = p.y;
}

/** tool_work work, for a mend taken in: the time, the unit of material, the draw, and the mark when it holds */
export function mendWork(w: World, p: Person, a: Activity): WorkResult {
  a.progress++;
  if (a.progress % 12 === 6) addFx(w, 'hammer', p.x, p.y, 0);
  if (a.progress < a.duration) return 'continue';
  const t = w.tools.find((x) => x.id === (a.data.toolId as number));
  const job = t?.mending;
  if (!t || !job || job.result || t.holder !== p.id) return 'fail:the tool is gone';
  if (consume(w, p.inv, job.mat, 1, 'repairs: mending equipment') < 1) return 'fail:the material went missing';
  const key = skillKey(t);
  const held = mendDraw(w, t.id, p.id, job.at) >= mendFailChance(p.skills[key]);
  if(held&&t.wear>0)repaired(w,p,t);
  t.wear = Math.max(0, t.wear - (held ? repairOf(job.mat).restore : MEND_FAILED_RESTORE));
  job.result = held ? 'held' : 'failed';
  if (held) t.mended = { by: p.id, at: w.tick, times: (t.mended?.times ?? 0) + 1 };
  p.skills[key] = Math.min(SKILL_MAX, p.skills[key] + practiceGain(w, 0.006));
  const owner = t.loan ? nameOf(w, t.loan.lender) : 'its owner';
  addLog(w, p, 'work', held ? `Mended ${owner}'s ${labelOf(t)} (${Math.round(t.wear)}% worn).` : `My mend on ${owner}'s ${labelOf(t)} did not hold, and the ${matWord(job.mat)} is spent.`);
  return 'done';
}

// ───────────────────────── the return, and what the owner remembers ─────────────────────────
/**
 * The mender has just handed the tool back (the ordinary return of a loan, social.ts give). Close the mend: the feed line, the
 * owner's memory of it, the unused material going back with the tool, and the thanks owed when the mender's own material was spent.
 */
export function finishMend(w: World, t: Tool, job: NonNullable<Tool['mending']>, mender: Person, owner: Person): void {
  delete t.mending;
  const label = labelOf(t);
  const outcome: MendMemory['outcome'] = job.result ?? 'undone';
  relOf(owner, mender.id).mend = { at: w.tick, outcome };
  let line: string;
  if (outcome === 'held') {
    line = `${mender.name} mended ${owner.name}'s ${label} and brought it back (${Math.round(t.wear)}% worn).`;
    adjustRel(owner, mender.id, w.tick, { aff: 2, trust: 3, note: `${mender.name} mended my ${t.kind}` });
    adjustRel(mender, owner.id, w.tick, { aff: 0.5, trust: 0.5 });
    if (job.from === 'mender') rememberKindness(w, owner, mender, 'mend');
    if (hasLastingName(w)) noteDeed(w, owner, mender, 'reliable', `${mender.name} mended ${owner.name}'s ${label}`, true); // rules 366: good work is a story
  } else if (outcome === 'failed') {
    line = `${mender.name} brought back ${owner.name}'s ${label}: the mend did not hold, and the ${matWord(job.mat)} was spent.`;
    adjustRel(owner, mender.id, w.tick, { aff: -0.5, trust: -2, note: `${mender.name}'s mend on my ${t.kind} did not hold` });
    noteFailedMend(w, mender, owner);
  } else {
    // never worked on: a unit the owner brought goes back with the tool, if the mender still has it
    const back = job.from === 'owner' ? transfer(w, mender.inv, owner.inv, carryCap(w, owner), job.mat, 1, 'person:' + mender.id, 'person:' + owner.id, 'unused mending material handed back') : 0;
    line = `${mender.name} brought back ${owner.name}'s ${label} unmended${back ? `, with the ${matWord(job.mat)}` : ''}: the work was not done in time.`;
    adjustRel(owner, mender.id, w.tick, { trust: -1, note: `${mender.name} did not get to my ${t.kind}` });
  }
  addLog(w, owner, 'social', line);
  addLog(w, mender, 'social', line);
  addEvent(w, 'social', line, [mender.id, owner.id], owner.x, owner.y);
}

const matWord = (m: MendMaterial): string => (m === 'handles' ? 'handle' : m);

/** The inspector's words for the mark a mend left on a tool ('' when it has none). Read from the saved mark alone, whatever the switch. */
export function mendedMark(w: World, t: Tool): string {
  return t.mended ? `mended by ${nameOf(w, t.mended.by)}${t.mended.times > 1 ? `, ${t.mended.times} times mended` : ''}` : '';
}
/** The inspector's words for a tool in a mender's hands ('' when it is not). */
export function mendCustody(w: World, t: Tool): string {
  if (!t.mending || !t.loan) return '';
  const owner = nameOf(w, t.loan.lender);
  return t.mending.result === 'held' ? `mended for ${owner}, to carry back` : t.mending.result === 'failed' ? `the mend for ${owner} did not hold; to carry back` : `taken in to mend for ${owner}, with ${t.mending.from === 'owner' ? 'their' : 'my own'} ${matWord(t.mending.mat)}`;
}

export function validateMending(w: World): void {
  const eligible = w.settings.dynamics === 'rich' && runsRulesVersion(w, MEND_FROM);
  const tick = (n: unknown): boolean => Number.isSafeInteger(n) && (n as number) >= 0 && (n as number) <= w.tick;
  for (const t of w.tools) {
    const m = t.mended;
    if (m !== undefined && (!eligible || !m || !Number.isSafeInteger(m.by) || m.by <= 0 || !tick(m.at) || !Number.isSafeInteger(m.times) || m.times < 1)) throw Error('Invalid mended mark');
    const j = t.mending;
    if (j !== undefined && (!eligible || !j || !MATERIALS.includes(j.mat) || (j.from !== 'owner' && j.from !== 'mender') || !tick(j.at) ||
        (j.result !== undefined && j.result !== 'held' && j.result !== 'failed') ||
        !t.loan || t.loan.lender <= 0 || t.loan.home !== undefined || t.loan.lender === t.loan.borrower)) throw Error('Invalid mending custody');
  }
  for (const p of w.persons) for (const r of Object.values(p.relations)) {
    const m = r.mend;
    if (m === undefined) continue;
    if (!eligible || !m || !tick(m.at) || !['held', 'failed', 'undone', 'refused'].includes(m.outcome) ||
        (m.outcome === 'refused' ? !m.why || !REFUSALS.includes(m.why) : m.why !== undefined) ||
        (m.madeUp !== undefined && (m.outcome !== 'failed' || !runsRulesVersion(w, MAKE_UP_FROM) || !tick(m.madeUp)))) throw Error('Invalid mend memory');
  }
  // rules 295: the remembered sight of somebody at craft work, on a relation to a real person of this world, living or dead (the note outlives the
  // person seen: a world where somebody remembered at craft work had died could not be loaded, found in the meadow saves of 29 November 2026)
  const recalls = eligible && runsRulesVersion(w, REMEMBERED_FROM);
  let people: Set<number> | undefined;
  for (const p of w.persons) for (const [id, r] of Object.entries(p.relations)) {
    const c = r.craftSeen;
    if (c === undefined) continue;
    people ??= new Set(w.persons.map((q) => q.id));
    if (!recalls || !c || !tick(c.at) || !CRAFT_WORK.includes(c.work) || Object.keys(c).length !== 2 || !(people.has(Number(id)) || deceasedById(w, Number(id))) || Number(id) === p.id) throw Error('Invalid craft memory');
  }
}
