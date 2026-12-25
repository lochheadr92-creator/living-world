// A read only picture of a world for a viewer outside the page: Unreal, another window, a tool.
//
// Nothing here writes to the world, draws a random number or reads a clock, so taking a snapshot can never change a run
// (tests/world_snapshot.test.ts holds a snapshotted world and an untouched one to the same hash). The output is plain
// JSON data, and it is a view of what the world holds, never a second copy of it: the simulation stays the only owner.
//
// Three messages, so the fast one stays small:
//   map        the ground, once per world (terrain codes, one byte a tile, row major: index = y * W + x)
//   structures what changes slowly: buildings, building sites, plots, trees and other sources, graves, stumps
//   frame      what moves: the time, the weather, people, animals and carts. It carries px, py and pheading, where each
//              thing stood one tick earlier, so a viewer can slide between ticks the way the page does.
// Positions are in tiles, the centre of a tile is x + 0.5. Headings are the world's own, in radians.
import { TPS } from '../sim/constants';
import { clockText, dayFraction, dayNumber, phaseName } from '../sim/environment';
import { indoorHome } from '../sim/habitation';
import { seasonAt } from '../render/variety';
import { T } from '../sim/types';
import type { Look, World } from '../sim/types';

export const SNAPSHOT_SCHEMA = 1;

export interface SnapshotMap {
  schema: number;
  kind: 'map';
  W: number;
  H: number;
  codes: Record<string, number>;
  encoding: 'base64-u8-rowmajor';
  terrain: string;
}

export interface SnapshotPerson {
  id: number;
  name: string;
  sex: 'f' | 'm';
  alive: boolean;
  x: number;
  y: number;
  px: number;
  py: number;
  heading: number;
  pheading: number;
  pose: string;
  activity: string | null;
  phase: string | null;
  label: string | null;
  /** id of the solid home this person is inside (not drawn on the map by the page), 0 when outdoors */
  indoors: number;
  cartId: number;
  mood: number | null;
  speech: { text: string; kind: string } | null;
  look: Look;
}

export interface SnapshotAnimal {
  id: number;
  type: string;
  state: string;
  x: number;
  y: number;
  px: number;
  py: number;
  heading: number;
  pheading: number;
}

export interface SnapshotCart {
  id: number;
  x: number;
  y: number;
  px: number;
  py: number;
  heading: number;
  pheading: number;
  puller: number;
  variant: number;
}

export interface SnapshotFrame {
  schema: number;
  kind: 'frame';
  seed: string;
  rulesVersion: number | null;
  W: number;
  H: number;
  time: {
    tick: number;
    tps: number;
    day: number;
    /** 0 midnight, 0.5 noon */
    fraction: number;
    clock: string;
    phase: string;
    /** 0 night .. 1 full daylight */
    light: number;
    season: string;
    seasonToward: string;
    seasonBlend: number;
  };
  weather: { kind: string; rain: number; cloud: number; storm: number; temp: number; wind: number };
  people: SnapshotPerson[];
  animals: SnapshotAnimal[];
  carts: SnapshotCart[];
}

export interface SnapshotStructures {
  schema: number;
  kind: 'structures';
  buildings: { id: number; type: string; x: number; y: number; w: number; h: number; doorX: number; doorY: number; variant: number; condition: number; fire: boolean; inside: number }[];
  sites: { id: number; type: string; x: number; y: number; w: number; h: number; variant: number; progress: number }[];
  plots: { id: number; x: number; y: number; state: string; progress: number; variant: number }[];
  sources: { id: number; type: string; x: number; y: number; variant: number; growth: number; fill: number }[];
  graves: { id: number; x: number; y: number; name: string }[];
  stumps: { x: number; y: number }[];
}

// `|| 0`: a small negative rounds to minus nought, which JSON writes as plain nought
const r3 = (n: number): number => (Number.isFinite(n) ? Math.round(n * 1000) / 1000 || 0 : 0);
const r2 = (n: number): number => (Number.isFinite(n) ? Math.round(n * 100) / 100 || 0 : 0);

function base64(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 0x8000) out += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(out);
}

export function snapshotMap(world: World): SnapshotMap {
  return { schema: SNAPSHOT_SCHEMA, kind: 'map', W: world.W, H: world.H, codes: { ...T }, encoding: 'base64-u8-rowmajor', terrain: base64(world.terrain) };
}

export function snapshotFrame(world: World): SnapshotFrame {
  const tick = world.tick;
  const frac = dayFraction(tick);
  const season = seasonAt(tick);
  const w = world.weather;
  return {
    schema: SNAPSHOT_SCHEMA,
    kind: 'frame',
    seed: world.seed,
    rulesVersion: world.settings.rulesVersion ?? null,
    W: world.W,
    H: world.H,
    time: {
      tick, tps: TPS, day: dayNumber(tick), fraction: r3(frac), clock: clockText(tick), phase: phaseName(frac), light: r3(world.light),
      season: season.name, seasonToward: season.toward, seasonBlend: r3(season.blend),
    },
    weather: { kind: w.kind, rain: r3(w.rain), cloud: r3(w.cloud), storm: r3(w.storm), temp: r2(w.temp), wind: r3(w.wind) },
    people: world.persons.map((p) => {
      const look = p.look;
      const say = p.speech && p.speech.until > tick ? p.speech : null;
      return {
        id: p.id, name: p.name, sex: p.sex, alive: p.alive,
        x: r3(p.x), y: r3(p.y), px: r3(p.px), py: r3(p.py), heading: r3(p.heading), pheading: r3(p.pheading),
        pose: p.pose,
        activity: p.activity ? p.activity.kind : null,
        phase: p.activity ? p.activity.phase : null,
        label: p.activity ? p.activity.label.slice(0, 80) : null,
        indoors: indoorHome(world, p)?.id ?? 0,
        cartId: p.cartId,
        mood: p.mood ? r2(p.mood.level) : null,
        speech: say ? { text: say.text.slice(0, 160), kind: say.kind } : null,
        look: { skin: look.skin, hair: look.hair, hairStyle: look.hairStyle, shirt: look.shirt, pants: look.pants, hat: look.hat, build: r3(look.build), height: r3(look.height) },
      };
    }),
    animals: world.animals.map((a) => ({
      id: a.id, type: a.type, state: a.state, x: r3(a.x), y: r3(a.y), px: r3(a.px), py: r3(a.py), heading: r3(a.heading), pheading: r3(a.pheading),
    })),
    carts: world.carts.map((c) => ({
      id: c.id, x: r3(c.x), y: r3(c.y), px: r3(c.px), py: r3(c.py), heading: r3(c.heading), pheading: r3(c.pheading), puller: c.puller, variant: c.variant,
    })),
  };
}

export function snapshotStructures(world: World): SnapshotStructures {
  return {
    schema: SNAPSHOT_SCHEMA,
    kind: 'structures',
    buildings: world.buildings.map((b) => ({
      id: b.id, type: b.type, x: b.x, y: b.y, w: b.w, h: b.h, doorX: b.doorX, doorY: b.doorY, variant: b.variant, condition: r2(b.condition),
      fire: b.fuel > 0 || (b.hearth?.fuel ?? 0) > 0, inside: b.inside.length,
    })),
    sites: world.sites.map((s) => ({
      id: s.id, type: s.type, x: s.x, y: s.y, w: s.w, h: s.h, variant: s.variant, progress: s.workTotal > 0 ? r3(Math.min(1, s.work / s.workTotal)) : 0,
    })),
    plots: world.plots.map((p) => ({ id: p.id, x: p.x, y: p.y, state: p.state, progress: r3(p.progress), variant: p.variant })),
    sources: world.sources.map((s) => ({ id: s.id, type: s.type, x: s.x, y: s.y, variant: s.variant, growth: r2(s.growth), fill: s.max > 0 ? r2(s.amount / s.max) : 0 })),
    graves: world.graves.map((g) => ({ id: g.id, x: g.x, y: g.y, name: g.name })),
    stumps: world.stumps.map((s) => ({ x: s.x, y: s.y })),
  };
}
