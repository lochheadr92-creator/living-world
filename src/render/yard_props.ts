// Scenery Phase 1, yards and doorsteps (docs/SCENERY.md). Which props stand at a home's door, and where. Display only: nothing here is
// stored on the world, hashed or saved, and nothing reads the simulation's random stream. Every choice is a function of the home's own
// store, its living members, what the settlement has finished building, and hashUnit of the building id.
//
// Three tiers, filled in this order up to the home's cap:
//  1 State: only from an item the home's store holds, or a member who lives there.
//  2 Character: an invented object for one real attribute of the household (a trait, an elder, a skill); thresholds below.
//  3 Decoration: no simulation meaning, chosen by hash, gated by the first finished kiln, timber yard or smithy.
// Each kind has one fixed slot per home (hashUnit of the building id and the kind). When two kinds want the same slot the earlier one
// in the fill order keeps it and the later one is not drawn, so a prop coming or going never moves another prop; it can only uncover or
// cover one. yardProps and yardOffset in variety.ts are the older layout and stay as they were.
import { hashUnit } from '../sim/rng';
import { stageOf } from '../sim/people';
import { toolsHeldBy } from '../sim/toolreg';
import { toyName } from '../sim/toys';
import type { Building, Items, Person, Traits, World } from '../sim/types';
import { SCENERY_FLAGS } from './scenery_flags';
import type { YardKind } from './variety';

export type YardTier = 1 | 2 | 3;
export type YardPropKind =
  | YardKind
  | 'tool' | 'basket' | 'fishing' | 'footwear' | 'airing' | 'washing' | 'hay' | 'stack'
  | 'broom' | 'bench' | 'staff' | 'stool' | 'spade' | 'cairn'
  | 'bucket' | 'reeds' | 'block' | 'stones' | 'pots' | 'potplant' | 'shelf' | 'tub' | 'ironpot' | 'hoopbucket';

export interface YardProp {
  kind: YardPropKind;
  tier: YardTier;
  /** which look: the tool, the toy's name, the material; '' when the kind has one look */
  variant: string;
  /** index into yardSlots(type) */
  slot: number;
}

/** where a slot stands, in tiles from the door tile's corner (doorX, doorY); 'wall' slots stand at the foot of the front wall */
export interface YardSlot {
  ox: number;
  oy: number;
  place: 'wall' | 'ground';
}

type Place = 'wall' | 'ground' | 'any';

/** Every kind once, in the fill order inside its tier. The index is the kind's salt for its slot. */
const KINDS: readonly { kind: YardPropKind; tier: YardTier; place: Place }[] = [
  { kind: 'firewood', tier: 1, place: 'any' },
  { kind: 'jugs', tier: 1, place: 'any' },
  { kind: 'herbs', tier: 1, place: 'wall' },
  { kind: 'hides', tier: 1, place: 'wall' },
  { kind: 'toy', tier: 1, place: 'ground' },
  { kind: 'tool', tier: 1, place: 'wall' },
  { kind: 'basket', tier: 1, place: 'any' },
  { kind: 'fishing', tier: 1, place: 'wall' },
  { kind: 'footwear', tier: 1, place: 'ground' },
  { kind: 'airing', tier: 1, place: 'ground' },
  { kind: 'washing', tier: 1, place: 'ground' },
  { kind: 'hay', tier: 1, place: 'any' },
  { kind: 'stack', tier: 1, place: 'any' },
  { kind: 'broom', tier: 2, place: 'wall' },
  { kind: 'bench', tier: 2, place: 'wall' },
  { kind: 'staff', tier: 2, place: 'wall' },
  { kind: 'stool', tier: 2, place: 'any' },
  { kind: 'spade', tier: 2, place: 'ground' },
  { kind: 'cairn', tier: 2, place: 'ground' },
  { kind: 'bucket', tier: 3, place: 'any' },
  { kind: 'reeds', tier: 3, place: 'wall' },
  { kind: 'block', tier: 3, place: 'ground' },
  { kind: 'stones', tier: 3, place: 'ground' },
  { kind: 'pots', tier: 3, place: 'any' },
  { kind: 'potplant', tier: 3, place: 'wall' },
  { kind: 'shelf', tier: 3, place: 'wall' },
  { kind: 'tub', tier: 3, place: 'any' },
  { kind: 'ironpot', tier: 3, place: 'any' },
  { kind: 'hoopbucket', tier: 3, place: 'any' },
];
const KIND_INDEX = new Map(KINDS.map((k, i) => [k.kind, i]));

/**
 * Slots, back to front so they paint in order. The door opens at x 0.33 to 0.77 of the front wall (bld_home.ts) and the door tile is
 * ox 0..1, oy 0..1; no slot sits on it, on the sack spot (0.25, 0.15) or on the straight path out (ox 0..1, any oy above 0).
 */
const SLOTS_2X2: readonly YardSlot[] = [
  { ox: -0.27, oy: 0.12, place: 'wall' },
  { ox: 1.12, oy: 0.1, place: 'wall' },
  { ox: 1.48, oy: 0.1, place: 'wall' },
  { ox: 1.84, oy: 0.1, place: 'wall' },
  { ox: -0.28, oy: 0.48, place: 'ground' },
  { ox: 1.75, oy: 0.5, place: 'ground' },
  { ox: 1.3, oy: 0.62, place: 'ground' },
  { ox: -0.24, oy: 0.86, place: 'ground' },
];
const SLOTS_LEAN_TO: readonly YardSlot[] = [
  { ox: -0.27, oy: 0.1, place: 'wall' },
  { ox: 1.12, oy: 0.1, place: 'wall' },
  { ox: -0.3, oy: 0.5, place: 'ground' },
  { ox: 1.25, oy: 0.55, place: 'ground' },
];

export const YARD_CAP: Record<'lean_to' | 'hut' | 'house', { total: number; decoration: number }> = {
  lean_to: { total: 2, decoration: 1 },
  hut: { total: 4, decoration: 1 },
  house: { total: 5, decoration: 2 },
};

/**
 * Character thresholds (Tier 2), chosen from the measured spread on two seeds at days 10 and 30 so each tell shows on roughly 15 to 35
 * percent of homes (docs/SCENERY.md, Phase 1). Traits are the mean over the household's living adults and elders; farm is the best farm
 * skill among the living members.
 */
export const YARD_TELL = {
  diligence: 0.6,
  sociability: 0.6,
  caution: 0.62,
  curiosity: 0.62,
  farm: 1.5,
};

/** Decoration and what must be finished somewhere in the settlement before it can appear. */
const DECOR: readonly { kind: YardPropKind; needs: 'start' | 'kiln' | 'timber_yard' | 'smithy' }[] = [
  { kind: 'bucket', needs: 'start' },
  { kind: 'reeds', needs: 'start' },
  { kind: 'block', needs: 'start' },
  { kind: 'stones', needs: 'start' },
  { kind: 'pots', needs: 'kiln' },
  { kind: 'potplant', needs: 'kiln' },
  { kind: 'shelf', needs: 'timber_yard' },
  { kind: 'tub', needs: 'timber_yard' },
  { kind: 'ironpot', needs: 'smithy' },
  { kind: 'hoopbucket', needs: 'smithy' },
];
/** a decoration shows only where its hashed draw falls under this, so not every home is dressed */
export const DECOR_SHARE = 0.7;

const TOOL_ORDER = ['axe', 'pick', 'hoe', 'hammer', 'saw', 'spear'] as const;
const FISHING_ORDER = ['net', 'rod', 'trap'] as const;
const FOOTWEAR_ORDER = ['shoes', 'gloves'] as const;
const AIRING_ORDER = ['blanket', 'bedding'] as const;
const STACK_ORDER = ['planks', 'bricks', 'stone'] as const;

export const isYardHome = (type: string): type is 'lean_to' | 'hut' | 'house' => type === 'lean_to' || type === 'hut' || type === 'house';

export function yardSlots(type: string): readonly YardSlot[] {
  if (!isYardHome(type)) return [];
  return type === 'lean_to' ? SLOTS_LEAN_TO : SLOTS_2X2;
}

/** The one slot this kind takes at this home. It depends on nothing but the building id, the home type and the kind. */
export function slotOf(id: number, type: string, kind: YardPropKind): number {
  const slots = yardSlots(type);
  const k = KIND_INDEX.get(kind) ?? 0;
  const place = KINDS[k].place;
  const pool: number[] = [];
  slots.forEach((s, i) => { if (place === 'any' || s.place === place) pool.push(i); });
  return pool[Math.floor(hashUnit(id, 500 + k, 13) * pool.length) % pool.length];
}

/** What the layout reads about a home's people. Living members only. */
export interface HomeFacts {
  memberIds: number[];
  living: number;
  adults: number;
  traits: Traits | null;
  farm: number;
  elder: boolean;
  child: boolean;
}

export function homeFacts(world: World, b: Building): HomeFacts {
  const hh = world.households.find((h) => h.homeId === b.id);
  const members: Person[] = [];
  if (hh) for (const id of hh.members) {
    const e = world.byId.get(id);
    if (e && e.ent === 'person' && e.alive) members.push(e);
  }
  const stages = members.map((p) => stageOf(world, p));
  const adults = members.filter((_, i) => stages[i] === 'adult' || stages[i] === 'elder');
  let traits: Traits | null = null;
  if (adults.length) {
    const t: Traits = { generosity: 0, sociability: 0, caution: 0, diligence: 0, curiosity: 0 };
    for (const p of adults) for (const k of Object.keys(t) as (keyof Traits)[]) t[k] += (p.traits?.[k] ?? 0) / adults.length;
    traits = t;
  }
  return {
    memberIds: members.map((p) => p.id),
    living: members.length,
    adults: adults.length,
    traits,
    farm: Math.max(0, ...members.map((p) => p.skills?.farm ?? 0)),
    elder: stages.includes('elder'),
    child: stages.includes('child'),
  };
}

const n = (items: Items, key: string): number => items[key as keyof Items] ?? 0;
const first = (items: Items, order: readonly string[]): string => order.find((k) => n(items, k) >= 1) ?? '';

interface Candidate {
  kind: YardPropKind;
  tier: YardTier;
  variant: string;
}

/** Tier 1: the five older kinds keep their triggers (variety.ts yardProps); the rest each need their own item in the store. */
export function stateCandidates(world: World, b: Building, f: HomeFacts): Candidate[] {
  const items = b.store.items;
  const out: Candidate[] = [];
  const add = (kind: YardPropKind, variant = ''): void => { out.push({ kind, tier: 1, variant }); };
  if (n(items, 'wood') >= 2) add('firewood');
  if (n(items, 'water') >= 1 || n(items, 'jar') >= 1) add('jugs');
  if (n(items, 'berries') + n(items, 'grain') + n(items, 'hay') >= 2) add('herbs');
  if (n(items, 'hide') + n(items, 'leather') >= 1) add('hides');
  // the home's own toy record names the toy; a child with no toy at home keeps the older plain ball, which names nothing
  const toy = n(items, 'toy') >= 1 ? toolsHeldBy(world, b.id, 'toy')[0] : undefined;
  if (toy) add('toy', toyName(toy));
  else if (f.child || n(items, 'toy') >= 1) add('toy');
  const tool = first(items, TOOL_ORDER);
  if (tool) add('tool', tool);
  if (n(items, 'basket') >= 1) add('basket');
  const fishing = first(items, FISHING_ORDER);
  if (fishing) add('fishing', fishing);
  const foot = first(items, FOOTWEAR_ORDER);
  if (foot) add('footwear', foot);
  const airing = first(items, AIRING_ORDER);
  if (airing) add('airing', airing);
  if (n(items, 'garment') >= 1) add('washing');
  if (n(items, 'hay') >= 1) add('hay');
  const stack = first(items, STACK_ORDER);
  if (stack) add('stack', stack);
  return out;
}

/** Tier 2: one tell per attribute over its threshold. */
export function characterCandidates(f: HomeFacts): Candidate[] {
  const out: Candidate[] = [];
  const add = (kind: YardPropKind): void => { out.push({ kind, tier: 2, variant: '' }); };
  const t = f.traits;
  if (t && t.diligence >= YARD_TELL.diligence) add('broom');
  if (t && t.sociability >= YARD_TELL.sociability) add('bench');
  if (t && t.caution >= YARD_TELL.caution) add('staff');
  if (f.elder) add('stool');
  if (f.living > 0 && f.farm >= YARD_TELL.farm) add('spade');
  if (t && t.curiosity >= YARD_TELL.curiosity) add('cairn');
  return out;
}

/** The kinds of building finished somewhere in the settlement that decoration listens to. Construction sites are not buildings. */
export function finishedKinds(world: World): Set<string> {
  const out = new Set<string>(['start']);
  for (const b of world.buildings) if (b.type === 'kiln' || b.type === 'timber_yard' || b.type === 'smithy') out.add(b.type);
  return out;
}

/** Tier 3: unlocked decoration in this home's own hashed order, only those whose draw falls under DECOR_SHARE. */
export function decorationCandidates(id: number, type: string, finished: Set<string>): Candidate[] {
  const pool = DECOR
    .map((d, i) => ({ d, r: hashUnit(id, 700 + i, 29) }))
    .filter(({ d, r }) => r < DECOR_SHARE && finished.has(d.needs) && (type !== 'lean_to' || d.needs === 'start'))
    .sort((a, b) => a.r - b.r);
  return pool.map(({ d }) => ({ kind: d.kind, tier: 3 as const, variant: '' }));
}

export interface LayoutOptions {
  character?: boolean;
  decoration?: boolean;
  /** finished building kinds, when the caller has them already */
  finished?: Set<string>;
  facts?: HomeFacts;
}

/** The props at this home's door, in paint order. Nothing for a building that is not a home, or a home nobody alive lives in. */
export function yardLayout(world: World, b: Building, opts: LayoutOptions = {}): YardProp[] {
  if (!isYardHome(b.type)) return [];
  const f = opts.facts ?? homeFacts(world, b);
  if (f.living === 0) return [];
  const cap = YARD_CAP[b.type];
  const cands = [...stateCandidates(world, b, f)];
  if (opts.character ?? SCENERY_FLAGS.characterTier) cands.push(...characterCandidates(f));
  if (opts.decoration ?? SCENERY_FLAGS.decorationTier) cands.push(...decorationCandidates(b.id, b.type, opts.finished ?? finishedKinds(world)));
  const used = new Set<number>();
  const out: YardProp[] = [];
  let decor = 0;
  for (const c of cands) {
    if (out.length >= cap.total) break;
    if (c.tier === 3 && decor >= cap.decoration) continue;
    const slot = slotOf(b.id, b.type, c.kind);
    if (used.has(slot)) continue;
    used.add(slot);
    if (c.tier === 3) decor++;
    out.push({ ...c, slot });
  }
  return out.sort((a, b2) => a.slot - b2.slot);
}

/**
 * The per tick cache: a home's layout depends only on world state, so it is worked out at most once per simulation tick. One map per
 * World object, so a new world or a loaded save starts empty; it is never stored on the world or in a save.
 */
interface TickCache {
  tick: number;
  flags: number;
  finished: Set<string>;
  homes: Map<number, YardProp[]>;
}
const caches = new WeakMap<World, TickCache>();

export function cachedYardLayout(world: World, b: Building): YardProp[] {
  const flags = (SCENERY_FLAGS.characterTier ? 1 : 0) | (SCENERY_FLAGS.decorationTier ? 2 : 0);
  let c = caches.get(world);
  if (!c || c.tick !== world.tick || c.flags !== flags) {
    c = { tick: world.tick, flags, finished: finishedKinds(world), homes: new Map() };
    caches.set(world, c);
  }
  let layout = c.homes.get(b.id);
  if (!layout) {
    layout = yardLayout(world, b, { finished: c.finished });
    c.homes.set(b.id, layout);
  }
  return layout;
}
