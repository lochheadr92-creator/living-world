import type { World } from '../sim/types';
import { indoorHome } from '../sim/habitation';

export interface SoundscapeClock {
  light: number;
  rain: number;
  zoom: number;
  /** People actually visible in the current camera viewport; presentation-only. */
  visiblePeople: number;
}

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
  return { light: world.light, rain: world.weather.rain, zoom: camera.zoom, visiblePeople };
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

type WallaName = 'walla' | 'terrace';
type SampleName = 'forest' | 'meadow' | 'rural' | WallaName;
type SampleLoader = (ctx: AudioContextLike, url: string) => Promise<AudioBufferLike | null>;

const SAMPLE_URLS: Record<SampleName, string> = {
  forest: `${import.meta.env.BASE_URL}audio/nature-forest.mp3`,
  meadow: `${import.meta.env.BASE_URL}audio/nature-meadow.mp3`,
  walla: `${import.meta.env.BASE_URL}audio/village-walla-exterior.mp3`,
  terrace: `${import.meta.env.BASE_URL}audio/village-walla-terrace.mp3`,
  rural: `${import.meta.env.BASE_URL}audio/village-rural-distant.mp3`,
};

const SAMPLE_OFFSETS: Record<SampleName, number> = {
  forest: 7.3,
  meadow: 19.1,
  walla: 13.7,
  terrace: 26.4,
  rural: 9.5,
};

async function fetchSample(ctx: AudioContextLike, url: string): Promise<AudioBufferLike | null> {
  const response = await fetch(url);
  if (!response.ok) return null;
  return ctx.decodeAudioData(await response.arrayBuffer());
}

/** how long each crowd recording takes to swell and fade, in seconds: unrelated lengths, so the mix never repeats within a play session */
const WALLA_PERIOD: Record<WallaName, number> = { walla: 97, terrace: 131 };
const WALLA_PHASE: Record<WallaName, number> = { walla: 0.0, terrace: 0.37 };
const WALLA_NAMES: WallaName[] = ['walla', 'terrace'];

/**
 * Gains for the two crowd recordings at a time on the audio clock. Each swells and fades on its own slow cycle, so the voices rise and
 * fall like separate conversations rather than one loop. A small group leans on the quieter terrace recording, a big one on the dense
 * exterior crowd. The total level is held steady.
 */
export function wallaMix(timeSec: number, people: number): Record<WallaName, number> {
  const p = Math.max(0, Math.min(1, people));
  const lean: Record<WallaName, number> = { walla: 0.6 + 0.8 * p, terrace: 1.1 - 0.5 * p };
  const raw = {} as Record<WallaName, number>;
  let power = 0;
  for (const n of WALLA_NAMES) {
    const swell = 0.5 + 0.5 * Math.sin(2 * Math.PI * (timeSec / WALLA_PERIOD[n] + WALLA_PHASE[n]));
    raw[n] = lean[n] * (0.12 + 0.88 * swell * swell);
    power += raw[n] * raw[n];
  }
  const norm = power > 1e-9 ? 1 / Math.sqrt(power) : 1;
  for (const n of WALLA_NAMES) raw[n] *= norm;
  return raw;
}

/** the distant rural bed (far hills, birds, a bell now and then): present by day, coming and going over a few minutes so a bell is not heard on every loop */
export function ruralGain(timeSec: number, daylight: number): number {
  const swell = 0.5 + 0.5 * Math.sin(2 * Math.PI * (timeSec / 149 + 0.21));
  return daylight * (0.15 + 0.85 * swell * swell);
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
  private buses: Partial<Record<'nature' | 'settlement', GainNodeLike>> = {};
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
    nature.connect(master);
    settlement.connect(master);
    this.buses.nature = nature;
    this.buses.settlement = settlement;

    void this.loadSamples(ctx, nature, settlement);
    if (ctx.state === 'suspended') void ctx.resume().catch(() => undefined);
  }

  private async loadSamples(
    ctx: AudioContextLike,
    nature: GainNodeLike,
    settlement: GainNodeLike,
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
      gain.connect(name === 'forest' || name === 'meadow' || name === 'rural' ? nature : settlement);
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

    // The forest recording carries more insect/cricket character; the meadow recording
    // carries more daytime bird calls. Crossfade them with the simulated light level.
    const daylight = smoothstep(0.18, 0.72, this.clock.light);
    setGain(this.samples.forest, 1 - daylight, time);
    setGain(this.samples.meadow, daylight, time);

    // The distant rural bed rides with the nature bus; the crowd recordings swell on their own cycles (see wallaMix). The audio clock keeps it deterministic.
    setGain(this.samples.rural, ruralGain(this.ctx ? this.ctx.currentTime : 0, daylight), time);
    const mix = wallaMix(this.ctx ? this.ctx.currentTime : 0, this.clock.visiblePeople / 6);
    for (const n of WALLA_NAMES) setGain(this.samples[n], mix[n], time);
  }
}

function defaultFactory(): AudioContextLike | null {
  const Ctor = (globalThis as { AudioContext?: new () => AudioContextLike }).AudioContext
    ?? (globalThis as { webkitAudioContext?: new () => AudioContextLike }).webkitAudioContext;
  return Ctor ? new Ctor() : null;
}

export const soundscape = new Soundscape();
