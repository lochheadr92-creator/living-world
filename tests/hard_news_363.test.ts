// Rules 363 (src/sim/hard_news.ts): a low or dry shore is told, and a dry spell, lean season or flood is noticed or heard of. STAGED.
import { afterEach, describe, expect, it } from 'vitest';
import { deserializeWorld, serializeWorld } from '../src/app/save';
import { parseIntervention } from '../scripts/lab/lab';
import { DAY } from '../src/sim/constants';
import { generateOptions } from '../src/sim/decision';
import { infoLine } from '../src/sim/dialogue';
import { SHORE_NEWS_HORIZON, setPoorSign, setSeasonNews, setShoreNews, tellTrouble } from '../src/sim/hard_news';
import { updateHardship } from '../src/sim/hardship';
import { putBelief } from '../src/sim/knowledge';
import { pickNews, tellBelief } from '../src/sim/news';
import type { Belief, Person, World } from '../src/sim/types';
import { rememberedDry } from '../src/sim/water_access';
import { addPerson, done, stage } from './helpers/kit';
import { waterScene } from './helpers/water';

afterEach(() => { setShoreNews(true); setSeasonNews(true); setPoorSign(true); });

const near = (p: Person, x: number, y: number): Belief =>
  Object.values(p.beliefs).filter((b) => b.kind === 'water').sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y))[0];

/** Ada has just found the small pond dry; Bo remembers it from an earlier look and does not know. */
function pond(version = 363) {
  const { w, p: ada, s } = waterScene(version);
  const bo = addPerson(s, 'Bo', 60.5, 44.5, { hunger: 100, thirst: 35, energy: 100 });
  w.tick += 3000;
  const known = near(ada, 42, 40);
  putBelief(bo, { ...known, seen: w.tick - 50, learned: w.tick - 50, src: 'seen', from: 0, waterSupply: 'wet' });
  putBelief(ada, { ...known, seen: w.tick, src: 'seen', from: 0, waterSupply: 'dry' });
  return { w, ada, bo, id: known.id };
}
const shores = (w: World, a: Person, b: Person) => pickNews(w, a, b, 2).filter((n) => n.kind === 'water');

describe('a dry shore is news', () => {
  it('is told from rules 363, keeps the date of the sighting, and the listener looks elsewhere', () => {
    const { w, ada, bo, id } = pond();
    const drink = () => generateOptions(w, bo, true, true).options.some((o) => o.key === `drink:${id}`);
    expect(drink()).toBe(true);
    const [b] = shores(w, ada, bo);
    expect(b.id).toBe(id);
    expect(infoLine(w, b, ada.id, bo.id)).toMatch(/dry|gone/);
    w.tick += 40;
    expect(tellBelief(w, ada, bo, b)).toBe(true);
    const heard = bo.beliefs[id];
    expect([heard.waterSupply, heard.src, heard.from, heard.origin, heard.hops]).toEqual(['dry', 'told', ada.id, ada.id, 1]);
    expect(heard.seen).toBe(w.tick - 40);
    expect(rememberedDry(w, heard)).toBe(true);
    expect(drink()).toBe(false);
    expect(shores(w, ada, bo)).toEqual([]); // not said twice to the same person
    const raw = serializeWorld(w);
    expect(serializeWorld(deserializeWorld(raw))).toBe(raw);
  });

  it('is not told below 363, with the switch off, or once it is half a day old', () => {
    const before = pond(362);
    expect(shores(before.w, before.ada, before.bo)).toEqual([]);
    const now = pond();
    setShoreNews(false);
    expect(shores(now.w, now.ada, now.bo)).toEqual([]);
    setShoreNews(true);
    expect(shores(now.w, now.ada, now.bo)).toHaveLength(1);
    now.w.tick += SHORE_NEWS_HORIZON;
    expect(shores(now.w, now.ada, now.bo)).toEqual([]);
  });

  it('never replaces a newer look of the listener’s own, and an ordinary wet shore is still no news', () => {
    const { w, ada, bo, id } = pond();
    const b = { ...ada.beliefs[id] };
    w.tick += 100;
    putBelief(bo, { ...bo.beliefs[id], seen: w.tick, waterSupply: 'wet' });
    expect(tellBelief(w, ada, bo, b)).toBe(false);
    expect(bo.beliefs[id].waterSupply).toBe('wet');
    putBelief(ada, { ...ada.beliefs[id], seen: w.tick, waterSupply: 'wet' });
    expect(shores(w, ada, bo)).toEqual([]);
  });
});

function land(version = 363) {
  const s = stage('hard-news'), w = s.w;
  w.settings = { ...w.settings, dynamics: 'rich', rulesVersion: version };
  const ada = addPerson(s, 'Ada', 40.5, 40.5), bo = addPerson(s, 'Bo', 44.5, 40.5);
  done(s);
  const feels = (p: Person, kind: string) => !!p.mood?.thoughts.some((t) => t.kind === kind);
  return { w, ada, bo, feels };
}
const bush = (seen: number): Belief => ({ id: 987654, kind: 'berry_bush', x: 40.5, y: 38.5, amount: 1, max: 5, seen, src: 'seen', from: 0, learned: seen });

describe('a hard season is noticed or heard of', () => {
  it('is felt by everyone at once below 363 and by nobody unasked from 363', () => {
    for (const version of [362, 363]) {
      const { w, ada, bo, feels } = land(version);
      let kind = '';
      for (let day = 2; day < 400 && !kind; day++) {
        w.tick = day * DAY + 5;
        updateHardship(w);
        kind = w.hardship?.kind ?? '';
      }
      expect(kind).not.toBe('');
      expect([feels(ada, kind), feels(bo, kind)]).toEqual(version === 362 ? [true, true] : [false, false]);
    }
  });

  it('reaches one who sees parched bushes, then one who is told, and only they feel the relief', () => {
    const { w, ada, bo, feels } = land();
    const since = 5 * DAY + 5;
    w.hardship = { kind: 'dry', since, until: since + 3 * DAY };
    const notice = () => { w.tick = Math.floor(w.tick / 60) * 60 + 71; updateHardship(w); };
    w.tick = since + DAY / 2;
    putBelief(ada, bush(since + 10)); // seen on the first morning: nothing shows yet
    notice();
    expect(feels(ada, 'dry')).toBe(false);
    putBelief(ada, bush(w.tick));
    notice();
    expect([feels(ada, 'dry'), feels(bo, 'dry')]).toEqual([true, false]);
    const cy = structuredClone(bo.mood);
    expect(tellTrouble(w, bo, ada)).toBeNull();
    expect(bo.mood).toEqual(cy);
    expect(tellTrouble(w, ada, bo)).toMatch(/dry/);
    expect(feels(bo, 'dry')).toBe(true);
    expect(tellTrouble(w, ada, bo)).toBeNull();
    bo.mood!.thoughts = [];
    w.tick = w.hardship.until;
    updateHardship(w);
    expect(w.hardship).toBeUndefined();
    expect([feels(ada, 'relief'), feels(bo, 'relief')]).toEqual([true, false]);
  });

  it('needs the thing seen to look poor from rules 367: a full bush teaches nothing, a bare one does', () => {
    const since = 5 * DAY + 5;
    const seen = (version: number, b: Partial<Belief>, kind: 'dry' | 'lean' = 'lean') => {
      const { w, ada, feels } = land(version);
      w.hardship = { kind, since, until: since + 3 * DAY };
      w.tick = Math.floor((since + DAY / 2) / 60) * 60 + 71;
      putBelief(ada, { ...bush(w.tick), ...b });
      updateHardship(w);
      return feels(ada, kind);
    };
    for (const kind of ['dry', 'lean'] as const) {
      expect(seen(367, { amount: 6, max: 6 }, kind)).toBe(false);
      expect(seen(367, { amount: 0, max: 6 }, kind)).toBe(true);
    }
    expect(seen(367, { amount: 2, max: 6 })).toBe(false);
    expect(seen(367, { amount: 1, max: 6 })).toBe(true);
    expect(seen(367, { kind: 'wild_grain', amount: 0, max: 8 })).toBe(true);
    // nothing a person remembers of a field says how the season treats it
    expect(seen(367, { kind: 'plot', state: 'growing', amount: 0, max: 0 })).toBe(false);
    // as before: below 367 and with the switch off
    expect(seen(366, { amount: 6, max: 6 })).toBe(true);
    setPoorSign(false);
    expect(seen(367, { amount: 6, max: 6 })).toBe(true);
  });

  it('has a removal arm for each part', () => {
    for (const arm of ['rich-no-shore-news', 'rich-no-season-news', 'rich-no-poor-sign']) expect(parseIntervention(arm).spec).toBe(arm);
  });
});
