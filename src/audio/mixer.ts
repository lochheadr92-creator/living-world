// The listener's sound mixer: one level per kind of sound, kept in preferences. Presentation only: the levels change how
// loud each recording plays and nothing else. This module stays free of the simulation, because prefs.ts imports it.

export const MIXER_KEYS = ['master', 'nature', 'voices', 'children', 'animals', 'work', 'fire'] as const;
export type MixerKey = (typeof MIXER_KEYS)[number];
export type MixerLevels = Record<MixerKey, number>;
/** Every level except the master, which scales them all. */
export type TrimKey = Exclude<MixerKey, 'master'>;
export const TRIM_KEYS: readonly TrimKey[] = ['nature', 'voices', 'children', 'animals', 'work', 'fire'];

/** Every level starts full, which is the soundscape exactly as it was mixed before the mixer existed. */
export const DEFAULT_MIXER: Readonly<MixerLevels> = Object.freeze({
  master: 1,
  nature: 1,
  voices: 1,
  children: 1,
  animals: 1,
  work: 1,
  fire: 1,
});

/** The sliders, in the order the panel shows them. */
export const MIXER_ROWS: readonly { key: MixerKey; label: string; hint: string }[] = [
  { key: 'master', label: 'All sound', hint: 'Everything together' },
  { key: 'nature', label: 'Nature', hint: 'Birds, insects and grass in the wind, under everything else' },
  { key: 'voices', label: 'Village voices', hint: 'Distant talk, and talk round a fire' },
  { key: 'children', label: 'Children at play', hint: '' },
  { key: 'animals', label: 'Farm animals', hint: 'Hens, the rooster, cows, goats and sheep' },
  { key: 'work', label: 'Work', hint: 'Chopping, hammering, stone work, the smith and digging' },
  { key: 'fire', label: 'Fire', hint: 'Fires, kilns and ovens crackling' },
];

export function freshMixer(): MixerLevels {
  return { ...DEFAULT_MIXER };
}

const level = (v: unknown, fallback: number): number => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : fallback);

/** A stored mixer that is not an object, or a level that is not a finite number, falls back level by level. Levels are kept between 0 and 1. */
export function cleanMixer(v: unknown, fallback: Readonly<MixerLevels> = DEFAULT_MIXER): MixerLevels {
  const src = (v && typeof v === 'object' && !Array.isArray(v) ? v : {}) as Record<string, unknown>;
  const out = {} as MixerLevels;
  for (const k of MIXER_KEYS) out[k] = level(src[k], fallback[k]);
  return out;
}

/** Slider position to gain. Squared, so halfway on a slider is clearly quieter (about -12 dB) rather than barely different. Full stays exactly 1. */
export function mixerGain(position: number): number {
  const p = level(position, 0);
  return p * p;
}

/** The gain each level is aiming at. While the sound is off every one of them is silent. */
export function trimGains(levels: Readonly<MixerLevels>, muted: boolean): MixerLevels {
  const out = {} as MixerLevels;
  for (const k of MIXER_KEYS) out[k] = muted ? 0 : mixerGain(levels[k]);
  return out;
}
