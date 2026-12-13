// Procedural village bed. No samples. The context stays suspended, and the mix stays
// silent, until a gesture arrives and the listener has asked for sound.
import type { World } from '../sim/types';

export interface SoundscapeClock {
  light: number;
  rain: number;
  wind: number;
  temp: number;
  zoom: number;
  hearths: number;
  taps: number;
  water: number;
}

export interface LayerGains {
  wind: number;
  water: number;
  birds: number;
  crickets: number;
  hearth: number;
  taps: number;
}

/** How much a nearby chop or hammer still reads after zoom and distance. */
export function zoomAttenuation(zoom: number, distanceTiles: number): number {
  const z = Math.max(0.35, Math.min(zoom, 4));
  const dist = Math.max(0, distanceTiles);
  return Math.max(0, Math.min(1, (z / 2.2) * (1 - dist / 28)));
}

export function layerGains(clock: SoundscapeClock, muted: boolean): LayerGains {
  if (muted) return { wind: 0, water: 0, birds: 0, crickets: 0, hearth: 0, taps: 0 };
  const day = Math.max(0, Math.min(1, clock.light));
  const wet = Math.max(0, Math.min(1, clock.rain));
  const breeze = Math.max(0, Math.min(1, clock.wind));
  return {
    wind: 0.035 + breeze * 0.07 + wet * 0.02,
    water: Math.max(0, Math.min(1, clock.water)) * (0.04 + wet * 0.03),
    birds: day > 0.55 && wet < 0.35 ? 0.045 * day * (1 - wet) : 0,
    crickets: day < 0.38 ? 0.05 * (1 - day) * (1 - wet * 0.5) : 0,
    hearth: Math.max(0, Math.min(1, clock.hearths)) * (0.03 + (1 - day) * 0.03) * (clock.temp < 14 ? 1 : 0.45),
    taps: Math.max(0, Math.min(1, clock.taps)) * 0.08 * zoomAttenuation(clock.zoom, 0),
  };
}

export function sampleSound(world: World, zoom: number): SoundscapeClock {
  let hearths = 0;
  for (const b of world.buildings) if (b.type === 'fire' && b.fuel > 0) hearths++;
  let water = 0;
  for (const s of world.sources) if (s.type === 'fish_spot') water = 0.75;
  if (water === 0) water = 0.2;
  const recent = world.fx.slice(-16);
  const taps = recent.some((e) => e.type === 'chop' || e.type === 'hammer') ? 0.85 : 0;
  return {
    light: world.light,
    rain: world.weather.rain,
    wind: world.weather.wind,
    temp: world.weather.temp,
    zoom,
    hearths: Math.min(1, hearths / 2),
    taps,
    water,
  };
}

interface GainNodeLike {
  gain: { value: number };
  connect(dest: unknown): void;
}

interface AudioContextLike {
  state: string;
  currentTime: number;
  sampleRate: number;
  destination: unknown;
  resume(): Promise<void>;
  createGain(): GainNodeLike;
  createBuffer(channels: number, length: number, rate: number): { getChannelData(ch: number): Float32Array };
  createBufferSource(): { buffer: unknown; loop: boolean; connect(dest: unknown): void; start(): void };
  createBiquadFilter(): { type: string; frequency: { value: number }; Q: { value: number }; connect(dest: unknown): void };
  createOscillator(): { type: string; frequency: { value: number }; connect(dest: unknown): void; start(): void };
}

function noise(ctx: AudioContextLike): ReturnType<AudioContextLike['createBuffer']> {
  const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 2), ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let s = 1;
  for (let i = 0; i < data.length; i++) {
    s = (Math.imul(s, 16807) + 1) | 0;
    data[i] = ((s >>> 0) % 1000) / 1000 * 2 - 1;
  }
  return buffer;
}

function bed(ctx: AudioContextLike, master: GainNodeLike, kind: 'wind' | 'water' | 'hearth'): GainNodeLike {
  const src = ctx.createBufferSource();
  src.buffer = noise(ctx);
  src.loop = true;
  const filter = ctx.createBiquadFilter();
  filter.type = kind === 'water' ? 'bandpass' : 'lowpass';
  filter.frequency.value = kind === 'wind' ? 420 : kind === 'water' ? 700 : 900;
  filter.Q.value = kind === 'water' ? 0.7 : 0.4;
  const gain = ctx.createGain();
  gain.gain.value = 0;
  src.connect(filter);
  filter.connect(gain);
  gain.connect(master);
  src.start();
  return gain;
}

/** Filtered noise with a slow gain pulse: ambience, not a continuous pitched whistle. */
function chirpBed(ctx: AudioContextLike, master: GainNodeLike, centre: number, q: number, rate: number): GainNodeLike {
  const src = ctx.createBufferSource();
  src.buffer = noise(ctx);
  src.loop = true;
  const filter = ctx.createBiquadFilter();
  // Broad low-pass texture: narrow high-frequency bands were perceived as a steady electronic squeal.
  filter.type = 'lowpass';
  filter.frequency.value = centre;
  filter.Q.value = q;
  const pulse = ctx.createGain();
  pulse.gain.value = 0.6;
  const lfo = ctx.createOscillator();
  lfo.type = 'sine';
  lfo.frequency.value = rate;
  const depth = ctx.createGain();
  depth.gain.value = 0.4;
  lfo.connect(depth);
  depth.connect(pulse.gain);
  const output = ctx.createGain();
  output.gain.value = 0;
  src.connect(filter);
  filter.connect(pulse);
  pulse.connect(output);
  output.connect(master);
  src.start();
  lfo.start();
  return output;
}

export class Soundscape {
  heardGesture = false;
  private want = false;
  private ctx: AudioContextLike | null = null;
  private master: GainNodeLike | null = null;
  private layers: Partial<Record<keyof LayerGains, GainNodeLike>> = {};
  private last: LayerGains = layerGains({ light: 1, rain: 0, wind: 0.2, temp: 16, zoom: 1, hearths: 0, taps: 0, water: 0 }, true);
  private bound = false;

  constructor(private readonly factory: () => AudioContextLike | null = defaultFactory) {}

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
    this.last = layerGains(clock, !this.want);
    if (this.want && this.heardGesture) this.ensure();
    this.push();
  }

  private ensure(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume();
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
    this.master = master;
    this.layers.wind = bed(ctx, master, 'wind');
    this.layers.water = bed(ctx, master, 'water');
    this.layers.hearth = bed(ctx, master, 'hearth');
    // Keep the day/night textures broad and low-passed; no narrow high-frequency band that can whistle.
    // The oscillators below only pulse gain at sub-audible rates.
    this.layers.birds = chirpBed(ctx, master, 850, 0.4, 5.2);
    this.layers.crickets = chirpBed(ctx, master, 1100, 0.4, 7.4);
    this.layers.taps = bed(ctx, master, 'hearth');
    if (ctx.state === 'suspended') void ctx.resume();
  }

  private push(): void {
    const g = this.want ? this.last : layerGains({ light: 0, rain: 0, wind: 0, temp: 0, zoom: 1, hearths: 0, taps: 0, water: 0 }, true);
    if (!this.want) this.last = g;
    for (const key of Object.keys(this.layers) as (keyof LayerGains)[]) {
      const node = this.layers[key];
      if (node) node.gain.value = g[key];
    }
  }
}

function defaultFactory(): AudioContextLike | null {
  const Ctor = (globalThis as { AudioContext?: new () => AudioContextLike }).AudioContext
    ?? (globalThis as { webkitAudioContext?: new () => AudioContextLike }).webkitAudioContext;
  return Ctor ? new Ctor() : null;
}

export const soundscape = new Soundscape();
