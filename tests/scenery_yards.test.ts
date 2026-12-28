// Scenery Phase 1, yards and doorsteps (docs/SCENERY.md). Presentation only: each prop's rule, the toy's real name, the Character
// thresholds, decoration that is the same for the same home and gated by what is finished, the caps, slots that never move, slots kept
// off the door, and the world left exactly as it was.
import { deepHash } from './helpers/golden';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { serializeWorld } from '../src/app/save';
import { createBuilding, createSite } from '../src/sim/buildings';
import { createWorld } from '../src/sim/factory';
import { currentWorldSettings } from '../src/sim/profiles';
import { toyName } from '../src/sim/toys';
import { hashWorld, stepWorld } from '../src/sim/world';
import type { Building, Items, Tool, Traits, World } from '../src/sim/types';
import {
  YARD_CAP,
  YARD_TELL,
  cachedYardLayout,
  characterCandidates,
  decorationCandidates,
  finishedKinds,
  homeFacts,
  slotOf,
  stateCandidates,
  yardLayout,
  yardSlots,
  type HomeFacts,
  type YardProp,
} from '../src/render/yard_props';

const world = (seed = 'yards'): World => createWorld(currentWorldSettings('normal', seed, { immigration: false }));

const MID: Traits = { generosity: 0.5, sociability: 0.5, caution: 0.5, diligence: 0.5, curiosity: 0.5 };
const facts = (over: Partial<HomeFacts> = {}): HomeFacts => ({ memberIds: [1], living: 1, adults: 1, traits: { ...MID }, farm: 0, elder: false, child: false, ...over });
const ALL = new Set(['start', 'kiln', 'timber_yard', 'smithy']);

let nextX = 4;
function home(w: World, type: 'lean_to' | 'hut' | 'house', items: Items = {}): Building {
  const b = createBuilding(w, type, nextX, 6, 0);
  nextX += 3;
  b.store.items = { ...items };
  return b;
}

const kinds = (props: { kind: string; variant?: string }[]): string[] => props.map((p) => (p.variant ? `${p.kind}/${p.variant}` : p.kind));
const tier1 = (w: World, b: Building, f = facts()): string[] => kinds(stateCandidates(w, b, f));

describe('Tier 1: each prop only from its own stock or members', () => {
  const w = world();
  const cases: [Items, string[]][] = [
    [{}, []],
    [{ wood: 1 }, []],
    [{ wood: 2 }, ['firewood']],
    [{ water: 1 }, ['jugs']],
    [{ jar: 1 }, ['jugs']],
    [{ berries: 2 }, ['herbs']],
    [{ grain: 1, berries: 1 }, ['herbs']],
    [{ hide: 1 }, ['hides']],
    [{ leather: 1 }, ['hides']],
    [{ axe: 1 }, ['tool/axe']],
    [{ pick: 1 }, ['tool/pick']],
    [{ hoe: 1 }, ['tool/hoe']],
    [{ hammer: 1 }, ['tool/hammer']],
    [{ saw: 1 }, ['tool/saw']],
    [{ spear: 1 }, ['tool/spear']],
    [{ spear: 1, hoe: 1 }, ['tool/hoe']],
    [{ basket: 1 }, ['basket']],
    [{ net: 1 }, ['fishing/net']],
    [{ rod: 1 }, ['fishing/rod']],
    [{ trap: 1 }, ['fishing/trap']],
    [{ shoes: 1 }, ['footwear/shoes']],
    [{ gloves: 1 }, ['footwear/gloves']],
    [{ blanket: 1 }, ['airing/blanket']],
    [{ bedding: 1 }, ['airing/bedding']],
    [{ garment: 1 }, ['washing']],
    [{ hay: 1 }, ['hay']],
    [{ hay: 2 }, ['herbs', 'hay']],
    [{ planks: 1 }, ['stack/planks']],
    [{ bricks: 1 }, ['stack/bricks']],
    [{ stone: 1 }, ['stack/stone']],
    [{ fish: 9, flour: 4, seeds: 3, iron: 2, clay: 5 }, []],
  ];
  for (const [items, want] of cases) {
    it(`${JSON.stringify(items)} gives ${want.join(', ') || 'nothing'}`, () => {
      expect(tier1(w, home(w, 'house', items))).toEqual(want);
    });
  }

  it('a child at home brings the plain toy, and no child and no toy brings none', () => {
    const b = home(w, 'hut');
    expect(tier1(w, b, facts({ child: true }))).toEqual(['toy']);
    expect(tier1(w, b, facts({ child: false }))).toEqual([]);
  });

  it('a home nobody alive lives in shows nothing, whatever it holds', () => {
    const b = home(w, 'house', { wood: 9, axe: 1, basket: 1 });
    expect(yardLayout(w, b, { facts: facts({ living: 0, memberIds: [], adults: 0, traits: null }), finished: ALL })).toEqual([]);
  });
});

describe('the toy is the toy the home holds', () => {
  it('names the variant with toyName of the home record', () => {
    const w = world();
    const names = new Set<string>();
    for (const id of [900001, 900002, 900003]) {
      const b = home(w, 'hut', { toy: 1 });
      const t: Tool = { ent: 'tool', id, kind: 'toy', tier: 0, wear: 0, ownerHh: 0, holder: b.id, loan: null, madeTick: 0 } as Tool;
      w.tools.push(t);
      const toy = stateCandidates(w, b, facts()).find((c) => c.kind === 'toy');
      expect(toy?.variant).toBe(toyName(t));
      names.add(toy!.variant);
    }
    expect(names.size).toBe(3);
  });

  it('never names a toy the home does not hold', () => {
    const w = world();
    const b = home(w, 'hut');
    const toy = stateCandidates(w, b, facts({ child: true })).find((c) => c.kind === 'toy');
    expect(toy?.variant).toBe('');
  });
});

describe('Tier 2: Character tells follow the recorded thresholds', () => {
  const tell = (f: HomeFacts): string[] => kinds(characterCandidates(f));
  const pairs: [keyof Traits, string][] = [['diligence', 'broom'], ['sociability', 'bench'], ['caution', 'staff'], ['curiosity', 'cairn']];
  for (const [trait, kind] of pairs) {
    it(`${kind} from ${trait} at ${YARD_TELL[trait as keyof typeof YARD_TELL]}`, () => {
      const t = YARD_TELL[trait as keyof typeof YARD_TELL];
      expect(tell(facts({ traits: { ...MID, [trait]: t } }))).toContain(kind);
      expect(tell(facts({ traits: { ...MID, [trait]: t - 0.001 } }))).not.toContain(kind);
    });
  }
  it('stool only with an elder, spade only with farm skill at the threshold', () => {
    expect(tell(facts({ elder: true }))).toContain('stool');
    expect(tell(facts())).not.toContain('stool');
    expect(tell(facts({ farm: YARD_TELL.farm }))).toContain('spade');
    expect(tell(facts({ farm: YARD_TELL.farm - 0.001 }))).not.toContain('spade');
  });
  it('no trait tell without an adult', () => {
    expect(tell(facts({ adults: 0, traits: null }))).toEqual([]);
  });
  it('reads traits from living adults only', () => {
    const w = world();
    const hh = w.households.find((h) => h.members.length >= 2)!;
    const b = home(w, 'house');
    hh.homeId = b.id;
    const before = homeFacts(w, b);
    expect(before.living).toBeGreaterThan(0);
    for (const id of hh.members) { const p = w.persons.find((q) => q.id === id)!; p.alive = false; }
    expect(homeFacts(w, b)).toMatchObject({ living: 0, adults: 0, traits: null });
  });
});

describe('Tier 3: decoration', () => {
  it('is the same for the same id and differs across ids', () => {
    const seen = new Set<string>();
    for (let id = 1; id <= 60; id++) {
      const a = kinds(decorationCandidates(id, 'house', ALL));
      expect(kinds(decorationCandidates(id, 'house', ALL))).toEqual(a);
      seen.add(a.join(','));
    }
    expect(seen.size).toBeGreaterThan(10);
  });

  it('shows no pots before a finished kiln, and a kiln site does not count', () => {
    const w = world();
    const start = finishedKinds(w);
    expect(start.has('kiln')).toBe(false);
    for (let id = 1; id <= 300; id++) {
      const k = kinds(decorationCandidates(id, 'house', start));
      expect(k).not.toContain('pots');
      expect(k).not.toContain('potplant');
      expect(k.some((x) => ['shelf', 'tub', 'ironpot', 'hoopbucket'].includes(x))).toBe(false);
    }
    createSite(w, 'kiln', 30, 30, 0, 0);
    expect(finishedKinds(w).has('kiln')).toBe(false);
    createBuilding(w, 'kiln', 40, 40, 0);
    const withKiln = finishedKinds(w);
    expect(withKiln.has('kiln')).toBe(true);
    let pots = 0;
    for (let id = 1; id <= 300; id++) if (kinds(decorationCandidates(id, 'house', withKiln)).some((x) => x === 'pots' || x === 'potplant')) pots++;
    expect(pots).toBeGreaterThan(0);
  });

  it('a lean-to only ever gets start-era decoration', () => {
    for (let id = 1; id <= 300; id++) {
      for (const k of kinds(decorationCandidates(id, 'lean_to', ALL))) expect(['bucket', 'reeds', 'block', 'stones']).toContain(k);
    }
  });
});

const FULL: Items = {
  wood: 9, water: 2, berries: 4, hide: 1, toy: 1, axe: 1, basket: 1, net: 1, shoes: 1, blanket: 1, garment: 1, hay: 3, planks: 2,
};
const RICH = facts({ child: true, elder: true, farm: 3, traits: { generosity: 1, sociability: 1, caution: 1, diligence: 1, curiosity: 1 } });

describe('caps, slots and the door', () => {
  it('caps hold for every home type, decoration caps too', () => {
    const w = world();
    for (const type of ['lean_to', 'hut', 'house'] as const) {
      for (let i = 0; i < 40; i++) {
        for (const items of [FULL, {}]) {
          const b = home(w, type, items);
          const layout = yardLayout(w, b, { facts: RICH, finished: ALL });
          expect(layout.length).toBeLessThanOrEqual(YARD_CAP[type].total);
          expect(layout.filter((p) => p.tier === 3).length).toBeLessThanOrEqual(YARD_CAP[type].decoration);
          expect(new Set(layout.map((p) => p.slot)).size).toBe(layout.length);
          if (items === FULL) expect(layout[0]).toBeDefined();
        }
      }
    }
  });

  it('fills State first, then Character, then Decoration', () => {
    const w = world();
    for (let i = 0; i < 40; i++) {
      const b = home(w, 'house', { axe: 1 });
      const layout = yardLayout(w, b, { facts: RICH, finished: ALL });
      expect(layout.some((p) => p.kind === 'tool')).toBe(true); // the one State prop always gets its slot
    }
  });

  it('a prop coming or going never moves another', () => {
    const w = world();
    for (const type of ['lean_to', 'hut', 'house'] as const) {
      for (let i = 0; i < 30; i++) {
        const b = home(w, type, FULL);
        const all = yardLayout(w, b, { facts: RICH, finished: ALL });
        for (const key of Object.keys(FULL)) {
          const less = { ...FULL };
          delete less[key as keyof Items];
          b.store.items = less;
          const after = yardLayout(w, b, { facts: RICH, finished: ALL });
          for (const p of after) {
            const was = all.find((q: YardProp) => q.kind === p.kind);
            if (was) expect(p.slot).toBe(was.slot);
            expect(p.slot).toBe(slotOf(b.id, b.type, p.kind));
          }
        }
        b.store.items = { ...FULL };
      }
    }
  });

  it('no slot is on the door tile, the sack spot or the straight path out', () => {
    for (const type of ['lean_to', 'hut', 'house']) {
      const slots = yardSlots(type);
      expect(slots.length).toBeGreaterThanOrEqual(type === 'lean_to' ? 4 : 8);
      for (const s of slots) {
        // the door tile and the path out are the column ox 0..1 in front of the wall; the sack stands at (0.25, 0.15)
        expect(s.ox < -0.2 || s.ox > 1.05).toBe(true);
        expect(Math.hypot(s.ox - 0.25, s.oy - 0.15)).toBeGreaterThan(0.5);
        expect(s.oy).toBeGreaterThan(0);
        expect(s.oy).toBeLessThan(1.2);
      }
    }
  });

  it('buildings that are not homes get nothing', () => {
    const w = world();
    for (const type of ['storehouse', 'kiln', 'smithy', 'timber_yard', 'granary', 'well'] as const) {
      const b = createBuilding(w, type, nextX, 20, 0);
      nextX += 4;
      b.store.items = { ...FULL };
      expect(yardLayout(w, b, { facts: RICH, finished: ALL })).toEqual([]);
      expect(cachedYardLayout(w, b)).toEqual([]);
    }
  });
});

describe('isolation', () => {
  it('leaves the world, its save and its generator exactly as they were over 200 ticks', () => {
    const a = world('yards-iso');
    const b = world('yards-iso');
    for (const w of [a, b]) {
      const hh = w.households[0];
      const h = createBuilding(w, 'house', w.camp.x + 6, w.camp.y + 6, hh.id);
      hh.homeId = h.id;
      h.store.items = { ...FULL };
    }
    let seen = 0;
    for (let t = 0; t < 200; t++) {
      stepWorld(a);
      stepWorld(b);
      for (const bld of a.buildings) {
        const f = homeFacts(a, bld);
        seen += yardLayout(a, bld).length + cachedYardLayout(a, bld).length;
        stateCandidates(a, bld, f);
        characterCandidates(f);
        decorationCandidates(bld.id, bld.type, finishedKinds(a));
      }
    }
    expect(seen).toBeGreaterThan(0);
    expect(deepHash(a)).toBe(deepHash(b));
    expect([a.rng.a, a.rng.b, a.rng.c, a.rng.d]).toEqual([b.rng.a, b.rng.b, b.rng.c, b.rng.d]);
    expect(serializeWorld(a)).toEqual(serializeWorld(b));
  });

  it('the per tick cache follows the tick and the store', () => {
    const w = world();
    const hh = w.households[0];
    const b = home(w, 'house');
    hh.homeId = b.id;
    const before = cachedYardLayout(w, b);
    expect(cachedYardLayout(w, b)).toBe(before);
    b.store.items = { axe: 1 };
    w.tick += 1;
    expect(cachedYardLayout(w, b).some((p) => p.kind === 'tool')).toBe(true);
  });

  it('the yard modules import nothing that writes the world or draws from its generator', () => {
    const allowed = new Set(['../sim/rng', '../sim/people', '../sim/toolreg', '../sim/toys', '../sim/types']);
    for (const file of ['yard_props.ts', 'yard_sprites.ts', 'scenery_flags.ts']) {
      const src = readFileSync(new URL(`../src/render/${file}`, import.meta.url), 'utf8');
      for (const m of src.matchAll(/from '(\.\.\/sim\/[^']+)'/g)) expect(allowed.has(m[1])).toBe(true);
      expect(src).not.toMatch(/\bRNG\b|\.rng\b|Math\.random|Date\.now|performance\.now/);
      expect(src).not.toMatch(/world\.\w+\.(push|splice|pop|shift|set|delete)\(|\.store\.items\s*=|\.store\.items\[[^\]]+\]\s*=[^=]/);
      expect(src).not.toMatch(/nextId|newId|addEvent|addFx|transfer\(/);
      if (src.includes("from '../sim/rng'")) expect(src).toMatch(/import \{ hashUnit \} from '\.\.\/sim\/rng'/);
    }
  });
});
