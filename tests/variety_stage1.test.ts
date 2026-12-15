// Display variety and the soundscape. These read ids, stock and the calendar.
// They must not write a person, a speech line, or any hashed simulation state.
import { describe, expect, it } from 'vitest';
import { Soundscape, layerGains, sampleSound, zoomAttenuation } from '../src/audio/soundscape';
import { TICKS_PER_YEAR, DAY } from '../src/sim/constants';
import { hashUnit } from '../src/sim/rng';
import type { Items, Person, Stage, Traits, World } from '../src/sim/types';
import {
  attireOf,
  birdLift,
  coldBreath,
  extraRipple,
  homeTint,
  idleDelta,
  phraseSpeech,
  seasonAt,
  silhouetteOf,
  swayGain,
  terrainShift,
  treeSeasonAppearance,
  voicedLine,
  voiceOf,
  yardOffset,
  yardProps,
} from '../src/render/variety';

const day = (n: number) => n * DAY;

function beat(id: number, stage: Stage, energy: number, handsFree: boolean) {
  for (let t = 0; t <= 11; t += 0.02) {
    const delta = idleDelta(id, stage, t, energy, handsFree);
    if (delta) return delta;
  }
  return null;
}

function outside(id: number): number | null {
  for (let t = 0; t <= 11; t += 0.05) {
    if (idleDelta(id, 'adult', t, 80, true) == null) return t;
  }
  return null;
}

function bluntId(): number {
  for (let id = 1; id < 400; id++) {
    if (voiceOf(id, 'adult', { sociability: 0.45, caution: 0.5 } as Traits) === 'blunt') return id;
  }
  throw new Error('no blunt voice in the scanned ids');
}

interface GainLike {
  gain: { value: number; setTargetAtTime(value: number, time: number, constant: number): void };
  connect(dest: unknown): void;
}

function fakeAudio() {
  const calls = {
    created: 0,
    resume: 0,
    sources: [] as { buffer: { duration: number } | null; loop: boolean; starts: { when: number; offset: number }[] }[],
    gains: [] as GainLike[],
  };
  const factory = () => {
    calls.created++;
    const ctx = {
      state: 'suspended',
      currentTime: 0,
      destination: {},
      resume() {
        calls.resume++;
        ctx.state = 'running';
        return Promise.resolve();
      },
      createGain(): GainLike {
        const gain = { value: 0, setTargetAtTime(value: number) { gain.value = value; } };
        const node = { gain, connect() {} };
        calls.gains.push(node);
        return node;
      },
      decodeAudioData() { return Promise.resolve({ duration: 42 }); },
      createBufferSource() {
        const source = {
          buffer: null as { duration: number } | null,
          loop: false,
          starts: [] as { when: number; offset: number }[],
          connect() {},
          start(when = 0, offset = 0) { source.starts.push({ when, offset }); },
        };
        calls.sources.push(source);
        return source;
      },
    };
    return ctx;
  };
  return { calls, factory };
}

describe('silhouettes and attire', () => {
  it('keeps height and build in a narrow band and repeats an id', () => {
    const hairs = new Set<string>();
    let differed = false;
    const first = silhouetteOf(1, 'adult', 'f');
    for (let id = 1; id <= 40; id++) {
      const a = silhouetteOf(id, 'adult', id % 2 === 0 ? 'm' : 'f');
      const again = silhouetteOf(id, 'adult', id % 2 === 0 ? 'm' : 'f');
      expect(a).toEqual(again);
      expect(a.height).toBeGreaterThanOrEqual(0.972);
      expect(a.height).toBeLessThanOrEqual(1.028);
      expect(a.build).toBeGreaterThanOrEqual(0.94);
      expect(a.build).toBeLessThanOrEqual(1.06);
      hairs.add(a.hair);
      if (a.height !== first.height || a.build !== first.build || a.hair !== first.hair) differed = true;
    }
    expect(differed).toBe(true);
    expect(hairs.size).toBeGreaterThan(1);
  });

  it('gives children no beard and can give a man one', () => {
    let beard = false;
    for (let id = 1; id <= 80; id++) {
      expect(silhouetteOf(id, 'child', 'm').hair).not.toBe('beard');
      if (silhouetteOf(id, 'adult', 'm').hair === 'beard') beard = true;
    }
    expect(beard).toBe(true);
  });

  it('dresses a practiced maker and a cold adult, and leaves a child without an apron', () => {
    const child = attireOf({ id: 4, stage: 'child', skills: { craft: 1.7 }, trade: true, temp: 16, winter: 0 });
    expect(child.apron).toBe(false);
    expect(child.belt).toBe(false);
    const maker = attireOf({ id: 4, stage: 'adult', skills: { craft: 1.45 }, trade: false, temp: 16, winter: 0 });
    expect(maker.apron).toBe(true);
    expect(maker.belt).toBe(true);
    expect(maker.cloak).toBe(false);
    const cold = attireOf({ id: 4, stage: 'adult', skills: { craft: 0.8 }, trade: false, temp: 2, winter: 0 });
    expect(cold.apron).toBe(false);
    expect(cold.cloak).toBe(true);
    expect(cold.hood).toBe(true);
    const mild = attireOf({ id: 9, stage: 'adult', trade: true, temp: 7, winter: 0 });
    expect(mild.cloak).toBe(true);
    expect(mild.hood).toBe(false);
  });
});

describe('idle beats', () => {
  it('is still for most of the period and moves only inside the beat', () => {
    const quiet = outside(3);
    expect(quiet).not.toBeNull();
    expect(idleDelta(3, 'adult', quiet!, 80, true)).toBeNull();
    const moving = beat(3, 'adult', 80, true);
    expect(moving).not.toBeNull();
    expect(moving!.k).toBeGreaterThan(0);
    expect(moving!.k).toBeLessThanOrEqual(1);
  });

  it('lets a child hop, keeps a tired adult off that hop, and stills the hands when they are full', () => {
    let hopped = false;
    for (let id = 1; id <= 60 && !hopped; id++) {
      const delta = beat(id, 'child', 80, true);
      if (delta?.kind === 'hop') {
        hopped = true;
        expect(delta.foot).toBeGreaterThan(0);
      }
    }
    expect(hopped).toBe(true);
    for (let id = 1; id <= 30; id++) {
      const tired = beat(id, 'adult', 20, true);
      expect(tired).not.toBeNull();
      expect(tired!.kind).not.toBe('hop');
    }
    const full = beat(5, 'adult', 80, false);
    expect(full).not.toBeNull();
    expect(full!.hand).toBe(0);
    expect(full!.handL).toBe(0);
  });
});

describe('homes and seasons', () => {
  it('tints a building from its id and keeps the same tint', () => {
    expect(homeTint(12)).toEqual(homeTint(12));
    let differed = false;
    const base = homeTint(1);
    for (let id = 2; id <= 24; id++) {
      const tint = homeTint(id);
      if (tint.thatch !== base.thatch || tint.timber !== base.timber || tint.post !== base.post) differed = true;
    }
    expect(differed).toBe(true);
  });

  it('puts yard props only beside a home, and only from stock or a child', () => {
    const full: Items = { wood: 4, water: 1, berries: 2, hide: 1, toy: 1 } as Items;
    expect(yardProps('granary', full, ['child'])).toEqual([]);
    expect(yardProps('hut', {} as Items, [])).toEqual([]);
    expect(yardProps('hut', { wood: 2 } as Items, [])).toEqual(['firewood']);
    expect(yardProps('house', { jar: 1 } as Items, [])).toEqual(['jugs']);
    expect(yardProps('hut', { berries: 1, grain: 1 } as Items, [])).toEqual(['herbs']);
    expect(yardProps('lean_to', { leather: 1 } as Items, [])).toEqual(['hides']);
    expect(yardProps('hut', {} as Items, ['child'])).toEqual(['toy']);
    expect(yardProps('hut', full, ['child'])).toEqual(['firewood', 'jugs', 'herbs']);
    expect(yardOffset(0)).toEqual({ ox: 0.95, oy: -0.4 });
    expect(yardOffset(9)).toEqual(yardOffset(0));
  });

  it('shifts the year from spring flowers toward winter frost', () => {
    const spring = seasonAt(day(0));
    expect(spring.name).toBe('spring');
    expect(spring.blend).toBe(0);
    const late = seasonAt(day(2.85));
    expect(late.name).toBe('spring');
    expect(late.blend).toBeGreaterThan(0.5);
    expect(late.blend).toBeLessThan(1);
    const winter = terrainShift(day(8));
    expect(winter.name).toBe('winter');
    expect(winter.frost).toBeGreaterThan(0.2);
    expect(winter.leaves).toBe(false);
    expect(winter.butterflies).toBe(false);
    const early = terrainShift(day(0.2));
    expect(early.flower).toBe('#e07aa0');
    expect(early.butterflies).toBe(false);
    expect(terrainShift(day(2.85)).butterflies).toBe(true);
    expect(terrainShift(day(6.2)).leaves).toBe(true);
    expect(swayGain(day(4))).toBeGreaterThan(swayGain(day(9)));
  });

  it('lifts birds the same way each time and ripples a pond without a random draw', () => {
    expect(birdLift(2)).toEqual(birdLift(2));
    expect(birdLift(0).vx).toBeLessThan(0);
    expect(birdLift(1).vx).toBeGreaterThan(0);
    const ripple = extraRipple(3.2, 0.4);
    expect(ripple.ry).toBeCloseTo(ripple.rx * 0.42);
    expect(ripple.alpha).toBeGreaterThanOrEqual(0);
    expect(ripple.alpha).toBeLessThanOrEqual(0.35);
  });
});

describe('voiced speech', () => {
  it('keeps the simulation line and varies the display by voice', () => {
    const traits: Traits = { sociability: 0.8, caution: 0.2 } as Traits;
    const warm = phraseSpeech('hello', 3, 'adult', traits, 20);
    expect(warm.toLowerCase()).toContain('hello there');
    const child = phraseSpeech('hello', 3, 'child', traits, 0);
    expect(child.toLowerCase()).toContain('hi');
    const elder = phraseSpeech('hello', 3, 'elder', traits, 0);
    expect(elder.toLowerCase()).toContain('good day');
    const blunt = phraseSpeech('please come', bluntId(), 'adult', { sociability: 0.45, caution: 0.5 } as Traits, 0);
    expect(blunt.toLowerCase()).not.toContain('please');
    expect(phraseSpeech('Look out!', 8, 'adult', { sociability: 0.2, caution: 0.8 } as Traits, 0)).toBe('Look out.');
    expect(phraseSpeech('WATCH the gate', 2, 'child', undefined, 0)).toBe('WATCH the gate');
    const again = phraseSpeech('hello', 3, 'adult', traits, 20);
    expect(again).toBe(warm);
    expect(voiceOf(1, 'child')).toBe('child');
    expect(voiceOf(1, 'elder')).toBe('elder');
  });

  it('does not write the phrased line back onto the person', () => {
    const speech = { text: 'hello', tick: 1 };
    const person = {
      id: 7,
      birthTick: 0,
      speech,
      traits: { sociability: 0.8, caution: 0.2 },
      relations: {},
    } as unknown as Person;
    const world = {
      tick: 30 * TICKS_PER_YEAR,
      conversations: [],
      persons: [person],
    } as unknown as World;
    const line = voicedLine(world, person);
    expect(speech.text).toBe('hello');
    expect(line.toLowerCase()).toContain('hello');
    expect(line).not.toBe('');
    expect(hashUnit(7, 88, 1)).toBe(hashUnit(7, 88, 1));
  });
});

describe('soundscape', () => {
  it('starts muted and suspended, and a gesture while muted builds nothing', () => {
    const audio = fakeAudio();
    const bed = new Soundscape(audio.factory);
    expect(bed.muted).toBe(true);
    expect(bed.suspended).toBe(true);
    bed.gesture();
    expect(audio.calls.created).toBe(0);
    expect(audio.calls.resume).toBe(0);
  });

  it('waits for sound preference and a user gesture before creating the audio context', () => {
    const audio = fakeAudio();
    const bed = new Soundscape(audio.factory, async () => ({ duration: 42 }));
    bed.setMuted(false);
    expect(bed.muted).toBe(false);
    expect(bed.suspended).toBe(true);
    expect(audio.calls.created).toBe(0);
    bed.gesture();
    expect(audio.calls.created).toBe(1);
    expect(audio.calls.resume).toBe(1);
    expect(bed.suspended).toBe(false);
  });

  it('loads and loops its real recordings, without synthesised noise or oscillators, each only once it is to be heard', async () => {
    const audio = fakeAudio();
    const urls: string[] = [];
    const bed = new Soundscape(audio.factory, async (_ctx, url) => {
      urls.push(url);
      return { duration: 42 };
    });
    const flush = async () => {
      for (let i = 0; i < 12; i++) await Promise.resolve();
    };
    bed.setMuted(false);
    bed.gesture();
    await flush();

    // With nobody and nothing on screen only the two nature beds are fetched.
    expect(audio.calls.sources).toHaveLength(2);
    expect(urls).toHaveLength(2);

    bed.sync({
      light: 1, rain: 0, zoom: 2, visiblePeople: 6,
      farm: { chicken: 5, cow: 5, goat: 5 },
      work: { chop: 2, build: 2, stone: 2, smith: 2, dig: 2, hearth: 2 },
      fires: 1, fireside: 4, children: 4,
    });
    await flush();

    expect(audio.calls.sources).toHaveLength(20);
    expect(audio.calls.sources.every((source) => source.loop)).toBe(true);
    expect(audio.calls.sources.every((source) => source.starts.length === 1)).toBe(true);
    expect(urls).toHaveLength(20);
    expect(urls.some((url) => url.includes('nature-forest.mp3'))).toBe(true);
    expect(urls.some((url) => url.includes('nature-meadow.mp3'))).toBe(true);
    expect(urls.some((url) => url.includes('village-murmur-distant.mp3'))).toBe(true);
    expect(urls.some((url) => url.includes('village-hamlet.mp3'))).toBe(true);
    expect(urls.some((url) => url.includes('village-market.mp3'))).toBe(true);
    expect(urls.some((url) => url.includes('farm-hens.mp3'))).toBe(true);
    expect(urls.some((url) => url.includes('farm-rooster.mp3'))).toBe(true);
    expect(urls.some((url) => url.includes('farm-cow.mp3'))).toBe(true);
    expect(urls.some((url) => url.includes('farm-pasture.mp3'))).toBe(true);
    expect(urls.some((url) => url.includes('farm-goat.mp3'))).toBe(true);
    expect(urls.some((url) => url.includes('work-chop.mp3'))).toBe(true);
    expect(urls.some((url) => url.includes('work-hammer.mp3'))).toBe(true);
    expect(urls.some((url) => url.includes('work-stone.mp3'))).toBe(true);
    expect(urls.some((url) => url.includes('work-smith.mp3'))).toBe(true);
    expect(urls.some((url) => url.includes('work-dig.mp3'))).toBe(true);
    expect(urls.some((url) => url.includes('fire-crackle.mp3'))).toBe(true);
    expect(urls.some((url) => url.includes('fire-circle.mp3'))).toBe(true);
    expect(urls.some((url) => url.includes('children-courtyard.mp3'))).toBe(true);
    expect(urls.some((url) => url.includes('children-park.mp3'))).toBe(true);
    expect(urls.some((url) => url.includes('children-garden.mp3'))).toBe(true);
  });


  it('crossfades emphasis from nature at distance to village voices up close', () => {
    const far = layerGains({ light: 0.9, rain: 0, zoom: 0.35, visiblePeople: 0 }, false);
    const middle = layerGains({ light: 0.9, rain: 0, zoom: 1.5, visiblePeople: 2 }, false);
    const near = layerGains({ light: 0.9, rain: 0, zoom: 4, visiblePeople: 6 }, false);
    expect(far.nature).toBeGreaterThan(far.settlement);
    expect(near.settlement).toBeGreaterThan(near.nature);
    expect(far.nature).toBeGreaterThan(middle.nature);
    expect(middle.nature).toBeGreaterThan(near.nature);
    expect(middle.settlement).toBeGreaterThan(far.settlement);
    expect(near.settlement).toBeGreaterThan(middle.settlement);
  });

  it('keeps nature prominent with no visible people and only brings voices in for visible people', () => {
    const empty = layerGains({ light: 0.8, rain: 0, zoom: 4, visiblePeople: 0 }, false);
    const one = layerGains({ light: 0.8, rain: 0, zoom: 4, visiblePeople: 1 }, false);
    const group = layerGains({ light: 0.8, rain: 0, zoom: 4, visiblePeople: 6 }, false);
    expect(empty.settlement).toBe(0);
    expect(empty.nature).toBeGreaterThan(0.75);
    expect(one.settlement).toBe(0);
    const two = layerGains({ light: 0.8, rain: 0, zoom: 4, visiblePeople: 2 }, false);
    expect(two.settlement).toBeGreaterThan(0.3);
    expect(group.settlement).toBeGreaterThan(two.settlement);
    expect(group.nature).toBeLessThan(empty.nature);
  });

  it('keeps the natural bed softer in heavy rain and zeros everything while muted', () => {
    const dry = layerGains({ light: 0.9, rain: 0, zoom: 0.35, visiblePeople: 0 }, false);
    const wet = layerGains({ light: 0.9, rain: 1, zoom: 0.35, visiblePeople: 0 }, false);
    expect(wet.nature).toBeLessThan(dry.nature);
    expect(layerGains({ light: 1, rain: 0, zoom: 4, visiblePeople: 1 }, true)).toEqual({ nature: 0, settlement: 0 });
    expect(zoomAttenuation(2.2, 0)).toBeCloseTo(1);
    expect(zoomAttenuation(2.2, 28)).toBe(0);
    expect(zoomAttenuation(0.1, 0)).toBeCloseTo(0.35 / 2.2);
  });

  it('counts only living people inside the current viewport for settlement ambience', () => {
    const world = {
      light: 0.8, weather: { rain: 0 }, settings: { dynamics: 'authored', rulesVersion: 322 },
      persons: [
        { id: 1, alive: true, x: 0, y: 0 },
        { id: 2, alive: true, x: 1000, y: 1000 },
        { id: 3, alive: false, x: 0, y: 0 },
      ],
    } as unknown as World;
    const heard = sampleSound(world, { x: 0, y: 0, zoom: 1 }, { w: 800, h: 600 });
    expect(heard.visiblePeople).toBe(1);
  });

  it('reads daylight and rain from the world and never writes simulation state', () => {
    const world = {
      light: 0.8,
      weather: { rain: 0.1, wind: 0.3, temp: 11 },
      buildings: [{ type: 'fire', fuel: 2 }],
      sources: [{ type: 'fish_spot' }],
      fx: [{ type: 'walk' }, { type: 'chop' }],
      persons: [],
    } as unknown as World;
    const heard = sampleSound(world, { x: 0, y: 0, zoom: 1.5 }, { w: 800, h: 600 });
    expect(heard).toEqual({
      light: 0.8, rain: 0.1, zoom: 1.5, visiblePeople: 0,
      farm: { chicken: 0, cow: 0, goat: 0 },
      work: { chop: 0, build: 0, stone: 0, smith: 0, dig: 0, hearth: 0 },
      fires: 0, fireside: 0, children: 0,
    });
    expect(world.light).toBe(0.8);
    expect(world.weather.rain).toBe(0.1);
  });
});
