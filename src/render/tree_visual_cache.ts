// Renderer-owned memo for deterministic tree appearance. It never writes simulation state.
import {
  treeSeasonAppearanceFromTraits,
  treeSeasonTraits,
  type TreeSeasonAppearance,
  type TreeSeasonTraits,
} from './tree_season';

interface Entry {
  traits: TreeSeasonTraits;
  tick: number;
  appearance: TreeSeasonAppearance;
}

export const MAX_TREE_SEASON_CACHE_ENTRIES = 65_536;

export class TreeSeasonVisualCache {
  private readonly entries = new Map<number, Entry>();
  private seedHash: number | null = null;

  constructor(private readonly capacity = MAX_TREE_SEASON_CACHE_ENTRIES) {
    if (!Number.isInteger(capacity) || capacity < 1) {
      throw new RangeError('Tree season cache capacity must be a positive integer');
    }
  }

  get size(): number {
    return this.entries.size;
  }

  clear(): void {
    this.entries.clear();
    this.seedHash = null;
  }

  get(treeId: number, tick: number, worldSeedHash: number): TreeSeasonAppearance {
    if (this.seedHash !== worldSeedHash) {
      this.entries.clear();
      this.seedHash = worldSeedHash;
    }

    let entry = this.entries.get(treeId);
    if (!entry) {
      // FIFO eviction keeps renderer memory bounded as trees are felled and regrow.
      if (this.entries.size >= this.capacity) {
        const oldest = this.entries.keys().next().value;
        if (oldest !== undefined) this.entries.delete(oldest);
      }
      const traits = treeSeasonTraits(treeId, worldSeedHash);
      entry = { traits, tick, appearance: treeSeasonAppearanceFromTraits(tick, traits) };
      this.entries.set(treeId, entry);
      return entry.appearance;
    }

    if (entry.tick !== tick) {
      entry.appearance = treeSeasonAppearanceFromTraits(tick, entry.traits);
      entry.tick = tick;
    }
    return entry.appearance;
  }
}
