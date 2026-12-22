import { newActivity } from './activities';
import { clothingWarmth } from './clothing';
import { FIRE_FUEL_PER_WOOD, REVIEW_EVERY } from './constants';
import { invRoom } from './economy';
import { warmthTarget } from './needs';
import { hasOffcuts } from './offcuts';
import { addOption, type Ctx } from './optutil';
import { reservedFor } from './reserved_goods';
import { hasHomeProtection, homeProtection } from './rules_340';
import { RULES_349_FROM, runsRulesVersion } from './rulesversion';
import { stockEvidence } from './stock_observation';
import type { Activity, Belief, Building, Person, World } from './types';
import { fuelAvailable } from './warmth_duty';

let enabled = true;
export const domesticHeatOn = () => enabled;
export function setDomesticHeat(on: boolean): void { enabled = on; }
const supported = (w: World) => w.settings.dynamics === 'rich' && runsRulesVersion(w, RULES_349_FROM);
export const hasDomesticHeat = (w: World) => enabled && supported(w);
type Fuel = 'wood' | 'offcuts';

/** Estimate with a roof the person has seen and only the heat they can account for. */
export function heatShortfall(w: World, p: Person, type: 'hut' | 'house', condition: number, heat: number): number {
  const cover = homeProtection({ type, condition });
  const dressed = p.pose === 'sleep' ? { ...p, pose: 'stand' as const } : p;
  return Math.max(0, 55 - warmthTarget(w, cover, 0, heat, clothingWarmth(w, dressed)));
}

/** The same physical response as the body, estimated with recent observations in this room. */
export function roomShortfall(w: World, p: Person, b: Belief): number | undefined {
  if (p.indoors !== b.id || !hasDomesticHeat(w) || !hasHomeProtection(w) || !p.hhId || b.hh !== p.hhId
      || b.src !== 'seen' || b.cond === undefined || b.cond <= 0 || (b.btype !== 'hut' && b.btype !== 'house')
      || !b.hearth || b.hearth.heat === null || b.hearth.fuel === null
      || w.tick - b.hearth.seen > REVIEW_EVERY * 2 || w.tick - b.seen > REVIEW_EVERY * 2) return;
  return heatShortfall(w, p, b.btype, b.cond, b.hearth.heat);
}

function freeUnit(w: World, p: Person, k: Fuel): boolean {
  return invRoom(w, p, k) >= 1 && reservedFor(w, p, k) <= (p.inv[k] ?? 0);
}

/** Only a counted, personally seen unit in the same room can replace an outside errand. */
export function fuelInRoom(ctx: Ctx, b: Belief): Fuel | undefined {
  const { world: w, p } = ctx;
  if (!roomShortfall(w, p, b) || fuelAvailable(w, p, 'wood') || fuelAvailable(w, p, 'offcuts')) return;
  const sight = stockEvidence(w, b);
  if (sight.mode !== 'counted' || sight.src !== 'seen' || sight.seen === null || w.tick - sight.seen > REVIEW_EVERY * 2) return;
  if (hasOffcuts(w) && (b.items?.offcuts ?? 0) >= 1 && freeUnit(w, p, 'offcuts')) return 'offcuts';
  if ((b.items?.wood ?? 0) >= 1 && freeUnit(w, p, 'wood')) return 'wood';
}

export function offerHearthSupply(ctx: Ctx, b: Belief, item: Fuel, base: number, pressure: number): void {
  const label = item === 'offcuts' ? 'Take stored offcuts for the hearth' : 'Take a stored log for the hearth';
  const goal = 'to heat the room without going outside';
  addOption(ctx, {
    kind: 'withdraw', need: 'warmth', targetId: b.id, label, goal, tag: 'fire',
    key: `hearth_supply:${b.id}:${item}`, eta: 9, util: base + pressure,
    parts: [['fuel seen here', base], ['this room feels cold', pressure]],
    make: () => newActivity(ctx.world, ctx.p, {
      kind: 'withdraw', label, goal, need: 'warmth', here: true, targetId: b.id, targetType: 'building',
      utility: base + pressure, minCommit: 9, maxTicks: 45, data: { hearthSupply: item, items: { [item]: 1 } },
    }),
  });
}

export const isHearthSupply = (w: World, a: Activity) =>
  a.kind === 'withdraw' && a.data.hearthSupply !== undefined && supported(w);

/** Only the worker physically at the fitting can check a change since the last sight. */
export function heatAlreadySufficient(w: World, p: Person, b: Building): string | undefined {
  if (!hasDomesticHeat(w) || p.indoors !== b.id || !b.hearth) return;
  if (b.hearth.fuel >= FIRE_FUEL_PER_WOOD) return 'the hearth already has fuel for a while';
  const seen = p.beliefs[b.id];
  if (seen && roomShortfall(w, p, { ...seen, cond: b.condition, seen: w.tick,
    hearth: { ...b.hearth, seen: w.tick } }) === 0) return 'the room is warm enough for now';
}

function validLoad(a: Activity): boolean {
  const k = a.data.hearthSupply;
  return a.kind === 'withdraw' && a.targetType === 'building' && (k === 'wood' || k === 'offcuts')
    && !!a.data.items && Object.keys(a.data.items).length === 1 && a.data.items[k] === 1;
}

/** Physical check at the start and immediately before the ordinary storage transfer. */
export function supplyRefusal(w: World, p: Person, a: Activity, b: Building | undefined): string | undefined {
  if (a.data.hearthSupply === undefined) return;
  if (!isHearthSupply(w, a) || !validLoad(a)) return 'invalid hearth supply';
  if (!b || p.indoors !== b.id || b.hhId !== p.hhId || !p.hhId || !b.hearth || b.condition <= 0)
    return 'must be inside my home with its hearth';
  const k = a.data.hearthSupply as Fuel;
  const enough = heatAlreadySufficient(w, p, b);
  if (enough) return enough;
  if (!freeUnit(w, p, k)) return 'no room for unreserved hearth fuel';
  if ((b.store.items[k] ?? 0) < 1) return 'the stored fuel is gone';
}

export function validateHearthSupplies(w: World): void {
  for (const p of w.persons) for (const a of [p.activity, p.suspended]) {
    if (a && a.data.hearthSupply !== undefined && (!supported(w) || !validLoad(a)))
      throw new Error('invalid save: indoor hearth supply');
  }
}
