import { newActivity } from './activities';
import { DAY, FIRE_FUEL_PER_WOOD, WEIGHT, isSolidHome } from './constants';
import { roomFor } from './economy';
import { errandCarries } from './errand_load';
import { hasHearth, knownColdHearth } from './hearth';
import { recentFailure } from './knowledge';
import { fuelValue, hasOffcuts } from './offcuts';
import { addOption, beliefsByKind, dangerAt, eta, pen, type Ctx } from './optutil';
import { CARRY_TO_STORE, homeStoreBelief } from './provision';
import { RULES_350_FROM, runsRulesVersion } from './rulesversion';
import { stockEvidence } from './stock_observation';
import type { Activity, Building, Items, Person, World } from './types';
import { fuelAvailable } from './warmth_duty';
import { winterCue } from './winter_shelter';
import { stillForUse } from './winter_pickup';

let enabled = true;
export const winterFuelOn = () => enabled;
export function setWinterFuel(on: boolean): void { enabled = on; }
const supported = (w: World) => w.settings.dynamics === 'rich' && runsRulesVersion(w, RULES_350_FROM);
export const hasWinterFuel = (w: World) => enabled && supported(w);
type Fuel = 'wood' | 'offcuts';

// Leave room for a food trip. Count loose fuel separately from a fire already burning.
function fits(w: World, items: Items, cap: number, k: Fuel): boolean {
  const stored = (items.wood ?? 0) * fuelValue('wood') +
    (hasOffcuts(w) ? (items.offcuts ?? 0) * fuelValue('offcuts') : 0);
  return stored + fuelValue(k) <= 2 * FIRE_FUEL_PER_WOOD
    && roomFor(items, cap - WEIGHT.grain * CARRY_TO_STORE, k, w) >= 1;
}

function spare(w: World, p: Person, k: Fuel): boolean {
  if (fuelAvailable(w, p, k) < 1 || errandCarries(w, p, k)) return false;
  if (p.commitments.some(c => c.kind === 'work' && c.status === 'active' &&
      (c.milestone === 'fire kept' || (k === 'wood' && c.milestone === 'sound again')))) return false;
  if (k === 'offcuts') return hasOffcuts(w);
  return !beliefsByKind(p, ['site']).some(s => s.hh === p.hhId && (s.need?.wood ?? 0) > 0)
    && !beliefsByKind(p, ['building']).some(b => b.hh === p.hhId && isSolidHome(b.btype) && (b.cond ?? 100) < 60);
}

export function winterFuelOption(ctx: Ctx): void {
  const { world: w, p } = ctx;
  if (!hasWinterFuel(w) || !winterCue(w) || !hasHearth(w) || !p.hhId || p.cartId || ctx.stage === 'child'
      || ctx.critical || ctx.drives.hunger > 30 || ctx.drives.thirst > 30 || ctx.drives.energy > 45
      || p.needs.warmth < 55 || (!(p.inv.wood ?? 0) && !(p.inv.offcuts ?? 0))) return;
  const b = homeStoreBelief(p);
  if (!b || !isSolidHome(b.btype) || b.src !== 'seen' || (b.cond ?? 0) <= 0 || !b.items || !b.hearth
      || b.hearth.fuel === null || w.tick - b.hearth.seen >= DAY || knownColdHearth(ctx, b)
      || recentFailure(w, p, b.id, 320)) return;
  const sight = stockEvidence(w, b);
  if (sight.mode !== 'counted' || sight.src !== 'seen' || sight.origin !== p.id || sight.seen === null
      || w.tick - sight.seen >= DAY || !sight.cap || sight.full) return;
  const inside = p.indoors === b.id;
  if (!inside && (ctx.night || ctx.dangers.length || dangerAt(ctx, b.x, b.y) > 0)) return;
  const walk = inside ? 0 : eta(ctx, b.x, b.y);
  const base = 30, util = base - pen(walk);
  if (util < 8) return;
  const item = (['offcuts', 'wood'] as const).find(k => fits(w, b.items!, sight.cap!, k) && spare(w, p, k)
    && !stillForUse(w, p, b.id, k, ctx));
  if (!item) return;
  const label = 'Store ' + (item === 'wood' ? 'a log' : 'offcuts') + ' for winter';
  const goal = 'to have fuel at home before the winter cold';
  addOption(ctx, {
    kind: 'deposit', label, goal, need: null, util, parts: [['winter is near and fuel is low at home', base], ['walking', -pen(walk)]],
    targetId: b.id, tag: 'store', key: `winter_fuel:${b.id}:${item}`, eta: walk + 9, cargo: { [item]: 1 },
    make: () => newActivity(w, p, {
      kind: 'deposit', label, goal, targetId: b.id, targetType: 'building', tx: b.x, ty: b.y,
      spotX: b.x, spotY: b.y, utility: util, minCommit: 9, maxTicks: 600,
      data: { winterFuel: item, items: { [item]: 1 } },
    }),
  });
}

export const isWinterFuel = (w: World, a: Activity) =>
  a.kind === 'deposit' && a.data.winterFuel !== undefined && supported(w);

// A new tool project can otherwise claim the last log between seeing the
// hearth option and trying to start it. Existing projects keep their claims.
export function toolWouldTakeHearthFuel(ctx: Ctx, wants: Items): boolean {
  const { world: w, p } = ctx;
  if (!hasWinterFuel(w) || !p.indoors || !wants.wood || (hasOffcuts(w) && fuelAvailable(w, p, 'offcuts') > 0)) return false;
  const logs = fuelAvailable(w, p, 'wood');
  if (logs > wants.wood) return false;
  const key = logs > 0 ? 'hearth_fuel:' + p.indoors : 'hearth_supply:' + p.indoors + ':wood';
  return ctx.options.some(o => o.key === key && o.util > 0);
}

// Preparing for later is discretionary. A newly adopted plan may need the spare.
export function reconsiderWinterFuel(ctx: Ctx): void {
  if (!hasWinterFuel(ctx.world)) return;
  const idx = ctx.options.findIndex(o => o.key.startsWith('winter_fuel:'));
  if (idx < 0) return;
  const k = ctx.options[idx].cargo?.wood ? 'wood' : 'offcuts';
  if (!spare(ctx.world, ctx.p, k)) ctx.options.splice(idx, 1);
}

function validLoad(a: Activity): boolean {
  const k = a.data.winterFuel;
  return a.kind === 'deposit' && a.targetType === 'building' && (k === 'wood' || k === 'offcuts')
    && !!a.data.items && Object.keys(a.data.items).length === 1 && a.data.items[k] === 1;
}

export function winterFuelRefusal(w: World, p: Person, a: Activity, b: Building | undefined): string | undefined {
  if (a.data.winterFuel === undefined) return;
  if (!isWinterFuel(w, a) || !validLoad(a)) return 'invalid winter fuel load';
  if (!winterCue(w)) return 'the time to prepare for winter has passed';
  if (!b || p.indoors !== b.id || !p.hhId || b.hhId !== p.hhId || !isSolidHome(b.type) || b.condition <= 0 || !b.hearth)
    return 'must be inside my home with its hearth';
  const k = a.data.winterFuel as Fuel;
  if (!spare(w, p, k)) return 'the fuel is no longer spare';
  if (stillForUse(w, p, b.id, k)) return 'I still need that for work';
  if (!fits(w, b.store.items, b.store.cap, k)) return 'enough fuel already or too little room for food';
}

export function validateWinterFuel(w: World): void {
  for (const p of w.persons) for (const a of [p.activity, p.suspended]) {
    if (a && a.data.winterFuel !== undefined && (!supported(w) || !validLoad(a)))
      throw new Error('invalid save: winter fuel load');
  }
}
