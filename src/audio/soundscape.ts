import type { World } from '../sim/types';
import { indoorHome } from '../sim/habitation';

export interface SoundscapeClock {
  light: number;
  rain: number;
  zoom: number;
  /** People actually visible in the current camera viewport; presentation-only. */
  visiblePeople: number;
  /** Farm animals actually in the viewport (sheep count with goats); presentation-only, absent means none. */
  farm?: FarmPresence;
}

export interface FarmPresence { chicken: number; cow: number; goat: number }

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
  let visiblePeople = 0;
  const farm: FarmPresence = { chicken: 0, cow: 0, goat: 0 };
  for (const person of world.persons) {
    // Sleepers lying outdoors make no crowd sound; only people who are awake count as chatter.
    if (!person.alive || person.pose === 'sleep' || indoorHome(world, person)) continue;
    const sx = ((person.x - person.y) * 32 - camera.x) * z + viewport.w / 2;
    const sy = ((person.x + person.y) * 16 - camera.y) * z + viewport.h / 2;
    // Match the renderer's ground-point viewport test: off-screen inhabitants are silent.
    if (sx >= -60 * z && sx <= viewport.w + 60 * z && sy >= -60 * z && sy <= viewport.h + 60 * z) {
      visiblePeople++;
    }
  }
  for (const a of world.animals ?? []) {
    const kind = a.type === 'chicken' ? 'chicken' : a.type === 'cow' ? 'cow' : a.type === 'goat' || a.type === 'sheep' ? 'goat' : null;
    if (!kind) continue;
    const sx = ((a.x - a.y) * 32 - camera.x) * z + viewport.w / 2;
    const sy = ((a.x + a.y) * 16 - camera.y) * z + viewport.h / 2;
    if (sx >= -60 * z && sx <= viewport.w + 60 * z && sy >= -60 * z && sy <= viewport.h + 60 * z) farm[kind]++;
  }
  return { light: world.light, rain: world.weather.rain, zoom: camera.zoom, visiblePeople, farm };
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

type SampleName =
  | 'forest' | 'meadow'
  | 'murmur' | 'hamlet' | 'market'
  | 'hens' | 'rooster' | 'cow' | 'pasture' | 'goat';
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
};

const SETTLEMENT_SAMPLES: readonly SampleName[] = ['murmur', 'hamlet', 'market'];
const FARM_SAMPLES: readonly SampleName[] = ['hens', 'rooster', 'cow', 'pasture', 'goat'];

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
  const near = zoomMix(clock.zoom);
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
    master.gain.value = 0.9;
    master.connect(ctx.destination);

    const nature = ctx.createGain();
    const settlement = ctx.createGain();
    nature.gain.value = 0;
    settlement.gain.value = 0;
    const farm = ctx.createGain();
    farm.gain.value = 0;
    nature.connect(master);
    settlement.connect(master);
    farm.connect(master);
    this.buses.farm = farm;
    this.buses.nature = nature;
    this.buses.settlement = settlement;

    void this.loadSamples(ctx, nature, settlement, farm);
    if (ctx.state === 'suspended') void ctx.resume().catch(() => undefined);
  }

  private async loadSamples(
    ctx: AudioContextLike,
    nature: GainNodeLike,
    settlement: GainNodeLike,
    farm: GainNodeLike,
  ): Promise<void> {
    const entries = await Promise.all(
      (Object.entries(SAMPLE_URLS) as [SampleName, string][]).map(async ([name, url]) => {
        try {
          return [name, await this.loader(ctx, url)] as const;
        } catch {
          return [name, null] as const;
        }
      }),
    );

    if (this.ctx !== ctx) return;
    for (const [name, buffer] of entries) {
      if (!buffer || !Number.isFinite(buffer.duration) || buffer.duration <= 0) continue;
      const source = ctx.createBufferSource();
      const gain = ctx.createGain();
      source.buffer = buffer;
      source.loop = true;
      source.connect(gain);
      gain.connect(SETTLEMENT_SAMPLES.includes(name) ? settlement : FARM_SAMPLES.includes(name) ? farm : nature);
      this.samples[name] = gain;
      const offset = Math.min(SAMPLE_OFFSETS[name], Math.max(0, buffer.duration - 0.01));
      try {
        source.start(0, offset);
      } catch {
        delete this.samples[name];
      }
    }
    this.push();
  }

  private push(): void {
    if (!this.want) this.last = { nature: 0, settlement: 0 };
    const gains = this.last;
    const time = this.ctx?.currentTime ?? 0;
    setGain(this.buses.nature, gains.nature, time);
    setGain(this.buses.settlement, gains.settlement, time);
    setGain(this.buses.farm, this.want ? 1 : 0, time);

    // The forest recording carries more insect/cricket character; the meadow recording
    // carries more daytime bird calls. Crossfade them with the simulated light level.
    const daylight = smoothstep(0.18, 0.72, this.clock.light);
    setGain(this.samples.forest, 1 - daylight, time);
    setGain(this.samples.meadow, daylight, time);

    const voices = settlementMix(time);
    for (const name of SETTLEMENT_SAMPLES) setGain(this.samples[name], voices[name as keyof typeof voices], time);
    const animals = farmMix(this.clock, time);
    for (const name of FARM_SAMPLES) setGain(this.samples[name], animals[name as keyof typeof animals], time);

  }
}

function defaultFactory(): AudioContextLike | null {
  const Ctor = (globalThis as { AudioContext?: new () => AudioContextLike }).AudioContext
    ?? (globalThis as { webkitAudioContext?: new () => AudioContextLike }).webkitAudioContext;
  return Ctor ? new Ctor() : null;
}

export const soundscape = new Soundscape();
