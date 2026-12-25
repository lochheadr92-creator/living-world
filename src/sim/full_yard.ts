// Rules 372: a full workshop is remembered as full, and somebody clears it.
//
// A timber yard holds 70 by weight. In one town of four it stood at 67 to 69 for weeks: twenty wood, twenty bundles of offcuts, nine
// fibre, and a finished sawing that could not be put down for want of room. People went on walking there to work, and bringing wood to
// it, because nothing they planned by asked whether the product would fit. The same at a quarry with its twenty stone.
//
// ROOM. Whoever has seen a workshop in the last half day knows from their own record of it (FacilitySnapshot, exact for what is worked
//   there) whether what a batch makes would fit. Where it would not, they neither go to work it nor bring anything for it.
// CLEAR. Somebody the stock is open to (bench_access.ts) who remembers such a workshop as full takes a load away: offcuts first, then
//   fibre, wood or stone beyond what two batches need. Offcuts are then stacked at home for the hearth. Wood and stone go the way any
//   spare wood and stone already goes.
//
// Nothing new is saved.
import { newActivity } from './activities';
import { opensFreeStock, takeableAtBench } from './bench_access';
import { BUILD_DEF, DAY, WEIGHT } from './constants';
import { invWeight, roomFor } from './economy';
import { outputWeight } from './facilities';
import { recentFailure } from './knowledge';
import { hasOffcuts } from './offcuts';
import { nightMult, weatherMult } from './options_work';
import type { Ctx } from './optutil';
import { addOption, beliefsByKind, dangerAt, eta, pen, spotNear } from './optutil';
import { carryCap } from './people';
import { collectLeaf } from './production';
import { homeStoreBelief } from './provision';
import type { Recipe } from './recipes';
import { reservedFor } from './reserved_goods';
import { runsRulesVersion } from './rulesversion';
import type { Belief, BuildingType, ItemKind, Items, World } from './types';

let enabled = true;
/** Lab switch (never saved or hashed): `rich-no-full-yard`. */
export const fullYardOn = (): boolean => enabled;
export function setFullYard(on: boolean): void { enabled = on; }
export const hasFullYard = (w: World): boolean => enabled && w.settings.dynamics === 'rich' && runsRulesVersion(w, 372);

/** A sight older than this is not enough to stay away on. */
const FRESH = DAY / 2;
/** Less room than this, and it is as good as full. */
export const NEARLY_FULL = 4;
/** What one person takes away at a time, by weight, if the pack has room for it. */
export const CLEAR_LOAD = 8;
/** Left for whoever works there next: about two batches. */
const LEAVE: Partial<Record<ItemKind, number>> = { wood: 6, stone: 6, fibre: 4 };
const CLEARED: readonly ItemKind[] = ['offcuts', 'fibre', 'wood', 'stone'];
/** Enough offcuts at home for a few days of hearth. */
export const HOME_OFFCUTS = 8;

/** The weight of what they remember lying there: exact for what the workshop uses and makes, a glance for the rest. */
export function rememberedWeight(b: Belief): number {
  const seen: Items = { ...b.items, ...b.ops?.inputs, ...b.ops?.output };
  let sum = 0;
  for (const k in seen) sum += (seen[k as ItemKind] ?? 0) * WEIGHT[k as ItemKind];
  return sum;
}
const freeAt = (b: Belief): number => BUILD_DEF[b.btype as BuildingType].cap - rememberedWeight(b);

/** By their own record, would what this recipe makes find no room there? */
export function knownFull(w: World, b: Belief, r: Recipe): boolean {
  if (!hasFullYard(w) || b.kind !== 'building' || !b.ops || w.tick - b.seen > FRESH) return false;
  const free = freeAt(b);
  // a batch that is done and still lies on the bench
  if (b.ops.job && b.ops.progress >= 1 && b.ops.readyAt <= w.tick) {
    let made = 0;
    for (const k in b.ops.yields) made += (b.ops.yields[k as ItemKind] ?? 0) * WEIGHT[k as ItemKind];
    if (made > free) return true;
  }
  let freed = 0;
  for (const from of [r.inputs, r.fuel]) for (const k in from) freed += (from[k as ItemKind] ?? 0) * WEIGHT[k as ItemKind];
  const out = outputWeight(r, w);
  return out > 0 && free + freed < out;
}

/** What this person could take away to make room, lightest use first. */
export function clearable(ctx: Ctx, b: Belief): Items {
  const { world: w, p } = ctx, out: Items = {}, home = homeStoreBelief(p);
  let room = Math.min(CLEAR_LOAD, carryCap(w, p) - invWeight(p));
  for (const k of CLEARED) {
    const there = b.ops?.inputs[k] ?? b.ops?.output[k] ?? 0;
    let n = Math.min(takeableAtBench(w, p, b, k, there), there - (LEAVE[k] ?? 0));
    if (k === 'offcuts') n = Math.min(n, home ? HOME_OFFCUTS - (home.items?.offcuts ?? 0) - (p.inv.offcuts ?? 0) : 0);
    n = Math.floor(Math.min(n, room / WEIGHT[k]));
    if (n < 1) continue;
    out[k] = n;
    room -= n * WEIGHT[k];
  }
  return out;
}

export function fullYardOptions(ctx: Ctx): void {
  const { world: w, p } = ctx;
  if (!hasFullYard(w) || ctx.stage === 'child' || ctx.night) return;
  const yards = beliefsByKind(p, ['building']).filter((b) => b.ops && (b.cond ?? 0) > 0 && w.tick - b.seen <= DAY && freeAt(b) < NEARLY_FULL && opensFreeStock(w, p, b) && !recentFailure(w, p, b.id, 320));
  yards.sort((a, b) => eta(ctx, a.x, a.y) - eta(ctx, b.x, b.y) || a.id - b.id);
  for (const b of yards.slice(0, 2)) {
    const items = clearable(ctx, b);
    if (Object.keys(items).length) { collectLeaf(ctx, b, items, 30, `to make room at the ${String(b.btype).replace('_', ' ')}`, 'store'); break; }
  }
  offcutsHome(ctx);
}

/** Offcuts in the pack that no fire or promise of theirs is waiting for go home for the hearth. */
function offcutsHome(ctx: Ctx): void {
  const { world: w, p } = ctx, b = homeStoreBelief(p);
  if (!b || !hasOffcuts(w) || recentFailure(w, p, b.id, 320)) return;
  const cap = BUILD_DEF[b.btype as BuildingType].cap;
  const n = Math.min((p.inv.offcuts ?? 0) - reservedFor(w, p, 'offcuts'), HOME_OFFCUTS - (b.items?.offcuts ?? 0), roomFor(b.items ?? {}, cap - 8, 'offcuts'));
  if (n < 2) return;
  const walk = eta(ctx, b.x, b.y), base = 22, util = (base - pen(walk) - 22 * dangerAt(ctx, b.x, b.y)) * nightMult(ctx) * weatherMult(ctx);
  if (util < 8) return;
  const items: Items = { offcuts: n }, label = 'Stack offcuts at home', goal = 'to have fuel by the hearth';
  addOption(ctx, {
    kind: 'deposit', label, goal, need: null, util, parts: [['offcuts for our hearth', base], ['walking', -pen(walk)]], eta: walk + 20, key: `offcuts_home:${b.id}`, cargo: items, targetId: b.id, tag: 'store',
    make: () => {
      const spot = spotNear(w, p, b);
      return spot ? newActivity(w, p, { kind: 'deposit', label: 'Taking offcuts home', goal, targetId: b.id, targetType: 'building', tx: b.x, ty: b.y, spotX: spot.x, spotY: spot.y, utility: util, minCommit: 30, maxTicks: 600, data: { items } }) : null;
    },
  });
}
