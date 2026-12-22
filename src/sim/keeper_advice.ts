// Rules 312 (`docs/KEEPER_ADVICE.md`): ask the former keeper. Ryan's queue of 20, item 11.
//
// What stood before: handing over the animals' round (rules 296) tells the new keeper where the housing is, and nothing else.
// A water place the former keeper had seen stays with them. Succession (reviewChores) moves nothing while both are alive, and
// moves nothing of a water place when either dies.
//
// From 312, in rich worlds:
//   ask      the keeper, short of water by their own reckoning of the housing or of a thirsty animal, and holding no water
//            place of their own, may ask the former keeper, when they can see them, where the water was fetched. It is the
//            work-handover talk (purpose `handover_work`, mode `ask_former`): real contact, said aloud, answered aloud.
//   answer   the former keeper tells one water place they saw themselves and the keeper does not already hold. The keeper
//            learns it as told (news.ts tellBelief). A place the former keeper only heard is not passed on. With nothing they
//            saw to tell, they say so and the keeper learns nothing.
//   after    the ordinary water fetch (production.ts waterLeaf, ranked from the keeper's own water beliefs) can then go there.
//            No new errand is invented, and the fetch is not given an extra weight.
//   unasked  generating the ask copies nothing. The former keeper's death does not copy it either, and does not lapse the
//            chore record: that still waits on the keeper leaving or the former keeper learning of the keeper's death.
//
// One switch (`rich-no-keeper-advice`). Nothing new is saved: the told belief, the talk and the cooldown are records that
// already existed. Nothing is drawn. Rules 311 and earlier, authored worlds and the switch thrown offer no such ask.
import { beliefsOf, anyBelief } from './belief_reads';
import { housingCapacity } from './farm_species';
import { knowsDeath } from './death_knowledge';
import { addEvent, addLog } from './events';
import { hasChoreHandover } from './chore_handover';
import { deceasedById } from './historical_index';
import { householdById } from './households';
import { expectedHousingWater } from './livestock_water';
import { tellBelief } from './news';
import type { Ctx } from './optutil';
import { stageOf } from './people';
import { completionContact } from './promise_knowledge';
import { runsRulesVersion } from './rulesversion';
import type { Belief, BuildingType, Person, World } from './types';
import { placeWords } from './dialogue';

export const KEEPER_FROM = 312;
export const KEEPER_ASK_LINE = 'The animals are short of water and I know no place to fetch it. Where did you get water for them?';
export const KEEPER_NONE_LINE = 'I never saw a water place I can tell you. What I only heard stays with me.';
export const KEEPER_ALREADY_LINE = 'You already know a water place. I will not add another.';

let enabled = true;
export const keeperAdviceOn = (): boolean => enabled;
/** Lab switch `rich-no-keeper-advice` (never saved or hashed). */
export function setKeeperAdvice(on: boolean): void { enabled = on; }
export const hasKeeperAdvice = (w: World): boolean => enabled && hasChoreHandover(w) && runsRulesVersion(w, KEEPER_FROM);

const nameOf = (w: World, id: number): string => {
  const e = w.byId.get(id);
  return e && e.ent === 'person' ? e.name : deceasedById(w, id)?.name ?? 'someone';
};

/** A water place this person holds, whoever told it and however stale. One is enough to fetch from. */
export function knowsWaterPlace(p: Person): boolean {
  // Nearly everybody knows one, and the index finds it at once. Only somebody who seems to know none is looked through.
  for (const id of p.bykind.water ?? []) if (p.beliefs[id]?.kind === 'water') return true;
  return Object.values(p.beliefs).some((b) => b.kind === 'water');
}

/**
 * Short by this person's own reckoning: a thirsty animal of the household, or housing they know holds residents and less than
 * one unit of water for each of them. Not the world's true store.
 */
export function housingShortOfWater(w: World, p: Person): boolean {
  const ours = beliefsOf(p, 'livestock').filter((b) => b.sheep?.hhId === p.hhId);
  if (ours.some((b) => b.sheep!.thirsty)) return true;
  return anyBelief(p, 'building', (h) => {
    if (h.hh !== p.hhId || !h.btype || housingCapacity(h.btype as BuildingType) <= 0) return false;
    const residents = ours.filter((b) => b.sheep!.housing === h.id);
    return residents.length > 0 && expectedHousingWater(w, h, residents) < residents.length;
  });
}

/** The living former keeper of this person's household round, or null. Their knowledge is not read. */
export function formerKeeper(w: World, p: Person): Person | null {
  if (!hasKeeperAdvice(w)) return null;
  const rec = householdById(w, p.hhId)?.chore;
  if (!rec || rec.keeper !== p.id || knowsDeath(p, rec.former)) return null;
  const f = w.byId.get(rec.former);
  return f && f.ent === 'person' && f.alive ? f : null;
}

/** The keeper may raise the ask (options_social.ts). Returns the former keeper, whose mind is not consulted. */
export function keeperMayAsk(ctx: Ctx): Person | null {
  const { world: w, p } = ctx;
  if (!hasKeeperAdvice(w) || ctx.criticals.length || ctx.dangers.length || stageOf(w, p) === 'child') return null;
  if (knowsWaterPlace(p) || !housingShortOfWater(w, p)) return null;
  const former = formerKeeper(w, p);
  if (!former || (p.cooldowns['handover:' + former.id] ?? 0) > w.tick) return null;
  return former;
}

/** A water place the speaker saw themselves and the listener does not hold. The nearest to the listener, lowest id on a tie. */
export function personallySeenWater(speaker: Person, listener: Person): Belief | null {
  let best: Belief | null = null;
  let bd = Infinity;
  for (const b of Object.values(speaker.beliefs)) {
    if (b.kind !== 'water' || b.src !== 'seen' || listener.beliefs[b.id]) continue;
    const d = Math.hypot(b.x - listener.x, b.y - listener.y);
    if (d < bd || (d === bd && (best === null || b.id < best.id))) { bd = d; best = b; }
  }
  return best;
}

/** The ask, said in contact (work_handover.ts proposeHandover, mode `ask_former`). Null when it could not be said. */
export function proposeKeeperAdvice(w: World, a: Person, b: Person): string | null {
  if (!hasKeeperAdvice(w) || !completionContact(w, a, b)) return null;
  const former = formerKeeper(w, a);
  if (!former || former.id !== b.id || knowsWaterPlace(a) || !housingShortOfWater(w, a)) return null;
  a.cooldowns['handover:' + b.id] = w.tick + 400;
  const line = `${a.name} asked ${b.name} where to fetch water for the animals.`;
  addLog(w, a, 'social', line);
  addLog(w, b, 'social', line);
  addEvent(w, 'social', line, [a.id, b.id], a.x, a.y);
  return KEEPER_ASK_LINE;
}

/** The answer, said in contact. One seen place is told. Nothing heard, and nothing already known, is copied. */
export function answerKeeperAdvice(w: World, a: Person, b: Person): string | null {
  if (!hasKeeperAdvice(w) || !completionContact(w, a, b)) return null;
  const former = formerKeeper(w, a);
  if (!former || former.id !== b.id) return null;
  if (knowsWaterPlace(a)) return KEEPER_ALREADY_LINE;
  const spot = personallySeenWater(b, a);
  if (!spot || !tellBelief(w, b, a, spot)) {
    const line = `${b.name} had no water place they had seen to tell ${a.name}.`;
    addLog(w, a, 'social', line);
    addLog(w, b, 'social', line);
    addEvent(w, 'social', line, [a.id, b.id], b.x, b.y);
    return KEEPER_NONE_LINE;
  }
  const line = `${b.name} told ${a.name} of a water place they had seen.`;
  addLog(w, a, 'social', line);
  addLog(w, b, 'social', line);
  addEvent(w, 'social', line, [a.id, b.id], b.x, b.y);
  return `I saw water ${placeWords(w, spot)}. Fetch it there.`;
}

/** The inspector's line: a water place the former keeper told this keeper. Read from the belief alone. */
export function keeperAdviceLines(w: World, p: Person): string[] {
  const rec = householdById(w, p.hhId)?.chore;
  if (!rec || rec.keeper !== p.id) return [];
  return Object.values(p.beliefs)
    .filter((b) => b.kind === 'water' && b.src === 'told' && b.from === rec.former)
    .map((b) => `${nameOf(w, rec.former)} told me of water they had seen, at ${b.x.toFixed(0)}, ${b.y.toFixed(0)}. I had not seen it myself.`);
}

export function validateKeeperAdvice(w: World): void {
  const eligible = w.settings.dynamics === 'rich' && runsRulesVersion(w, KEEPER_FROM);
  const asked = (mode?: string): boolean => mode === 'ask_former';
  if (!eligible && (w.conversations.some((c) => asked(c.data.handoverMode)) ||
      w.persons.some((p) => [p.activity, p.suspended].some((a) => asked((a?.data.conv as { handoverMode?: string } | undefined)?.handoverMode)))))
    throw Error('Unsupported keeper advice');
}
