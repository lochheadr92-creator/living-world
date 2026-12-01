// Rules 305 (`docs/SAPLING_SITE.md`): a sapling never takes root in a doorway, nor where it would shut ground in.
//
// What stood before (sources.ts updateSources, every rules version): a grown tree seeds a sapling on any free grass or forest tile
// within three tiles of it, away from the camp's hub and the water's edge. A sapling is solid from the moment it appears. The door
// tile of a hut is free land, so a sapling could take it, and from then nobody inside could leave ("home exit is blocked",
// habitation.ts leaveHome) and nobody could enter. In the ordinary river world at rules 303 and 304 a sapling took the door tile of
// the Sorrel hut at tick 136365 while Sofia and Finn slept inside; every errand of theirs ended "took too long" without a step taken,
// and both died of thirst four and a half tiles from the river (`C:\dev\_claude_scratch\arch-challenge-20261130\THIRST_TRACE.md`).
// It is the fault rules 190 repaired for graves (grave_site.ts). Rules 252 made it eight times as likely.
//
// From rules 305, two separately switched parts, asked only where a sapling would otherwise have been seeded:
// - door: not on the door tile of a standing building, nor where the door of a laid-out site will be.
// - access: not where somebody stands, and not where the walkable tiles around it would stop connecting to one another
//   (construction_access.ts preservesAccess, the check a new building site has passed since rules 19). This is the sapling that would
//   close the last gap beside a door, or wall off a pocket of ground.
// A refused seed is simply not sown: the tree may seed again at its next turn. A tree planted by hand (forestry.ts) already keeps two
// tiles from every building and site and is not touched; rocks, ore and fruit trees are never created while a world runs.
//
// Nothing saved, no random draw (the tree's draws are made before the question is asked, as before). Rich worlds at rules 305 and
// later only; below 305, authored worlds and with a part off, as before.
import { preservesAccess } from './construction_access';
import { isDoorTile } from './grave_site';
import { runsRulesVersion } from './rulesversion';
import type { World } from './types';

export const SAPLING_SITE_FROM = 305;

const on = { door: true, access: true };
export type SaplingSitePart = keyof typeof on;
export const SAPLING_SITE_PARTS = Object.keys(on) as SaplingSitePart[];
export const saplingSitePartOn = (part: SaplingSitePart): boolean => on[part];
/** Lab switch (never saved or hashed): a part off, a rules-305 rich world seeds saplings there as before. */
export function setSaplingSite(enabled: boolean, part?: SaplingSitePart): void {
  if (part) on[part] = enabled;
  else for (const k of SAPLING_SITE_PARTS) on[k] = enabled;
}
export const saplingSiteOn = (w: World, part: SaplingSitePart): boolean =>
  on[part] && w.settings.dynamics === 'rich' && runsRulesVersion(w, SAPLING_SITE_FROM);

/** May a self-seeded sapling take this tile, as far as this rule is concerned? (The caller still asks for free land, soil and room.) */
export function saplingMayTake(w: World, tx: number, ty: number): boolean {
  if (saplingSiteOn(w, 'door') && isDoorTile(w, tx, ty)) return false;
  if (saplingSiteOn(w, 'access') && !preservesAccess(w, tx, ty, 1, 1)) return false;
  return true;
}
