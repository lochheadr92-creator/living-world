// The sound mixer: one level per kind of sound, kept in preferences, and full levels leave the soundscape exactly as it was mixed.
// Presentation only (src/audio/mixer.ts, src/audio/soundscape.ts, src/ui/mixer_panel.ts).
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_MIXER, MIXER_KEYS, MIXER_ROWS, cleanMixer, mixerGain, trimGains } from '../src/audio/mixer';
import { MASTER_LEVEL, Soundscape, mixerGroup, type SampleName, type SoundscapeClock } from '../src/audio/soundscape';
import { DEFAULT_PREFS, loadPrefs } from '../src/app/prefs';

class FakeGain {
  gain = { value: 1 };
  to: unknown = null;
  connect(dest: unknown): void {
    this.to = dest;
  }
}

class FakeSource {
  buffer: { duration: number; url: string } | null = null;
  loop = false;
  to: FakeGain | null = null;
  connect(dest: unknown): void {
    this.to = dest as FakeGain;
  }
  start(): void {}
}

function rig() {
  const destination = { speakers: true };
  const sources: FakeSource[] = [];
  const ctx = {
    state: 'running',
    currentTime: 0,
    destination,
    resume: async () => undefined,
    createGain: () => new FakeGain(),
    createBufferSource: () => {
      const s = new FakeSource();
      sources.push(s);
      return s;
    },
    decodeAudioData: async () => ({ duration: 10 }),
  };
  const sound = new Soundscape(() => ctx as never, async (_c, url) => ({ duration: 10, url }) as never);
  // the gain from a recording's own level to the speakers: buses, its slider and the master
  const route = (file: string): number => {
    const src = sources.find((s) => s.buffer?.url.includes(file));
    if (!src || !src.to) throw new Error(`${file} was never fetched`);
    let g = 1;
    let node: unknown = src.to.to;
    for (let i = 0; i < 10 && node !== destination; i++) {
      const n = node as FakeGain;
      g *= n.gain.value;
      node = n.to;
    }
    expect(node).toBe(destination);
    return g;
  };
  const fetched = (file: string): boolean => sources.some((s) => s.buffer?.url.includes(file));
  return { sound, route, fetched };
}

const busy: SoundscapeClock = {
  light: 1,
  rain: 0,
  zoom: 2,
  visiblePeople: 4,
  farm: { chicken: 3, cow: 2, goat: 2 },
  work: { chop: 1, build: 1, stone: 1, smith: 1, dig: 1, hearth: 0 },
  fires: 1,
  fireside: 4,
  children: 4,
};

const settle = async (sound: Soundscape): Promise<void> => {
  for (let i = 0; i < 4; i++) {
    await new Promise((r) => setTimeout(r, 0));
    sound.sync(busy);
  }
};

const stored = (value: unknown) => vi.stubGlobal('localStorage', { getItem: () => JSON.stringify(value), setItem: vi.fn() });

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('mixer levels', () => {
  it('start full, and full is a gain of exactly 1', () => {
    expect(MIXER_KEYS.every((k) => DEFAULT_MIXER[k] === 1)).toBe(true);
    expect(mixerGain(1)).toBe(1);
    expect(mixerGain(0)).toBe(0);
    expect(mixerGain(0.5)).toBeCloseTo(0.25);
    expect(trimGains(DEFAULT_MIXER, false)).toEqual(DEFAULT_MIXER);
    expect(Object.values(trimGains(DEFAULT_MIXER, true)).every((v) => v === 0)).toBe(true);
  });

  it('clamp to 0..1 and fall back level by level when damaged', () => {
    expect(cleanMixer({ master: 2, nature: -1, voices: 0.4, work: 'loud', fire: Number.NaN, children: null })).toEqual({
      master: 1,
      nature: 0,
      voices: 0.4,
      children: 1,
      animals: 1,
      work: 1,
      fire: 1,
    });
    expect(cleanMixer('loud')).toEqual(DEFAULT_MIXER);
    expect(cleanMixer([0, 0])).toEqual(DEFAULT_MIXER);
    expect(mixerGain(Number.NaN)).toBe(0);
  });

  it('give every level one slider in the panel', () => {
    expect(MIXER_ROWS.map((r) => r.key).sort()).toEqual([...MIXER_KEYS].sort());
  });

  it('put every recording under one slider', () => {
    const groups: Record<SampleName, string> = {
      forest: 'nature', meadow: 'nature',
      murmur: 'voices', hamlet: 'voices', market: 'voices', fireside: 'voices',
      hens: 'animals', rooster: 'animals', cow: 'animals', pasture: 'animals', goat: 'animals',
      chop: 'work', hammer: 'work', stone: 'work', smith: 'work', dig: 'work',
      crackle: 'fire',
      playA: 'children', playB: 'children', playC: 'children',
    };
    for (const [name, group] of Object.entries(groups)) expect(mixerGroup(name as SampleName)).toBe(group);
  });
});

describe('the soundscape with a mixer', () => {
  it('at full levels plays every recording through the same gain as before the mixer', async () => {
    const { sound, route } = rig();
    sound.setMuted(false);
    sound.gesture();
    await settle(sound);
    // work, fire, fireside talk and children used to sit on a bus held at 1 under the master
    for (const file of ['work-chop', 'work-smith', 'fire-crackle', 'fire-circle', 'children-courtyard', 'farm-hens']) expect(route(file)).toBeCloseTo(MASTER_LEVEL);
    expect(route('nature-meadow')).toBeCloseTo(MASTER_LEVEL * sound.gains.nature);
    expect(route('village-murmur')).toBeCloseTo(MASTER_LEVEL * sound.gains.settlement);
  });

  it('turns one kind of sound down without touching the others', async () => {
    const { sound, route } = rig();
    sound.setMuted(false);
    sound.gesture();
    await settle(sound);
    sound.setMixer({ work: 0 });
    expect(route('work-chop')).toBe(0);
    expect(route('work-dig')).toBe(0);
    expect(route('fire-crackle')).toBeCloseTo(MASTER_LEVEL);
    expect(route('farm-cow')).toBeCloseTo(MASTER_LEVEL);
    sound.setMixer({ voices: 0.5 });
    expect(route('fire-circle')).toBeCloseTo(MASTER_LEVEL * 0.25);
    expect(route('village-murmur')).toBeCloseTo(MASTER_LEVEL * 0.25 * sound.gains.settlement);
    expect(route('fire-crackle')).toBeCloseTo(MASTER_LEVEL);
    sound.setMixer({ master: 0.5 });
    expect(route('fire-crackle')).toBeCloseTo(MASTER_LEVEL * 0.25);
    expect(route('nature-forest')).toBeCloseTo(MASTER_LEVEL * 0.25 * sound.gains.nature);
    expect(sound.mixer).toEqual({ ...DEFAULT_MIXER, work: 0, voices: 0.5, master: 0.5 });
  });

  it('is silent everywhere when muted, and keeps the levels for when it comes back', async () => {
    const { sound, route } = rig();
    sound.setMuted(false);
    sound.gesture();
    await settle(sound);
    sound.setMixer({ animals: 0.6 });
    sound.setMuted(true);
    for (const file of ['work-chop', 'fire-crackle', 'fire-circle', 'children-park', 'farm-hens', 'nature-meadow']) expect(route(file)).toBe(0);
    expect(sound.mixer.animals).toBe(0.6);
    sound.setMuted(false);
    expect(route('farm-hens')).toBeCloseTo(MASTER_LEVEL * 0.36);
  });

  it('does not fetch a recording whose slider is all the way down until it is raised', async () => {
    const { sound, fetched } = rig();
    sound.setMixer({ children: 0 });
    sound.setMuted(false);
    sound.gesture();
    await settle(sound);
    expect(fetched('children-')).toBe(false);
    expect(fetched('work-chop')).toBe(true);
    sound.setMixer({ children: 0.2 });
    await settle(sound);
    expect(fetched('children-courtyard')).toBe(true);
  });

  it('ignores a damaged level', () => {
    const { sound } = rig();
    sound.setMixer({ fire: 0.3 });
    sound.setMixer({ fire: Number.NaN, work: 7 });
    expect(sound.mixer.fire).toBe(0.3);
    expect(sound.mixer.work).toBe(1);
  });
});

describe('mixer preferences', () => {
  it('an older install with no mixer stored starts full', () => {
    stored({ seed: 'fern-12', soundOn: true });
    expect(loadPrefs().mixer).toEqual(DEFAULT_MIXER);
  });

  it('keeps good stored levels and repairs damaged ones', () => {
    stored({ mixer: { master: 0.8, voices: 0.25, work: 'x', fire: 3 } });
    expect(loadPrefs().mixer).toEqual({ ...DEFAULT_MIXER, master: 0.8, voices: 0.25, fire: 1 });
  });

  it('never shares the default object with a loaded preference', () => {
    stored({});
    const p = loadPrefs();
    p.mixer.nature = 0;
    expect(DEFAULT_PREFS.mixer.nature).toBe(1);
    expect(DEFAULT_MIXER.nature).toBe(1);
  });
});
