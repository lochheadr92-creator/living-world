import type { World } from '../sim/types';
import { indoorHome } from '../sim/habitation';
import { stageOf } from '../sim/people';
import { project } from '../render/iso';
import { visibleWork } from '../sim/trade';
import { DEFAULT_MIXER, TRIM_KEYS, cleanMixer, trimGains, type MixerLevels, type TrimKey } from './mixer';

export interface SoundscapeClock {
  light: number;
  rain: number;
  zoom: number;
  /** People actually visible in the current camera viewport; presentation-only. */
  visiblePeople: number;
  /** Farm animals actually in the viewport (sheep count with goats); presentation-only, absent means none. */
  farm?: FarmPresence;
  /** Awake people in view at visible work, by the sound the work makes; presentation-only. */
  work?: WorkPresence;
  /** Lit fires in view. */
  fires?: number;
  /** Awake people in view within three tiles of a lit fire. */
  fireside?: number;
  /** Awake children outdoors in view. */
  children?: number;
}

export interface FarmPresence { chicken: number; cow: number; goat: number }
export interface WorkPresence { chop: number; build: number; stone: number; smith: number; dig: number; hearth: number }

const WORK_SOUND: Partial<Record<string, keyof WorkPresence>> = {
  wood: 'chop', build: 'build', carpentry: 'build', craft: 'build', stone: 'stone', smith: 'smith', farm: 'dig', kiln: 'hearth', bake: 'hearth',
};

export interface SoundscapeCamera { x: number; y: number; zoom: number }
export interface SoundscapeViewport { w: number; h: number }

export interface LayerGains {
  nature: number;
  settlement: number;
}

export function zoomMix(zoom: number): number {
  const z = Math.max(0.35, Math.min(zoom, 4));
  const t = Math.max(0, Math.min(1, (z - 0.65) / (2.4 - 0.65)));
  return t * t * (3 - 2 * t);
}

/** Retained for nearby one-shot activity sounds when real source recordings are added. */
export function zoomAttenuation(zoom: number, distanceTiles: number): number {
  const z = Math.max(0.35, Math.min(zoom, 4));
  const dist = Math.max(0, distanceTiles);
  return Math.max(0, Math.min(1, (z / 2.2) * (1 - dist / 28)));
}

export function layerGains(clock: SoundscapeClock, muted: boolean): LayerGains {
  if (muted) return { nature: 0, settlement: 0 };
  const near = zoomMix(clock.zoom);
  const rain = Math.max(0, Math.min(1, clock.rain));
  const people = Math.max(0, Math.min(1, clock.visiblePeople / 6));
  // Nature is the default soundscape; the village only takes space when people are on screen.
  return {
    nature: 0.78 * (1 - people * 0.55) * (1 - rain * 0.24),
    // Proximity controls clarity; visible group size adds crowd density.
    settlement: near * (clock.visiblePeople >= 2 ? 0.15 + people * 0.55 : 0),
  };
}

export function sampleSound(
  world: World,
  camera: SoundscapeCamera,
  viewport: SoundscapeViewport,
): SoundscapeClock {
  const z = Math.max(0.35, Math.min(camera.zoom, 4));
  // Match the renderer's ground-point viewport test: whatever is off screen is silent.
  const inView = (x: number, y: number) => {
    const at = project(x, y);
    const sx = (at.sx - camera.x) * z + viewport.w / 2;
    const sy = (at.sy - camera.y) * z + viewport.h / 2;
    return sx >= -60 * z && sx <= viewport.w + 60 * z && sy >= -60 * z && sy <= viewport.h + 60 * z;
  };
  const lit: { x: number; y: number }[] = [];
  for (const b of world.buildings ?? []) {
    if (b.type === 'fire' && b.fuel > 0 && inView(b.x + 0.5, b.y + 0.5)) lit.push({ x: b.x + 0.5, y: b.y + 0.5 });
  }
  let visiblePeople = 0, children = 0, fireside = 0;
  const work: WorkPresence = { chop: 0, build: 0, stone: 0, smith: 0, dig: 0, hearth: 0 };
  for (const person of world.persons) {
    // Sleepers lying outdoors make no crowd sound; only people who are awake count as chatter.
    if (!person.alive || person.pose === 'sleep' || indoorHome(world, person)) continue;
    if (!inView(person.x, person.y)) continue;
    visiblePeople++;
    if (stageOf(world, person) === 'child') children++;
    const skill = visibleWork(world, person);
    const group = skill ? WORK_SOUND[skill] : undefined;
    if (group) work[group]++;
    if (lit.some((f) => (f.x - person.x) ** 2 + (f.y - person.y) ** 2 <= 9)) fireside++;
  }
  const farm: FarmPresence = { chicken: 0, cow: 0, goat: 0 };
  for (const a of world.animals ?? []) {
    const kind = a.type === 'chicken' ? 'chicken' : a.type === 'cow' ? 'cow' : a.type === 'goat' || a.type === 'sheep' ? 'goat' : null;
    if (kind && inView(a.x, a.y)) farm[kind]++;
  }
  return { light: world.light, rain: world.weather.rain, zoom: camera.zoom, visiblePeople, farm, work, fires: lit.length, fireside, children };
}

interface GainNodeLike {
  gain: { value: number; setTargetAtTime?(value: number, time: number, constant: number): void };
  connect(dest: unknown): void;
}

interface AudioBufferLike {
  duration: number;
}

interface AudioBufferSourceLike {
  buffer: AudioBufferLike | null;
  loop: boolean;
  connect(dest: unknown): void;
  start(when?: number, offset?: number): void;
}

interface AudioContextLike {
  state: string;
  currentTime: number;
  destination: unknown;
  resume(): Promise<void>;
  createGain(): GainNodeLike;
  createBufferSource(): AudioBufferSourceLike;
  decodeAudioData(data: ArrayBuffer): Promise<AudioBufferLike>;
}

export type SampleName =
  | 'forest' | 'meadow'
  | 'murmur' | 'hamlet' | 'market'
  | 'hens' | 'rooster' | 'cow' | 'pasture' | 'goat'
  | 'chop' | 'hammer' | 'stone' | 'smith' | 'dig'
  | 'crackle' | 'fireside'
  | 'playA' | 'playB' | 'playC';
type SampleLoader = (ctx: AudioContextLike, url: string) => Promise<AudioBufferLike | null>;

const SAMPLE_URLS: Record<SampleName, string> = {
  forest: `${import.meta.env.BASE_URL}audio/nature-forest.mp3`,
  meadow: `${import.meta.env.BASE_URL}audio/nature-meadow.mp3`,
  murmur: `${import.meta.env.BASE_URL}audio/village-murmur-distant.mp3`,
  hamlet: `${import.meta.env.BASE_URL}audio/village-hamlet.mp3`,
  market: `${import.meta.env.BASE_URL}audio/village-market.mp3`,
  hens: `${import.meta.env.BASE_URL}audio/farm-hens.mp3`,
  rooster: `${import.meta.env.BASE_URL}audio/farm-rooster.mp3`,
  cow: `${import.meta.env.BASE_URL}audio/farm-cow.mp3`,
  pasture: `${import.meta.env.BASE_URL}audio/farm-pasture.mp3`,
  goat: `${import.meta.env.BASE_URL}audio/farm-goat.mp3`,
  chop: `${import.meta.env.BASE_URL}audio/work-chop.mp3`,
  hammer: `${import.meta.env.BASE_URL}audio/work-hammer.mp3`,
  stone: `${import.meta.env.BASE_URL}audio/work-stone.mp3`,
  smith: `${import.meta.env.BASE_URL}audio/work-smith.mp3`,
  dig: `${import.meta.env.BASE_URL}audio/work-dig.mp3`,
  crackle: `${import.meta.env.BASE_URL}audio/fire-crackle.mp3`,
  fireside: `${import.meta.env.BASE_URL}audio/fire-circle.mp3`,
  playA: `${import.meta.env.BASE_URL}audio/children-courtyard.mp3`,
  playB: `${import.meta.env.BASE_URL}audio/children-park.mp3`,
  playC: `${import.meta.env.BASE_URL}audio/children-garden.mp3`,
};

const SAMPLE_OFFSETS: Record<SampleName, number> = {
  forest: 7.3,
  meadow: 19.1,
  murmur: 13.7,
  hamlet: 4.1,
  market: 9.3,
  hens: 11.0,
  rooster: 2.6,
  cow: 6.2,
  pasture: 17.4,
  goat: 0,
  chop: 3.1,
  hammer: 8.4,
  stone: 5.5,
  smith: 1.2,
  dig: 6.6,
  crackle: 2.2,
  fireside: 12.5,
  playA: 9.0,
  playB: 3.3,
  playC: 15.8,
};

const SETTLEMENT_SAMPLES: readonly SampleName[] = ['murmur', 'hamlet', 'market'];
const FARM_SAMPLES: readonly SampleName[] = ['hens', 'rooster', 'cow', 'pasture', 'goat'];
const ACTIVITY_SAMPLES: readonly SampleName[] = ['chop', 'hammer', 'stone', 'smith', 'dig', 'crackle', 'fireside', 'playA', 'playB', 'playC'];
/** Loaded with the audio graph; every other recording is fetched the first time it is about to be heard. */
const CORE_SAMPLES: readonly SampleName[] = ['forest', 'meadow'];
const WORK_SAMPLES: readonly SampleName[] = ['chop', 'hammer', 'stone', 'smith', 'dig'];
const CHILD_SAMPLES: readonly SampleName[] = ['playA', 'playB', 'playC'];

/** The overall level the master gain sits at with the mixer full; unchanged from before the mixer. */
export const MASTER_LEVEL = 0.9;

/** Which mixer slider each recording answers to (src/audio/mixer.ts). Talk round a fire is a voice; its crackle is fire. */
export function mixerGroup(name: SampleName): TrimKey {
  if (CORE_SAMPLES.includes(name)) return 'nature';
  if (SETTLEMENT_SAMPLES.includes(name) || name === 'fireside') return 'voices';
  if (FARM_SAMPLES.includes(name)) return 'animals';
  if (WORK_SAMPLES.includes(name)) return 'work';
  if (CHILD_SAMPLES.includes(name)) return 'children';
  return 'fire';
}

/** How close the camera must be for sounds that belong to one spot (animals, work, a fire, children at play). */
export function localMix(zoom: number): number {
  return smoothstep(0.5, 1.6, Math.max(0.35, Math.min(zoom, 4)));
}

/** Slow 0..1 swell on the audio clock; presentation-only and never read by the simulation. */
function swell(t: number, period: number, phase: number): number {
  return 0.5 + 0.5 * Math.sin(Math.PI * 2 * (t / period + phase));
}

/** The distant voices drift between three recordings so no one loop is heard on its own for long. */
export function settlementMix(t: number): Record<'murmur' | 'hamlet' | 'market', number> {
  return {
    murmur: 0.55 + 0.45 * swell(t, 97, 0),
    hamlet: 0.9 * swell(t, 83, 0.15),
    market: 0.8 * swell(t, 127, 0.55) ** 1.5,
  };
}

/** Animal sounds belong to the animals on screen: each group fades in as it comes into view and out when it leaves. */
export function farmMix(clock: SoundscapeClock, t: number): Record<'hens' | 'rooster' | 'cow' | 'pasture' | 'goat', number> {
  const f = clock.farm ?? { chicken: 0, cow: 0, goat: 0 };
  const near = localMix(clock.zoom);
  const day = smoothstep(0.25, 0.7, clock.light);
  const dry = 1 - Math.max(0, Math.min(1, clock.rain)) * 0.6;
  const k = near * dry * 0.9;
  const present = (n: number) => smoothstep(0, 2.5, n);
  return {
    hens: k * present(f.chicken) * day * (0.35 + 0.65 * swell(t, 71, 0)),
    rooster: k * present(f.chicken) * day * swell(t, 137, 0.3) ** 2,
    cow: k * present(f.cow) * day * (0.4 + 0.6 * swell(t, 89, 0.2)),
    pasture: k * present(f.cow) * (0.3 + 0.7 * day) * (0.3 + 0.7 * swell(t, 113, 0.6)),
    goat: k * present(f.goat) * day * swell(t, 59, 0.1),
  };
}

/** Work, fires and children at play: each sound is heard only while what makes it is on screen. */
export function activityMix(
  clock: SoundscapeClock,
  t: number,
): Record<'chop' | 'hammer' | 'stone' | 'smith' | 'dig' | 'crackle' | 'fireside' | 'playA' | 'playB' | 'playC', number> {
  const w = clock.work ?? { chop: 0, build: 0, stone: 0, smith: 0, dig: 0, hearth: 0 };
  const near = localMix(clock.zoom);
  const rain = Math.max(0, Math.min(1, clock.rain));
  const day = smoothstep(0.25, 0.7, clock.light);
  // single hits peak well above the beds, so work sits lower in the mix
  const k = near * (1 - rain * 0.3) * 0.6;
  const one = (n: number) => smoothstep(0, 1.5, n);
  const kids = near * smoothstep(1, 3, clock.children ?? 0) * (0.4 + 0.6 * day) * (1 - rain * 0.6) * 0.75;
  return {
    chop: k * one(w.chop) * (0.7 + 0.3 * swell(t, 23, 0)),
    hammer: k * one(w.build) * (0.7 + 0.3 * swell(t, 29, 0.3)),
    stone: k * one(w.stone) * (0.7 + 0.3 * swell(t, 31, 0.6)),
    smith: k * one(w.smith) * (0.75 + 0.25 * swell(t, 37, 0.2)),
    dig: k * one(w.dig) * 0.8 * (0.6 + 0.4 * swell(t, 19, 0.5)),
    crackle: near * smoothstep(0, 1, (clock.fires ?? 0) + w.hearth) * (1 - rain * 0.5) * 0.85,
    fireside: near * smoothstep(1, 3, clock.fireside ?? 0) * (0.6 + 0.4 * (1 - day)) * (1 - rain * 0.6),
    playA: kids * (0.3 + 0.7 * swell(t, 61, 0)),
    playB: kids * swell(t, 79, 0.4),
    playC: kids * swell(t, 97, 0.6) ** 1.5,
  };
}

async function fetchSample(ctx: AudioContextLike, url: string): Promise<AudioBufferLike | null> {
  const response = await fetch(url);
  if (!response.ok) return null;
  return ctx.decodeAudioData(await response.arrayBuffer());
}

function smoothstep(edge0: number, edge1: number, value: number): number {
  const t = Math.max(0, Math.min(1, (value - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function setGain(node: GainNodeLike | undefined, value: number, time: number): void {
  if (!node) return;
  if (node.gain.setTargetAtTime) node.gain.setTargetAtTime(value, time, 0.32);
  else node.gain.value = value;
}

export class Soundscape {
  heardGesture = false;
  private want = false;
  private ctx: AudioContextLike | null = null;
  private buses: Partial<Record<'nature' | 'settlement' | 'farm', GainNodeLike>> = {};
  /** One gain per mixer slider, between the buses and the master. */
  private trims: Partial<Record<TrimKey, GainNodeLike>> = {};
  private master?: GainNodeLike;
  private mix: MixerLevels = { ...DEFAULT_MIXER };
  private requested = new Set<SampleName>();
  private samples: Partial<Record<SampleName, GainNodeLike>> = {};
  private last: LayerGains = { nature: 0, settlement: 0 };
  private clock: SoundscapeClock = { light: 1, rain: 0, zoom: 0.65, visiblePeople: 0 };
  private bound = false;

  constructor(
    private readonly factory: () => AudioContextLike | null = defaultFactory,
    private readonly loader: SampleLoader = fetchSample,
  ) {}

  get muted(): boolean {
    return !this.want;
  }

  get suspended(): boolean {
    return !this.ctx || this.ctx.state !== 'running';
  }

  /** The mix the graph is aiming at. Tests read this without a real device. */
  get gains(): LayerGains {
    return this.last;
  }

  /** The listener's mixer levels, as last set. */
  get mixer(): MixerLevels {
    return { ...this.mix };
  }

  /** The gain each mixer slider is aiming at (all zero while muted). Tests read this without a real device. */
  get trimTargets(): MixerLevels {
    return trimGains(this.mix, !this.want);
  }

  /** Set some or all mixer levels (0 to 1). A missing or damaged level keeps its current value. */
  setMixer(levels: Partial<MixerLevels>): void {
    this.mix = cleanMixer(levels, this.mix);
    this.push();
  }

  bindGestureTarget(target: { addEventListener(type: string, fn: () => void, opts?: { passive?: boolean }): void } | null): void {
    if (this.bound || !target) return;
    this.bound = true;
    target.addEventListener('pointerdown', () => this.gesture(), { passive: true });
  }

  setMuted(muted: boolean): void {
    this.want = !muted;
    if (this.want && this.heardGesture) this.ensure();
    this.push();
  }

  gesture(): void {
    this.heardGesture = true;
    if (this.want) this.ensure();
  }

  sync(clock: SoundscapeClock): void {
    this.clock = clock;
    this.last = layerGains(clock, !this.want);
    if (this.want && this.heardGesture) this.ensure();
    this.push();
  }

  private ensure(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume().catch(() => undefined);
      return;
    }

    let ctx: AudioContextLike | null = null;
    try {
      ctx = this.factory();
    } catch {
      ctx = null;
    }
    if (!ctx) return;

    this.ctx = ctx;
    const master = ctx.createGain();
    master.gain.value = MASTER_LEVEL;
    master.connect(ctx.destination);
    this.master = master;
    // each slider's gain starts where it is aiming, so turning sound on fades in exactly as it did before the mixer
    const start = trimGains(this.mix, !this.want);
    for (const key of TRIM_KEYS) {
      const trim = ctx.createGain();
      trim.gain.value = start[key];
      trim.connect(master);
      this.trims[key] = trim;
    }

    const nature = ctx.createGain();
    const settlement = ctx.createGain();
    nature.gain.value = 0;
    settlement.gain.value = 0;
    const farm = ctx.createGain();
    farm.gain.value = 0;
    nature.connect(this.trims.nature);
    settlement.connect(this.trims.voices);
    farm.connect(this.trims.animals);
    this.buses.farm = farm;
    this.buses.nature = nature;
    this.buses.settlement = settlement;

    for (const name of CORE_SAMPLES) this.request(name);
    this.push();
    if (ctx.state === 'suspended') void ctx.resume().catch(() => undefined);
  }

  /** Fetch, decode and start one recording, once; it fades in from silence on the next push. */
  private request(name: SampleName): void {
    const ctx = this.ctx;
    if (!ctx || this.requested.has(name)) return;
    this.requested.add(name);
    void (async () => {
      let buffer: AudioBufferLike | null = null;
      try {
        buffer = await this.loader(ctx, SAMPLE_URLS[name]);
      } catch {
        buffer = null;
      }
      if (this.ctx !== ctx || !buffer || !Number.isFinite(buffer.duration) || buffer.duration <= 0) return;
      // nature, distant voices and animals go through their buses; work, fire, fireside talk and children go straight to their slider
      const bus = SETTLEMENT_SAMPLES.includes(name)
        ? this.buses.settlement
        : CORE_SAMPLES.includes(name)
          ? this.buses.nature
          : FARM_SAMPLES.includes(name)
            ? this.buses.farm
            : this.trims[mixerGroup(name)];
      if (!bus) return;
      const source = ctx.createBufferSource();
      const gain = ctx.createGain();
      gain.gain.value = 0;
      source.buffer = buffer;
      source.loop = true;
      source.connect(gain);
      gain.connect(bus);
      const offset = Math.min(SAMPLE_OFFSETS[name], Math.max(0, buffer.duration - 0.01));
      try {
        source.start(0, offset);
      } catch {
        return;
      }
      this.samples[name] = gain;
      this.push();
    })();
  }

  /** Set a recording's level, and ask for it the first time it would be heard through its bus. */
  private level(name: SampleName, value: number, bus: number, time: number): void {
    if (value * bus > 0.001) this.request(name);
    setGain(this.samples[name], value, time);
  }

  private push(): void {
    if (!this.want) this.last = { nature: 0, settlement: 0 };
    const gains = this.last;
    const time = this.ctx?.currentTime ?? 0;
    setGain(this.buses.nature, gains.nature, time);
    setGain(this.buses.settlement, gains.settlement, time);
    setGain(this.buses.farm, this.want ? 1 : 0, time);
    const trim = trimGains(this.mix, !this.want);
    setGain(this.master, MASTER_LEVEL * trim.master, time);
    for (const key of TRIM_KEYS) setGain(this.trims[key], trim[key], time);
    // how loud a slider lets its recordings through; a recording turned all the way down is never fetched
    const heard = (key: TrimKey) => trim[key] * trim.master;

    // The forest recording carries more insect/cricket character; the meadow recording
    // carries more daytime bird calls. Crossfade them with the simulated light level.
    const daylight = smoothstep(0.18, 0.72, this.clock.light);
    setGain(this.samples.forest, 1 - daylight, time);
    setGain(this.samples.meadow, daylight, time);

    const voices = settlementMix(time);
    for (const name of SETTLEMENT_SAMPLES) this.level(name, voices[name as keyof typeof voices], gains.settlement * heard('voices'), time);
    const animals = farmMix(this.clock, time);
    for (const name of FARM_SAMPLES) this.level(name, animals[name as keyof typeof animals], heard('animals'), time);
    const doings = activityMix(this.clock, time);
    for (const name of ACTIVITY_SAMPLES) this.level(name, doings[name as keyof typeof doings], heard(mixerGroup(name)), time);

  }
}

function defaultFactory(): AudioContextLike | null {
  const Ctor = (globalThis as { AudioContext?: new () => AudioContextLike }).AudioContext
    ?? (globalThis as { webkitAudioContext?: new () => AudioContextLike }).webkitAudioContext;
  return Ctor ? new Ctor() : null;
}

export const soundscape = new Soundscape();
