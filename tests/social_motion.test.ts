// Presentation only. Posture variety and talk tones are read off the rig; nothing is written into the world.
import { describe, expect, it } from 'vitest';
import { TICKS_PER_YEAR } from '../src/sim/constants';
import type { Conversation, Person, World } from '../src/sim/types';
import { CharacterRenderer } from '../src/render/characters';
import { R, newRig, setBase } from '../src/render/rig';
import {
  BUCKET_SECONDS,
  applySocialMotion,
  biteLift,
  fireSeatOf,
  personPhase,
  rhythmNear,
  socialToneOf,
  talkPoseOf,
} from '../src/render/social_motion';

const TICK = 8000;

function folk(id: number, x: number, y: number, extra: Record<string, unknown> = {}): Person {
  return {
    id, ent: 'person', alive: true, x, y, px: x, py: y, pose: 'stand', heading: 0, pheading: 0,
    needs: { hunger: 80, thirst: 80, energy: 80, warmth: 50, safety: 80, social: 80 },
    mood: { level: 0, thoughts: [] }, relations: {}, commitments: [], inv: {},
    birthTick: TICK - 30 * TICKS_PER_YEAR, pregnantUntil: 0, wave: 0, hhId: 0,
    look: { skin: 1, hair: 1, hairStyle: 0, shirt: 1, pants: 1, hat: 0, build: 1 },
    ...extra,
  } as unknown as Person;
}

function worldOf(people: Person[], extra: Record<string, unknown> = {}): World {
  return {
    tick: TICK,
    persons: people,
    byId: new Map(people.map((p) => [p.id, p])),
    conversations: [],
    meals: [],
    buildings: [],
    occasions: [],
    households: [],
    settings: { dynamics: 'rich', rulesVersion: 314 },
    ...extra,
  } as unknown as World;
}

function rigAt(world: World, p: Person, anim: string, simT: number, conv?: Conversation) {
  const r = newRig();
  setBase(r);
  applySocialMotion(r, world, p, anim, simT, conv);
  return r;
}

function stubCanvas(): CanvasRenderingContext2D {
  const grad = { addColorStop(): void { /* stub */ } };
  return new Proxy({} as CanvasRenderingContext2D, {
    get(_t, prop) {
      if (prop === 'createLinearGradient' || prop === 'createRadialGradient') return () => grad;
      if (prop === 'canvas') return { width: 96, height: 96 };
      return () => undefined;
    },
    set: () => true,
  });
}

describe('fire-side posture', () => {
  it('gives the same moment different seats, and the next bucket a different one', () => {
    const people = [1, 2, 3, 4].map((id) => folk(id, id, 0));
    const w = worldOf(people);
    const now = people.map((p) => fireSeatOf(w, p, 1));
    expect(new Set(now).size).toBe(4);
    const later = people.map((p) => fireSeatOf(w, p, 1 + BUCKET_SECONDS));
    expect(later).not.toEqual(now);
    for (const id of [1, 2, 3, 4, 9]) expect(personPhase(id, 0)).not.toBeCloseTo(personPhase(id, 1));
  });

  it('draws those seats as different outlines, including a cold rub and a child fidget', () => {
    const adult = folk(4, 0, 0);
    const w = worldOf([adult]);
    const palms = rigAt(w, adult, 'fire_sit', 1);
    expect(fireSeatOf(w, adult, 1)).toBe('palms');
    expect(palms[R.LEAN]).toBeGreaterThan(0.1);
    expect(palms[R.HLU]).toBeGreaterThan(0.3);
    expect(palms[R.HRU]).toBeGreaterThan(0.3);

    const coldA = folk(2, 0, 0, { needs: { warmth: 20 } });
    const coldB = folk(4, 1, 0, { needs: { warmth: 20 } });
    const cold = worldOf([coldA, coldB]);
    expect(fireSeatOf(cold, coldA, 1)).toBe('rub');
    expect(fireSeatOf(cold, coldB, 1)).toBe('rub');
    const a = rigAt(cold, coldA, 'fire_sit', 1.2);
    const b = rigAt(cold, coldB, 'fire_sit', 1.2);
    expect(a[R.ELB]).toBeGreaterThan(0.05);
    expect(a[R.HLV]).not.toBeCloseTo(b[R.HLV]);

    const child = folk(3, 0, 0, { birthTick: TICK - 8 * TICKS_PER_YEAR, needs: { warmth: 80 } });
    const seat = fireSeatOf(worldOf([child]), child, 1);
    expect(seat === 'fidget' || seat === 'glance').toBe(true);
    if (seat === 'fidget') expect(rigAt(worldOf([child]), child, 'fire_sit', 1)[R.CROUCH]).toBeGreaterThan(4);
  });

  it('lets only the closest sitter poke the embers, and only in some buckets', () => {
    const near = folk(1, 0.4, 0.2);
    const far = folk(2, 4, 0.2);
    const fire = { ent: 'building', id: 9, type: 'fire', x: 0, y: 0, w: 1, h: 1, fuel: 4 };
    const w = worldOf([near, far], { buildings: [fire] });
    let poked = false;
    for (let bucket = 0; bucket < 40; bucket++) {
      const t = bucket * BUCKET_SECONDS + 0.2;
      if (fireSeatOf(w, near, t) === 'poke') {
        poked = true;
        expect(fireSeatOf(w, far, t)).not.toBe('poke');
        expect(rigAt(w, near, 'fire_sit', t)[R.HRU]).toBeGreaterThan(0.4);
        break;
      }
    }
    expect(poked).toBe(true);
  });

  it('staggers a shared bite, and sways when a song or a gathering is nearby', () => {
    const lifts = [1, 2, 3, 4, 5, 6].map((id) => biteLift(id, 0.4));
    expect(Math.max(...lifts) - Math.min(...lifts)).toBeGreaterThan(0.5);
    const a = folk(1, 1, 1, { activity: { kind: 'attend_meal', phase: 'work', data: {} } });
    const b = folk(2, 1.4, 1);
    const meal = worldOf([a, b]);
    const eatA = rigAt(meal, a, 'meal_eat', 0.4);
    const eatB = rigAt(meal, b, 'meal_eat', 0.4);
    expect(eatA[R.HRZ]).not.toBeCloseTo(eatB[R.HRZ]);

    const fire = { ent: 'building', id: 3, type: 'fire', x: 0, y: 0, w: 1, h: 1, fuel: 2, sung: TICK - 30 };
    const singing = worldOf([a], { buildings: [fire] });
    expect(rhythmNear(singing, a)).toBe(true);
    const quiet = rigAt(meal, a, 'fire_sit', 0.4);
    const swaying = rigAt(singing, a, 'fire_sit', 0.4);
    expect(swaying[R.BOB]).not.toBeCloseTo(quiet[R.BOB]);

    const gathered = worldOf([a], { occasions: [{ id: 1, status: 'gathering', x: 2, y: 2, kind: 'feast' }] });
    expect(rhythmNear(gathered, a)).toBe(true);
  });
});

describe('conversation tones', () => {
  function pair(purpose: Conversation['purpose'], extraA: Record<string, unknown> = {}, extraB: Record<string, unknown> = {}) {
    const a = folk(1, 0, 0, extraA);
    const b = folk(2, 1.2, 0, extraB);
    const conv = { id: 4, a: 1, b: 2, purpose } as Conversation;
    return { a, b, conv, w: worldOf([a, b], { conversations: [conv] }) };
  }

  it('reads warm, tense, teaching and comfort from the record', () => {
    const warm = pair('chat', { speech: { text: 'hello', until: TICK + 20, kind: 'happy' }, relations: { 2: { affinity: 30, favorWarmth: { until: TICK + 100, strength: 4 } } } });
    expect(socialToneOf(warm.w, warm.a, warm.conv)).toBe('warm');

    const tense = pair('chat', { relations: { 2: { affinity: -12, grievance: { weight: 40 } } } });
    expect(socialToneOf(tense.w, tense.a, tense.conv)).toBe('tense');
    const angry = pair('chat', { speech: { text: 'no', until: TICK + 10, kind: 'angry' } });
    expect(socialToneOf(angry.w, angry.a, angry.conv)).toBe('tense');

    const lesson = pair('teach_technique');
    expect(socialToneOf(lesson.w, lesson.a, lesson.conv)).toBe('teach');
    const news = pair('info', { speech: { text: 'the river is up', until: TICK + 40, kind: 'say' } });
    expect(socialToneOf(news.w, news.a, news.conv)).toBe('teach');

    const grief = pair('check_in', { lifeEvent: { kind: 'bereaved', until: TICK + 50 } });
    expect(socialToneOf(grief.w, grief.a, grief.conv)).toBe('comfort');
    const quietA = folk(1, 0, 0);
    const quietB = folk(2, 1, 0);
    expect(socialToneOf(worldOf([quietA, quietB]), quietA, undefined)).toBe('comfort');
  });

  it('poses the speaker and the listener differently in each tone', () => {
    const cases: { purpose: Conversation['purpose']; tone: 'warm' | 'tense' | 'teach' | 'comfort'; extra?: Record<string, unknown> }[] = [
      { purpose: 'chat', tone: 'warm', extra: { relations: { 2: { affinity: 24 } } } },
      { purpose: 'chat', tone: 'tense', extra: { relations: { 2: { affinity: -20, grievance: { weight: 30 } } } } },
      { purpose: 'learn_skill', tone: 'teach' },
      { purpose: 'check_in', tone: 'comfort', extra: { lifeEvent: { kind: 'bereaved', until: TICK + 80 } } },
    ];
    for (const c of cases) {
      const speaker = folk(1, 0, 0, { speech: { text: '…', until: TICK + 30, kind: c.tone === 'tense' ? 'angry' : 'say' }, ...c.extra });
      const listener = folk(2, 1, 0);
      const conv = { id: 1, a: 1, b: 2, purpose: c.purpose } as Conversation;
      const w = worldOf([speaker, listener], { conversations: [conv] });
      let posed = false;
      for (let step = 0; step < 80 && !posed; step++) {
        const t = step * 0.15;
        const said = talkPoseOf(w, speaker, conv, t);
        const heard = talkPoseOf(w, listener, conv, t);
        if (said.tone !== c.tone || heard.tone !== c.tone) continue;
        if (heard.role !== 'listener' || said.role !== 'speaker') continue;
        if (c.tone === 'teach' && heard.nod < 0.4) continue;
        if (c.tone === 'warm' && said.bob < 0.7) continue;
        posed = true;
        expect(said.spread).not.toBeCloseTo(heard.spread);
        expect(said.point).toBeGreaterThan(heard.point);
        if (c.tone === 'tense') expect(heard.lean).toBeLessThan(0);
        if (c.tone === 'tense') expect(said.elbows).toBeGreaterThan(0.1);
        if (c.tone === 'warm') expect(said.spread).toBeGreaterThan(0.15);
        if (c.tone === 'comfort') expect(Math.abs(said.bob)).toBeLessThan(0.2);
        if (c.tone === 'comfort') expect(said.elbows).toBeLessThan(0.05);
        const drawnS = rigAt(w, speaker, 'talk', t, conv);
        const drawnL = rigAt(w, listener, 'talk', t, conv);
        expect(drawnS[R.HRU]).not.toBeCloseTo(drawnL[R.HRU]);
        expect(drawnS[R.LEAN]).not.toBeCloseTo(drawnL[R.LEAN]);
      }
      expect(posed).toBe(true);
    }
  });
});

describe('a stub canvas', () => {
  it('draws a fire, a meal and a conversation without throwing', () => {
    const a = folk(1, 2, 2, {
      pose: 'stand',
      activity: { kind: 'wander', phase: 'work', data: { evening: 'fire' }, progress: 0, pprogress: 0, duration: 40 },
    });
    const b = folk(2, 3, 2.2, {
      pose: 'talk',
      convId: 1,
      speech: { text: 'come sit', until: TICK + 20, kind: 'happy' },
      activity: { kind: 'converse', phase: 'work', data: {}, progress: 0, pprogress: 0, duration: 40 },
    });
    const c = folk(3, 2.4, 2.6, {
      pose: 'eat',
      activity: { kind: 'attend_meal', phase: 'work', data: { eating: true }, progress: 4, pprogress: 3, duration: 20 },
    });
    const w = worldOf([a, b, c], {
      conversations: [{ id: 1, a: 2, b: 3, purpose: 'chat' } as Conversation],
      meals: [{ id: 5, host: 3, placeName: 'the fire', status: 'eating', x: 2, y: 2, arrived: [3], ate: [] }],
    });
    const view = new CharacterRenderer();
    const ctx = stubCanvas();
    expect(() => {
      view.updateAll(w, 1, 2);
      view.draw(ctx, w, a, 1, 2, { selected: false, hovered: false, night: 0 });
      view.draw(ctx, w, b, 1, 2, { selected: true, hovered: false, night: 0.2 });
      view.draw(ctx, w, c, 1, 2, { selected: false, hovered: true, night: 0 });
    }).not.toThrow();
  });
});
