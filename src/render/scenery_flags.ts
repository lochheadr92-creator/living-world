// Scenery switches (docs/SCENERY.md). Code constants, one per phase plus the two invented tiers, all on. There is no on-screen setting,
// key or menu item for them (PRODUCT_VISION.md allows no new viewer controls); scripts/browser/scenery_check.mjs flips them in the page
// to measure what a phase costs, and setting one to false here hides that phase without git.
export const SCENERY_FLAGS = {
  yards: true,
  homeLights: true,
  workshops: true,
  gatherings: true,
  history: true,
  farm: true,
  weather: true,
  people: true,
  /** Tier 2: invented objects standing for a real trait, life stage or skill */
  characterTier: true,
  /** Tier 3: decoration with no simulation meaning, gated by what the settlement has built */
  decorationTier: true,
};

export type SceneryFlag = keyof typeof SCENERY_FLAGS;
