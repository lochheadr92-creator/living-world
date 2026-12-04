// Spectator framing, stars and the settlement name. Presentation only. The worlds are staged.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_PREFS, loadPrefs, starToggle } from '../src/app/prefs';
import { newActivity } from '../src/sim/activities';
import { addEvent } from '../src/sim/events';
import type { Conversation, Occasion, WorldEvent } from '../src/sim/types';
import { starredOccasion } from '../src/ui/event_cards';
import { OPENING_WORK_SCORE, OPENING_ZOOM, batonFor, openingFrame, whoToWatch } from '../src/ui/director_live';
import { Director, STAR_STORY_BOOST, reelOf, starredStoryWeight, starredSubjectIds, storyWeight } from '../src/ui/director_model';
import { starMarkPositions } from '../src/render/overlays';
import { addPerson, building, done, stage } from './helpers/kit';

const stored = (value: unknown) => vi.stubGlobal('localStorage', { getItem: () => JSON.stringify(value), setItem: vi.fn() });

afterEach(() => {
  vi.unstubAllGlobals();
});

function village() {
  const s = stage('spectator-ui');
  const w = s.w;
  w.settings.dynamics = 'rich';
  const ada = addPerson(s, 'Ada', 10, 10, { age: 28, sex: 'f' });
  const ben = addPerson(s, 'Ben', 11, 10, { age: 30, sex: 'm' });
  const cal = addPerson(s, 'Cal', 12, 18, { age: 8, sex: 'm' });
  done(s);
  return { s, w, ada, ben, cal };
}

const talk = (w: ReturnType<typeof village>['w'], a: number, b: number): void => {
  w.conversations = [{ id: 7, a, b, purpose: 'chat', start: w.tick, phase: 0, nextAt: w.tick, end: 0, requestId: 0, data: {} } as Conversation];
};

describe('settlement name and stars stay in preferences', () => {
  it('drops damaged stars, keeps three, and trims the name', () => {
    stored({
      settlementName: '  Fern Glen  ',
      starredPeople: [1, 1, 0, -3, 1.5, 2],
      starredHouseholds: [3, 4, 5],
    });
    const p = loadPrefs();
    expect(p.settlementName).toBe('Fern Glen');
    expect(p.starredPeople).toEqual([1, 2]);
    expect(p.starredHouseholds).toEqual([3]);
    stored({ settlementName: 'x'.repeat(50) });
    expect(loadPrefs().settlementName).toHaveLength(40);
    stored({ settlementName: '   ' });
    expect(loadPrefs().settlementName).toBe('');
  });

  it('refuses a fourth star and lets one go', () => {
    const p = { ...DEFAULT_PREFS, overlays: { ...DEFAULT_PREFS.overlays }, starredPeople: [] as number[], starredHouseholds: [] as number[] };
    expect(starToggle(p, 'person', 4)).toMatchObject({ starred: true, changed: true, full: false });
    expect(starToggle(p, 'household', 8)).toMatchObject({ starred: true, changed: true });
    expect(starToggle(p, 'person', 5)).toMatchObject({ starred: true, changed: true });
    expect(starToggle(p, 'person', 6)).toEqual({ starred: false, changed: false, full: true });
    expect(p.starredPeople).toEqual([4, 5]);
    expect(starToggle(p, 'person', 4)).toMatchObject({ starred: false, changed: true, full: false });
    expect(starToggle(p, 'household', 9).starred).toBe(true);
  });
});

describe('a new world opens on someone, not the wide camp', () => {
  it('prefers a conversation, then work, and stands down after the first tick', () => {
    const { w, ada, ben, cal } = village();
    w.tick = 0;
    ada.x = w.camp.x + 30;
    ada.y = w.camp.y;
    ben.x = ada.x + 1;
    ben.y = ada.y;
    cal.x = ada.x + 20;
    cal.y = ada.y;
    talk(w, ada.id, ben.id);
    const frame = openingFrame(w);
    expect(frame).not.toBeNull();
    expect(frame!.zoom).toBe(OPENING_ZOOM);
    expect(frame!.subjectId).toBe(ada.id);
    expect(Math.hypot(frame!.x - w.camp.x, frame!.y - w.camp.y)).toBeGreaterThan(10);

    w.conversations = [];
    ada.activity = newActivity(w, ada, { kind: 'tree_work', label: 'Felling', goal: 'wood', here: true });
    ben.x = ada.x + 20;
    const work = openingFrame(w);
    expect(work!.subjectId).toBe(ada.id);
    expect(OPENING_WORK_SCORE).toBe(11);

    const chips = whoToWatch(w, 3);
    const ids = chips.map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.length).toBeGreaterThanOrEqual(2);
    expect(ids.length).toBeLessThanOrEqual(3);
    expect(ids).toContain(ada.id);

    w.tick = 2;
    expect(openingFrame(w)).toBeNull();
  });
});

describe('starred moments and the next of the line', () => {
  it('boosts only events about a starred person, and an empty list weighs as before', () => {
    const { s, w, ada, ben, cal } = village();
    const ev = (text: string, ids: number[]): WorldEvent => {
      addEvent(w, 'social', text, ids, ada.x, ada.y);
      return w.events[w.events.length - 1];
    };
    const welcome = ev('Ada welcomed the newcomer Ben.', [ada.id]);
    expect(storyWeight(welcome)).toBe(40);
    expect(starredStoryWeight(welcome, [])).toBe(40);
    expect(starredStoryWeight(welcome, [ben.id])).toBe(40);
    expect(starredStoryWeight(welcome, [ada.id])).toBe(40 + STAR_STORY_BOOST);

    const death = (() => {
      addEvent(w, 'life', 'Ben died peacefully of old age, aged 71.', [ben.id], ada.x, ada.y);
      return w.events[w.events.length - 1];
    })();
    expect(reelOf(w).some((e) => e.id === welcome.id)).toBe(false);
    const lifted = reelOf(w, [ada.id]);
    expect(lifted[0]?.id).toBe(welcome.id);
    expect(lifted.some((e) => e.id === death.id)).toBe(true);

    const d = new Director(() => []);
    d.step(w, 0);
    d.setStars([ada.id]);
    const later = ev('Ada welcomed the newcomer Cal.', [ada.id]);
    d.step(w, 1);
    const queued = d.waiting().find((q) => q.ev.id === later.id);
    const shown = d.shot?.ev?.id === later.id ? d.shot : null;
    expect(queued ?? shown).toBeTruthy();
    expect((queued ?? shown)!.weight).toBe(40 + STAR_STORY_BOOST);

    const hh = w.households.find((h) => h.id === ada.hhId)!;
    hh.members = [ada.id, ben.id];
    expect(starredSubjectIds(w, [], [hh.id])).toEqual(expect.arrayContaining([ada.id, ben.id]));

    cal.parents = [ada.id];
    ada.alive = false;
    ben.apprentice = { master: ada.id, key: 'build', since: 0, practised: 0 };
    expect(batonFor(w, ada.id)).toEqual({ id: cal.id, how: 'child', name: 'Cal' });
    cal.alive = false;
    expect(batonFor(w, ada.id)).toEqual({ id: ben.id, how: 'apprentice', name: 'Ben' });

    const home = building(s, 'lean_to', 12, 18, ada.hhId);
    hh.homeId = home.id;
    const marks = starMarkPositions(w, new Set([ben.id]), new Set([hh.id]));
    expect(marks).toContainEqual({ kind: 'person', id: ben.id, x: ben.x, y: ben.y, w: 1, h: 1 });
    expect(marks).toContainEqual({ kind: 'home', id: hh.id, x: home.x, y: home.y, w: home.w, h: home.h });

    w.occasions = [{ id: 3, kind: 'feast', status: 'gathering', x: 4, y: 4, about: [ada.id], placeName: 'the fire', called: 0 } as Occasion];
    expect(starredOccasion(w, { occasionId: 3 }, [ada.id], [])).toBe(true);
    expect(starredOccasion(w, { occasionId: 3 }, [], [])).toBe(false);
    expect(starredOccasion(w, { occasionId: 3 }, [cal.id], [])).toBe(false);
  });
});
