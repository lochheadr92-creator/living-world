// Rules 300 (`docs/OPEN_PADDOCK.md`): the open paddock. Ryan, 1 December 2026: "animals dont sit inside pens they sit outside it, so
// they need to be just a boundary of some kind which allows them to walk around inside it".
//
// What stood before (rules 267 to 299; registry.ts, livestock.ts): a paddock was a solid 3 by 3 building like a barn. Nothing could stand
// in it, a housed animal was held within a tile and a half of the door tile (just outside the bottom-left corner), and the whole herd stood
// in one heap at the gate.
//
// From rules 300:
//   - A paddock's ground is not solid (registry.ts registerBuilding). It is still the paddock's: nothing is laid out, planted or grown on it.
//   - A path across it costs PEN_PATH_COST times the open ground (pathfinding.ts tileCost), so people go round a paddock unless they are
//     going into it. The door tile, the trough and the store stay where they were.
//   - A housed animal of an open paddock is at home inside the fence as well as at the gate (`atPen`): it eats and drinks from the store,
//     breeds and waits its turn at the water there. With nothing to graze or drink outside, it walks to a spot of its own inside and stands,
//     and moves to another every PEN_DWELL ticks (`penSpot`: from the animal's id and the tick, no random draw).
//   - A paddock animal still grazes and drinks within two tiles of the gate as before (livestock.ts forage), and comes back in afterwards.
//   - The keeper walks to the animal as to any animal, which is now inside the fence.
// Barns and chicken cages are unchanged: solid, their animals at the door.
//
// One switch (`rich-no-open-paddock`): the animals are held at the gate as before. The ground of a paddock stays open with the switch off,
// because the solid map is set when the paddock is registered; the arm removes where the animals stand, not the open ground.
import { hashUnit } from './rng';
import { runsRulesVersion } from './rulesversion';
import type { Animal, World } from './types';

export const OPEN_PADDOCK_FROM = 300;
/** what a step across a paddock costs a path, against open ground: enough that a walk goes round it */
export const PEN_PATH_COST = 4;
/** how long a housed animal keeps to one spot of the paddock */
export const PEN_DWELL = 400;
const PEN_MARGIN = 0.45;
const PEN_PACE = 0.02;

let on = true;
export const openPaddockSwitchOn = (): boolean => on;
export function setOpenPaddock(enabled: boolean): void { on = enabled; }

type Pen = { type: string; x: number; y: number; w: number; h: number; doorX: number; doorY: number };

/** the ground of a paddock is open from rules 300, whatever the switch says */
export const paddockGroundOpen = (w: World, type: string): boolean => type === 'paddock' && w.settings.dynamics === 'rich' && runsRulesVersion(w, OPEN_PADDOCK_FROM);
/** this housing keeps its animals inside the fence */
export const isOpenPaddock = (w: World, b: Pen): boolean => on && paddockGroundOpen(w, b.type);
export const insidePen = (b: Pen, x: number, y: number): boolean => x >= b.x && x < b.x + b.w && y >= b.y && y < b.y + b.h;
/** at home: within a tile and a half of the door as before, or inside the fence of an open paddock */
export const atPen = (w: World, a: { x: number; y: number }, home: Pen): boolean =>
  Math.hypot(a.x - home.doorX, a.y - home.doorY) <= 1.5 || (isOpenPaddock(w, home) && insidePen(home, a.x, a.y));

/** where this animal stands in its paddock for now */
export function penSpot(w: World, a: Animal, home: Pen): { x: number; y: number } {
  const turn = Math.floor((w.tick + a.id * 53) / PEN_DWELL);
  return { x: home.x + PEN_MARGIN + hashUnit(a.id, turn, 11) * (home.w - 2 * PEN_MARGIN), y: home.y + PEN_MARGIN + hashUnit(a.id, turn, 29) * (home.h - 2 * PEN_MARGIN) };
}

/** one step toward its spot for an animal already inside the fence: a straight line, which cannot leave the paddock */
export function penStep(w: World, a: Animal, home: Pen): void {
  const spot = penSpot(w, a, home), dx = spot.x - a.x, dy = spot.y - a.y, far = Math.hypot(dx, dy);
  if (far < 0.08) return;
  const step = Math.min(PEN_PACE, far);
  a.heading = Math.atan2(dy, dx);
  a.x += (dx / far) * step;
  a.y += (dy / far) * step;
}
