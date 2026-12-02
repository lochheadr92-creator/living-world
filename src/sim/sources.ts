import { productiveRate } from './ecology';
import { nearbyWaterFraction } from './hydrology';
import { hasMemoryRetention } from './memory_retention';
import { hubWithin } from './settlements';
import { regrowRate } from './hardship';
import { moreGrain, wildPlenty } from './plenty';
import { treeSeedChance } from './tree_regrowth';
import { SAPLING_TICKS, SOURCE_ITEM, SOURCE_MAX, SOURCE_REGROW } from './constants';
import { ledgerCreate, ledgerSpoil } from './economy';
import { addFx } from './events';
import { hashUnit } from './rng';
import { isFreeLand, newId, registerSource, unregisterSource } from './registry';
import type { Source, SourceType, World } from './types';
import { T } from './types';
import { treeRng } from './keyed_draws';
import { saplingMayTake } from './sapling_site';

export function makeSource(world: World, type: SourceType, x: number, y: number, amount?: number, growth = 1): Source {
  const capacity = type === 'wild_grain' && moreGrain(world) ? 8 : SOURCE_MAX[type];
  const s: Source = {
    ent: 'source',
    id: newId(world),
    type,
    x,
    y,
    item: SOURCE_ITEM[type],
    amount: amount ?? capacity,
    max: capacity,
    reserved: 0,
    // in a rich world rock does not grow back: what the land has is what there is, and after that the quarry (an authored world is as it was)
    regrowEvery: type === 'rock' && world.settings.dynamics === 'rich' ? 0 : SOURCE_REGROW[type] * (world.settings.harsh ? 1.7 : 1),
    regrowTimer: Math.floor(hashUnit(x, y, 5) * SOURCE_REGROW[type]),
    variant: Math.floor(hashUnit(x, y, 13) * 4),
    growth,
    solid: type === 'tree' || type === 'rock' || type === 'fruit_tree' || type === 'ore_vein' || type === 'outcrop',
    lastTaker: 0,
    lastTakeTick: -9999,
  };
  registerSource(world, s);
  if (type === 'tree') world.stats.trees = (world.stats.trees ?? 0) + 1;
  return s;
}

export function fellTree(world: World, s: Source): void {
  unregisterSource(world, s);
  world.stats.trees = (world.stats.trees ?? 1) - 1;
  const stump={x:s.x,y:s.y,tick:world.tick};
  // A stump is a cosmetic tile mark, not a felling ledger. Keep only the latest mark.
  const prior=hasMemoryRetention(world)?world.stumps.findIndex(q=>q.x===s.x&&q.y===s.y):-1;
  if(prior>=0)world.stumps[prior]=stump;else world.stumps.push(stump);
  addFx(world, 'fell', s.x + 0.5, s.y + 0.5, s.variant);
}

function treesNear(world: World, x: number, y: number, r: number): number {
  let n = 0;
  for (let yy = y - r; yy <= y + r; yy++) {
    for (let xx = x - r; xx <= x + r; xx++) {
      if (xx < 0 || yy < 0 || xx >= world.W || yy >= world.H) continue;
      const id = world.occ[yy * world.W + xx];
      if (!id) continue;
      const e = world.byId.get(id);
      if (e && e.ent === 'source' && e.type === 'tree') n++;
    }
  }
  return n;
}

/**
 * A grown tree's seed lands on this tile: a sapling starts if the ground will take it (free grass or forest, away from the camp's hub
 * and the water's edge, not too many trees about) and, from rules 305 (sapling_site.ts), if it is not a doorway and shuts nothing in.
 */
export function seedSapling(world: World, tx: number, ty: number): Source | null {
  if (!isFreeLand(world, tx, ty)) return null;
  const t = world.terrain[ty * world.W + tx];
  const nearCamp = hubWithin(world, tx, ty, 7);
  if ((t === T.GRASS || t === T.FOREST) && !nearCamp && treesNear(world, tx, ty, 3) < 9 && world.waterDist[ty * world.W + tx] > 1 && saplingMayTake(world, tx, ty)) {
    return makeSource(world, 'tree', tx, ty, 0, 0.02);
  }
  return null;
}

/** Renewal and growth: every unit created here is recorded in the ledger as an explicit world process. */
export function updateSources(world: World): void {
  const refill = world.settings.experiment?.runtime.resourceRegeneration ?? 1;
  const rainBoost = 1 + 0.8 * world.weather.rain;
  const list = world.sources;
  for (let i = 0; i < list.length; i++) {
    const s = list[i];
    if (s.type === 'tree') {
      let rng = world.rng; // rules 256 (keyed_draws.ts): this tree's own generator once it is asked
      if (s.growth < 1) {
        s.growth = Math.min(1, s.growth + productiveRate(world, s.x, s.y) / SAPLING_TICKS);
        const target = Math.floor(s.max * s.growth + 1e-6);
        if (s.amount < target) {
          s.amount++;
          ledgerCreate(world, 'wood', 1, 'tree growth');
        }
      } else if ((world.tick + i) % 240 === 0 && s.amount >= 2 && (world.stats.trees ?? 0) < (world.stats.treeCap ?? 0) && (rng = treeRng(world, s.id)).next() < treeSeedChance(world)) {
        // seed a sapling nearby (forest slowly recovers)
        const dx = rng.int(7) - 3;
        const dy = rng.int(7) - 3;
        const tx = s.x + dx;
        const ty = s.y + dy;
        if (dx || dy) seedSapling(world, tx, ty);
      }
      continue;
    }
    const waterFraction=s.type==='fish_spot'?nearbyWaterFraction(world,s.x,s.y):undefined;
    if(waterFraction===0){
      if(s.amount>0){ledgerSpoil(world,'fish',s.amount,'fish lost in a dry source');s.amount=0;}
      continue;
    }
    const waterRate=waterFraction===undefined?1:Math.min(1,waterFraction/0.25);
    if (refill > 0 && s.regrowEvery > 0 && s.amount < s.max) {
      s.regrowTimer += refill * rainBoost * regrowRate(world) * productiveRate(world, s.x, s.y) * waterRate * wildPlenty(world, s.type); // rules 226 (plenty.ts): wild food comes back faster
      if (s.regrowTimer >= s.regrowEvery) {
        s.regrowTimer = 0;
        s.amount++;
        ledgerCreate(world, s.item, 1, 'regrowth: ' + s.type.replace('_', ' '));
      }
    }
  }
}
