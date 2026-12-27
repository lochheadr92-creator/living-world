// Rules 371: a household keeps some water at home.
//
// People have been able to drink from a store at home since rules 67 (stored_water.ts), and no home ever held any: water was fetched
// only for a dependant already thirsty, for the crops or for the animals. So everybody walked to a well on waking and again all day.
//
// Now somebody who is at a well, with nothing pressing and room in the pack, draws a little more than they need when they remember the
// store at home as low. Nobody sets out for it: it is drawn only by somebody already standing there.
// They carry it on with whatever they do next and set it down when they next come in at their own door, which is no walk either.
// Whoever wakes thirsty there drinks from it through the option they have always had.
//
// Kept back: a drink for themselves, and anything they have promised. What they remember of the store is their own knowledge of it
// (own_stores.ts). Nothing new is saved. The household's water is ordinary water in an ordinary store.
import { newActivity } from './activities';
import { WORK, isSolidHome } from './constants';
import { invRoom, roomFor, transfer } from './economy';
import { observe } from './knowledge';
import type { Ctx } from './optutil';
import { addOption, beliefsByKind, eta, pen } from './optutil';
import { reservedFor } from './reserved_goods';
import { runsRulesVersion } from './rulesversion';
import type { Belief, Person, World } from './types';

let enabled = true;
/** Lab switch (never saved or hashed): `rich-no-home-water`. */
export const homeWaterOn = (): boolean => enabled;
export function setHomeWater(on: boolean): void { enabled = on; }
export const hasHomeWater = (w: World): boolean => enabled && w.settings.dynamics === 'rich' && runsRulesVersion(w, 371);

/** A drink each, and never more than six: a hut's store is wanted for food. */
export const HOME_WATER_MOST = 6;
/** Drawn in one go for the house. */
export const HOME_WATER_DRAW = 3;
/** Standing at the well, not on the way to it. */
export const AT_THE_WELL = 3;
/** They are there already and it is soon done, so only something pressing, or being tired out, goes before it. */
const WORTH = 58;

/** How much a household of this size likes to have by them. */
export const homeWaterAim = (members: number): number => Math.min(HOME_WATER_MOST, Math.max(2, members));

function ownHome(p: Person): Belief | undefined {
  if (!p.hhId) return undefined;
  return beliefsByKind(p, ['building']).find((b) => b.hh === p.hhId && isSolidHome(b.btype) && (b.cond ?? 0) > 0);
}

/** Offered with the other wants of the day: a little more water for the house while they are at the well. */
export function homeWaterOption(ctx: Ctx): void {
  const { world: w, p } = ctx;
  if (!hasHomeWater(w) || ctx.stage === 'child' || ctx.critical || ctx.dangers.length || p.indoors || p.cartId) return;
  if (ctx.drives.thirst > 30 || ctx.drives.hunger > 45) return;
  const at = beliefsByKind(p, ['building']).find((b) => b.btype === 'well' && (b.items?.water ?? 0) >= 1 && Math.hypot(b.x - p.x, b.y - p.y) <= AT_THE_WELL);
  if (!at) return;
  const home = ownHome(p);
  if (!home) return;
  const aim = homeWaterAim(w.households.find((h) => h.id === p.hhId)?.members.length ?? 1), have = home.items?.water ?? 0;
  const carried = Math.max(0, (p.inv.water ?? 0) - 1 - reservedFor(w, p, 'water'));
  const want = Math.min(HOME_WATER_DRAW, aim - have - carried);
  if (have * 2 > aim || want < 1 || invRoom(w, p, 'water') < 1) return;
  // a sight of a shared well says only that it holds water (seen_stock.ts), so they draw until they have enough or it is empty
  const n = Math.min(want + (p.inv.water ? 0 : 1), invRoom(w, p, 'water')), goal = 'to keep some water at home', walk = eta(ctx, at.x - 0.5, at.y + 1.5), util = WORTH - pen(walk);
  addOption(ctx, {
    kind: 'fetch_water', label: 'Draw some water for home', goal, need: null, util, parts: [['little water at home, and I am at the well', WORTH], ['walking', -pen(walk)]], eta: walk + WORK.water * n, key: `home_water:${at.id}`, targetId: at.id, tag: 'water',
    make: () => newActivity(w, p, { kind: 'fetch_water', label: 'Drawing water for home', goal, targetId: at.id, targetType: 'building', tx: at.x, ty: at.y, spotX: at.x - 0.5, spotY: at.y + 1.5, amount: n, utility: util, minCommit: 20, maxTicks: 800, data: { fromWell: true } }),
  });
}

/** In at their own door with water to spare: it is set down in the household's store. Returns how much. */
export function setDownWater(w: World, p: Person): number {
  if (!p.indoors || !p.hhId || !hasHomeWater(w)) return 0;
  const spare = (p.inv.water ?? 0) - 1 - reservedFor(w, p, 'water');
  if (spare < 1) return 0;
  const b = w.byId.get(p.indoors);
  if (!b || b.ent !== 'building' || b.hhId !== p.hhId || !isSolidHome(b.type) || b.condition <= 0) return 0;
  const aim = homeWaterAim(w.households.find((h) => h.id === p.hhId)?.members.length ?? 1);
  const n = Math.min(spare, aim - (b.store.items.water ?? 0), roomFor(b.store.items, b.store.cap, 'water'));
  if (n < 1) return 0;
  const put = transfer(w, p.inv, b.store.items, b.store.cap, 'water', n, 'person:' + p.id, 'building:' + b.id, 'water set down at home');
  if (put) observe(w, p, b);
  return put;
}
