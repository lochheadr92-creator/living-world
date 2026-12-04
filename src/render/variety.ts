// Display-only variety. Nothing here is stored, hashed, or written back onto a person,
// a building, or a speech line. Seeds come from ids and the calendar, never from the world RNG.
import { DAY, DAYS_PER_YEAR } from '../sim/constants';
import { WINTER_LENGTH } from '../sim/hardship';
import { stageOf } from '../sim/people';
import { hashString, hashUnit } from '../sim/rng';
import type { Items, Person, Stage, Traits, World } from '../sim/types';
import { mix } from './sprites';

export type SeasonName = 'spring' | 'summer' | 'autumn' | 'winter';
export type HairOrnament = 'plain' | 'braid' | 'beard' | 'scarf';
export type IdleKind = 'brow' | 'stretch' | 'glance' | 'hop';
export type YardKind = 'firewood' | 'jugs' | 'herbs' | 'hides' | 'toy';
export type Voice = 'warm' | 'blunt' | 'reserved' | 'child' | 'elder';

const SEASONS: readonly SeasonName[] = ['spring', 'summer', 'autumn', 'winter'];

const GRASS: Record<SeasonName, string> = {
  spring: '#86c45a',
  summer: '#3f8f34',
  autumn: '#c4a15a',
  winter: '#c5d0c8',
};
const FOLIAGE: Record<SeasonName, string> = {
  spring: '#6aaa55',
  summer: '#3d7a38',
  autumn: '#c47a3a',
  winter: '#8a9288',
};
const FLOWER: Record<SeasonName, string> = {
  spring: '#e07aa0',
  summer: '#f2d25a',
  autumn: '#d07030',
  winter: '#e7eef2',
};

const MAKER = ['craft', 'carpentry', 'smith', 'bake', 'kiln'] as const;

export interface Silhouette {
  /** extra scale on top of the stored look height, kept close to 1 */
  height: number;
  /** extra width on top of the stored look build */
  build: number;
  hair: HairOrnament;
}

export interface Attire {
  apron: boolean;
  belt: boolean;
  shawl: boolean;
  cloak: boolean;
  hood: boolean;
}

export interface IdleDelta {
  kind: IdleKind;
  /** 0..1 through the short beat, then the figure is still again */
  k: number;
  head: number;
  lean: number;
  bob: number;
  spin: number;
  hand: number;
  handL: number;
  elb: number;
  foot: number;
}

export interface HomeTint {
  thatch: string;
  timber: string;
  post: string;
}

export interface TerrainShift {
  name: SeasonName;
  toward: SeasonName;
  /** 0 at the start of a season, rising only near the change */
  blend: number;
  grass: string;
  foliage: string;
  flower: string;
  /** how far to pull grass and forest toward the season colour */
  amount: number;
  frost: number;
  leaves: boolean;
  butterflies: boolean;
}

export function yearDay(tick: number): number {
  const day = tick / DAY;
  return ((day % DAYS_PER_YEAR) + DAYS_PER_YEAR) % DAYS_PER_YEAR;
}

/** Winter is the last WINTER_LENGTH days, the same stretch hardship.ts already treats as cold. */
export function seasonAt(tick: number): { name: SeasonName; toward: SeasonName; blend: number } {
  const day = yearDay(tick);
  const winterStart = DAYS_PER_YEAR - WINTER_LENGTH;
  let name: SeasonName;
  let start: number;
  let end: number;
  if (day >= winterStart) {
    name = 'winter';
    start = winterStart;
    end = DAYS_PER_YEAR;
  } else if (day >= 6) {
    name = 'autumn';
    start = 6;
    end = winterStart;
  } else if (day >= 3) {
    name = 'summer';
    start = 3;
    end = 6;
  } else {
    name = 'spring';
    start = 0;
    end = 3;
  }
  const span = Math.max(0.001, end - start);
  const u = (day - start) / span;
  const blend = u < 0.7 ? 0 : (u - 0.7) / 0.3;
  const toward = SEASONS[(SEASONS.indexOf(name) + 1) % SEASONS.length];
  return { name, toward, blend };
}

export function terrainShift(tick: number): TerrainShift {
  const s = seasonAt(tick);
  const grass = s.blend === 0 ? GRASS[s.name] : mix(GRASS[s.name], GRASS[s.toward], s.blend);
  const foliage = s.blend === 0 ? FOLIAGE[s.name] : mix(FOLIAGE[s.name], FOLIAGE[s.toward], s.blend);
  const amount = s.name === 'summer' ? 0.2 : s.name === 'spring' ? 0.3 : s.name === 'autumn' ? 0.46 : 0.4;
  const frost = s.name === 'winter' ? 0.26 : s.toward === 'winter' ? 0.18 * s.blend : 0;
  return {
    name: s.name,
    toward: s.toward,
    blend: s.blend,
    grass,
    foliage,
    flower: FLOWER[s.name],
    amount,
    frost,
    leaves: s.name === 'autumn' || (s.toward === 'autumn' && s.blend > 0.45),
    butterflies: s.name === 'summer' || (s.name === 'spring' && s.blend > 0.55),
  };
}

export function foliageWash(tick: number): { color: string; alpha: number } {
  const s = terrainShift(tick);
  if (s.name === 'winter') return { color: '#d5ddd8', alpha: 0.3 };
  if (s.name === 'autumn') return { color: s.foliage, alpha: 0.38 };
  if (s.name === 'spring') return { color: s.foliage, alpha: 0.22 };
  return { color: s.foliage, alpha: 0.12 };
}

export function swayGain(tick: number): number {
  const name = seasonAt(tick).name;
  if (name === 'summer') return 1.18;
  if (name === 'spring') return 1.08;
  if (name === 'winter') return 0.72;
  return 1;
}

export function extraRipple(simT: number, salt: number): { rx: number; ry: number; alpha: number } {
  const t = (((simT * 0.31 + salt) % 1) + 1) % 1;
  const rx = 3 + t * 8;
  return { rx, ry: rx * 0.42, alpha: (1 - t) * 0.35 };
}

export function birdLift(i: number): { ox: number; oy: number; vx: number; vy: number; vz: number; color: string } {
  const side = i % 2 === 0 ? -1 : 1;
  return {
    ox: side * (0.15 + (i % 3) * 0.08),
    oy: (i % 3) * 0.06,
    vx: side * (0.55 + (i % 3) * 0.15),
    vy: -0.2 * side,
    vz: 42 + (i % 4) * 11,
    color: i % 2 === 0 ? '#2c3a4a' : '#4a4038',
  };
}

export function coldBreath(temp: number, winter: number, sleeping: boolean): boolean {
  return !sleeping && (temp < 6 || winter > 0.2);
}

export function silhouetteOf(id: number, stage: Stage, sex: 'f' | 'm'): Silhouette {
  const height = 0.972 + hashUnit(id, 41, 1) * 0.056;
  const build = 0.94 + hashUnit(id, 41, 2) * 0.12;
  const roll = hashUnit(id, 41, 3);
  let hair: HairOrnament = 'plain';
  if (stage === 'child') hair = roll < 0.42 ? 'braid' : 'plain';
  else if (sex === 'm' && roll < 0.38) hair = 'beard';
  else if (roll < 0.62) hair = 'braid';
  else if (roll < 0.8 || stage === 'elder') hair = roll < 0.92 || stage === 'elder' ? 'scarf' : 'plain';
  return { height, build, hair };
}

export function attireOf(input: {
  id: number;
  stage: Stage;
  skills?: Partial<Record<string, number>>;
  trade: boolean;
  temp: number;
  winter: number;
}): Attire {
  const skills = input.skills ?? {};
  const best = Math.max(0, ...MAKER.map((k) => skills[k] ?? 0));
  const maker = input.stage !== 'child' && (input.trade || best >= 1.45);
  const cold = input.temp < 8 || input.winter > 0.2;
  return {
    apron: maker,
    belt: maker,
    shawl: maker || (input.stage === 'elder' && hashUnit(input.id, 41, 4) < 0.55) || (skills.craft ?? 0) >= 1.35,
    cloak: cold,
    hood: cold && (input.temp < 3 || input.stage === 'elder' || input.winter > 0.55),
  };
}

const STILL: IdleDelta = { kind: 'glance', k: 0, head: 0, lean: 0, bob: 0, spin: 0, hand: 0, handL: 0, elb: 0, foot: 0 };

/** A short beat every few seconds while a figure is standing with nothing in hand. */
export function idleDelta(id: number, stage: Stage, simT: number, energy: number, handsFree: boolean): IdleDelta | null {
  const period = 11;
  const phase = (((simT + hashUnit(id, 41, 7) * period) % period) + period) % period;
  if (phase > 1.55) return null;
  const k = Math.sin((phase / 1.55) * Math.PI);
  const tired = energy < 48;
  const pool: IdleKind[] = stage === 'child'
    ? ['hop', 'glance', 'brow', 'stretch']
    : tired
      ? ['brow', 'stretch', 'glance']
      : ['stretch', 'glance', 'brow'];
  const kind = pool[Math.floor(hashUnit(id, 41, 8) * pool.length) % pool.length];
  const sign = hashUnit(id, 41, 9) < 0.5 ? -1 : 1;
  const hand = handsFree ? 1 : 0;
  if (kind === 'brow') {
    return { kind, k, head: 0.6 * k, lean: 0.012 * k, bob: 0, spin: 0, hand: 7.5 * k * hand, handL: 0, elb: 0.05 * k * hand, foot: 0 };
  }
  if (kind === 'stretch') {
    return { kind, k, head: 1.3 * k, lean: -0.028 * k, bob: 0.4 * k, spin: 0, hand: 9 * k * hand, handL: 9 * k * hand, elb: 0.02 * k, foot: 0 };
  }
  if (kind === 'hop') {
    return { kind, k, head: 0.4 * k, lean: 0, bob: 2.4 * k, spin: 0, hand: 2 * k * hand, handL: 2 * k * hand, elb: 0, foot: 1.6 * k };
  }
  return { kind, k, head: 0.15 * k, lean: 0, bob: 0, spin: 0.28 * k * sign, hand: 1.5 * k * hand, handL: 0, elb: 0, foot: 0 };
}

export function homeTint(id: number): HomeTint {
  const thatch = ['#c4a15a', '#b8893e', '#d2b06a', '#a87448', '#8f6a3c', '#c89858'];
  const timber = ['#e6d2ae', '#d8c49a', '#f0e2c4', '#cbb892', '#e8d7b4'];
  const post = ['#5a3e29', '#4a3422', '#6b4a30', '#3e2a1c', '#6a4e34'];
  return {
    thatch: thatch[Math.abs(id) % thatch.length],
    timber: timber[Math.floor(hashUnit(id, 11, 2) * timber.length) % timber.length],
    post: post[Math.floor(hashUnit(id, 11, 3) * post.length) % post.length],
  };
}

function count(items: Items, key: string): number {
  return items[key as keyof Items] ?? 0;
}

/** At most three props, and only from stock or a child who actually lives here. */
export function yardProps(type: string, items: Items, stages: readonly string[]): YardKind[] {
  if (type !== 'hut' && type !== 'house' && type !== 'lean_to') return [];
  const list: YardKind[] = [];
  if (count(items, 'wood') >= 2) list.push('firewood');
  if (count(items, 'water') >= 1 || count(items, 'jar') >= 1) list.push('jugs');
  if (count(items, 'berries') + count(items, 'grain') + count(items, 'hay') >= 2) list.push('herbs');
  if (count(items, 'hide') + count(items, 'leather') >= 1) list.push('hides');
  if (stages.includes('child') || count(items, 'toy') >= 1) list.push('toy');
  return list.slice(0, 3);
}

/** Offsets in tiles, beside the door rather than on it. */
export function yardOffset(index: number): { ox: number; oy: number } {
  const spots = [
    { ox: 0.95, oy: -0.4 },
    { ox: -0.4, oy: 0.95 },
    { ox: 1.15, oy: 0.65 },
  ];
  return spots[index] ?? spots[0];
}

export function voiceOf(id: number, stage: Stage, traits?: Traits): Voice {
  if (stage === 'child') return 'child';
  if (stage === 'elder') return 'elder';
  const soc = traits?.sociability ?? 0.5;
  const caution = traits?.caution ?? 0.5;
  if (soc >= 0.62 && caution < 0.55) return 'warm';
  if (caution >= 0.68 || soc <= 0.38) return 'reserved';
  if (soc < 0.5 && hashUnit(id, 88, 1) < 0.7) return 'blunt';
  return hashUnit(id, 88, 2) < 0.5 ? 'warm' : 'blunt';
}

const LEADS: Record<Voice, readonly string[]> = {
  warm: ['', 'Well, ', 'Ah, '],
  blunt: ['', '', ''],
  reserved: ['', '', ''],
  child: ['', 'Hey, ', ''],
  elder: ['', 'Now, ', 'Mind, '],
};

function tidy(text: string): string {
  return text.replace(/\s{2,}/g, ' ').replace(/\s+([,.!?])/g, '$1').trim();
}

/**
 * A display line. The simulation string is not modified; the same speaker, stage,
 * traits and closeness always produce the same wording.
 */
export function phraseSpeech(text: string, id: number, stage: Stage, traits: Traits | undefined, closeness: number): string {
  if (!text) return text;
  const voice = voiceOf(id, stage, traits);
  const salt = hashString(`${id}|${voice}|${text}|${closeness >= 18 ? 1 : 0}`) % 3;
  let body = text;
  if (voice === 'child') body = body.replace(/\bhello\b/i, 'hi').replace(/\bthank you\b/i, 'thanks');
  else if (voice === 'elder') body = body.replace(/\bhello\b/i, 'good day').replace(/\byes\b/i, 'aye');
  else if (voice === 'warm') body = body.replace(/\bhello\b/i, closeness >= 18 ? 'hello there' : 'hello');
  else if (voice === 'blunt') body = body.replace(/\bplease\b/gi, '').replace(/\bI think\b/gi, '');
  else body = body.replace(/!/g, '.');
  body = tidy(body);
  if (!body) body = text;
  const lead = closeness >= 28 && voice === 'blunt' ? '' : LEADS[voice][salt];
  if (!lead) return body;
  if (/^[A-Z]{4,}/.test(body)) return body;
  return tidy(lead + body);
}

export function voicedLine(world: World, p: Person): string {
  const text = p.speech?.text ?? '';
  if (!text) return text;
  const conv = p.convId ? world.conversations.find((c) => c.id === p.convId) : undefined;
  const other = conv ? (conv.a === p.id ? conv.b : conv.a) : undefined;
  const closeness = other != null ? p.relations?.[other]?.affinity ?? 0 : 0;
  return phraseSpeech(text, p.id, stageOf(world, p), p.traits, closeness);
}

export { STILL };
