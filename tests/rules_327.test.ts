// Rules 327: learned personal preferences (src/sim/rules_327.ts, docs/PREFERENCES_327.md).
// Scenes here are STAGED (tests/helpers/kit.ts) unless a test says it runs an ordinary seeded world.
import { deepHash } from './helpers/golden';
import { describe, expect, it } from 'vitest';
import { addPerson, done, stage } from './helpers/kit';
import { deserializeWorld, serializeWorld } from '../src/app/save';
import { DAY } from '../src/sim/constants';
import { conservationReport } from '../src/sim/economy';
import { createWorld } from '../src/sim/factory';
import { think } from '../src/sim/mood';
import { currentWorldSettings } from '../src/sim/profiles';
import { relOf } from '../src/sim/relations';
import { hashWorld, stepWorld } from '../src/sim/world';
import { newActivity, endActivity, startActivity } from '../src/sim/activities';
import { makeSource } from '../src/sim/sources';
import { observe } from '../src/sim/knowledge';
import { generateOptions, rankOptions } from '../src/sim/decision';
import {
  APPRAISALS_MAX, CAUSES_KEPT, CREDITED_MAX, PREF_NUDGE_MAX, PREF_REACH, appraiseEnd, areaOfOption, creditPreference,
  describePreferences, pullOf, setPreferences, tiltPreferences, validatePreferences, withoutAppraisal,
} from '../src/sim/rules_327';
import type { Ctx, Option } from '../src/sim/optutil';
import type { Person, World } from '../src/sim/types';

function setup(v = 327) {
  const s = stage('rules-327');
  const w = s.w;
  w.settings.rulesVersion = v;
  w.settings.dynamics = 'rich';
  const p = addPerson(s, 'Jo', 40, 40, { age: 29, traits: { sociability: 0.5, diligence: 0.5, curiosity: 0.5, generosity: 0.5, caution: 0.5 } });
  const q = addPerson(s, 'May', 42, 40, { age: 31, traits: { sociability: 0.5, diligence: 0.5, curiosity: 0.5, generosity: 0.5, caution: 0.5 } });
  done(s);
  for (const x of [p, q]) for (const k of Object.keys(x.needs) as (keyof Person['needs'])[]) x.needs[k] = 90;
  w.tick = DAY;
  return { s, w, p, q };
}
const fakeCtx = (w: World, p: Person, o: Partial<Ctx> = {}): Ctx =>
  ({ world: w, p, criticals: [], dangers: [], drives: { hunger: 0, thirst: 0, energy: 0, warmth: 0, safety: 0, social: 0 }, ...o }) as unknown as Ctx;
const opt = (kind: Option['kind'], key: string, targetId = 0): Option =>
  ({ kind, key, label: key, goal: '', need: null, util: 10, parts: [], eta: 50, targetId }) as Option;
/** n outcomes in music, as songs at the fire (the existing 'sang' thought) */
/** one finished turn at the woodpile (no thought is written when it ends) */
const chop = (w: World, p: Person, id: number) => {
  const a = newActivity(w, p, { kind: 'gather', label: 'cut wood', goal: '', need: null, targetId: id, tx: p.x + 1, ty: p.y, utility: 5, data: { stype: 'tree' } });
  startActivity(w, p, a); w.tick += 30; endActivity(w, p, 'success', 'done');
};
const sing = (w: World, p: Person, n: number) => { for (let i = 0; i < n; i++) { w.tick += 10; think(w, p, 'sang', 3, DAY / 2, 'sang at the fire'); } };

describe('activation and eligibility', () => {
  it('turns a thought whose cause names an area into one appraisal record, credited once', () => {
    const { w, p } = setup();
    sing(w, p, 1);
    expect(p.taste!.apps).toHaveLength(1);
    expect(p.taste!.apps[0]).toMatchObject({ area: 'music', cat: 'company', src: 'did' });
    expect(p.taste!.areas.music!.v).toBeGreaterThan(0);
    expect(p.taste!.credited.pref).toEqual([p.taste!.apps[0].id]);
  });
  it('creates nothing below 327, in an authored world, or with the switch thrown', () => {
    for (const v of [326]) { const { w, p } = setup(v); sing(w, p, 3); expect(p.taste).toBeUndefined(); }
    { const { w, p } = setup(); w.settings.dynamics = 'authored'; sing(w, p, 3); expect(p.taste).toBeUndefined(); }
    { const { w, p } = setup(); setPreferences(false); try { sing(w, p, 3); expect(p.taste).toBeUndefined(); } finally { setPreferences(true); } }
  });
  it('ignores thoughts that name no area, and an activity-bound lift with no activity', () => {
    const { w, p } = setup();
    think(w, p, 'lift:comfort:bed', 3, DAY, 'slept well');
    think(w, p, 'lift:home:settled', 4, DAY, 'settled');
    think(w, p, 'hungry', -5, DAY, 'hungry');
    think(w, p, 'lift:pride:item', 2, DAY, 'made a thing'); // no activity: the cause cannot be placed in an area
    expect(p.taste).toBeUndefined();
  });
  it('earns nothing for selecting or starting an activity', () => {
    const { w, p } = setup();
    const a = newActivity(w, p, { kind: 'wander', label: 'stroll', goal: '', need: null, targetId: 0, tx: p.x, ty: p.y, utility: 5, data: { optKey: 'play:skip' } });
    startActivity(w, p, a);
    expect(p.taste).toBeUndefined();
  });
  it('a first finish in an area is a small success, a later plain finish is not', () => {
    const { w, p } = setup();
    const tree = makeSource(w, 'tree', p.x + 1, p.y, 50);
    observe(w, p, tree);
    for (let i = 0; i < 3; i++) chop(w, p, tree.id);
    expect(p.taste!.apps.filter(x => x.area === 'wood').map(x => x.cause)).toEqual(['first:wood']);
    expect(p.taste!.areas.wood!.e).toBeGreaterThan(2); // exposure grew with each finish: fatigue, not enjoyment
  });
});

describe('local knowledge, bounds and once-per-consumer', () => {
  it('learns only from the person’s own outcomes', () => {
    const { w, p, q } = setup();
    sing(w, q, 4);
    expect(p.taste).toBeUndefined();
    expect(q.taste!.areas.music!.v).toBeGreaterThan(0);
  });
  it('keeps every store bounded and evicts the oldest deterministically', () => {
    const run = () => {
      const { w, p } = setup();
      for (let i = 0; i < 60; i++) { w.tick += 5; think(w, p, i % 2 ? 'sang' : 'quiet', 3, DAY / 2, 'outcome ' + i); }
      return p.taste!;
    };
    const t = run(), u = run();
    expect(t.apps.length).toBeLessThanOrEqual(APPRAISALS_MAX);
    expect(t.credited.pref.length).toBeLessThanOrEqual(CREDITED_MAX);
    expect(t.areas.music!.causes.length).toBeLessThanOrEqual(CAUSES_KEPT);
    expect(t.apps.at(-1)!.id).toBe(60);
    expect(t.credited.pref[0]).toBe(60 - CREDITED_MAX + 1);
    expect(Math.abs(t.areas.music!.v)).toBeLessThanOrEqual(100);
    expect(JSON.stringify(t)).toBe(JSON.stringify(u));
  });
  it('credits an appraisal id at most once', () => {
    const { w, p } = setup();
    sing(w, p, 1);
    const app = p.taste!.apps[0], v = p.taste!.areas.music!.v;
    expect(creditPreference(w, p, app, 'again')).toBe(false);
    expect(p.taste!.areas.music!.v).toBe(v);
  });
  it('creates no appraisal inside withoutAppraisal (recall, anticipation and adaptation cannot feed back)', () => {
    const { w, p } = setup();
    withoutAppraisal(() => sing(w, p, 3));
    expect(p.taste).toBeUndefined();
  });
});

describe('gradual learning, decay and fatigue', () => {
  it('needs repeated evidence for a strong pull, and one failure is never a strong dislike', () => {
    const { w, p } = setup();
    sing(w, p, 1);
    expect(pullOf(w, p, 'music')!.pull).toBeLessThan(PREF_NUDGE_MAX / 4);
    sing(w, p, 6);
    expect(pullOf(w, p, 'music')!.pull).toBeGreaterThan(pullOf(w, p, 'music')!.v / 100 * PREF_NUDGE_MAX * 0.99);
    const a = newActivity(w, p, { kind: 'build', label: 'build', goal: '', need: null, targetId: 0, tx: p.x, ty: p.y, utility: 5, data: {} });
    appraiseEnd(w, p, a, 'failed', 'fell through');
    const pull = pullOf(w, p, 'build');
    if (pull) expect(pull.pull).toBeGreaterThan(-1);
  });
  it('fades old evidence over days', () => {
    const { w, p } = setup();
    sing(w, p, 6);
    const now = pullOf(w, p, 'music')!.v;
    w.tick += 20 * DAY;
    expect(pullOf(w, p, 'music')!.v).toBeLessThan(now * 0.6);
  });
  it('recent completions in a liked area cancel its pull for a while, without changing the stored liking, and it recovers', () => {
    const { w, p } = setup();
    const tree = makeSource(w, 'tree', p.x + 1, p.y, 50);
    observe(w, p, tree);
    p.taste = { seq: 0, areas: { wood: { v: 60, n: 10, at: w.tick, e: 0, et: w.tick, fails: [], causes: [{ id: 1, tick: w.tick, w: 15, why: 'staged' }] } }, apps: [], credited: { pref: [1] }, done: ['wood'] };
    const liked = pullOf(w, p, 'wood')!;
    for (let i = 0; i < 7; i++) chop(w, p, tree.id);
    const tired = pullOf(w, p, 'wood')!;
    expect(tired.fatigue).toBe(1);
    expect(tired.pull).toBe(0);
    expect(tired.v).toBeCloseTo(liked.v, 0);
    expect(describePreferences(w, p).some(l => l.startsWith('Recently had enough of cutting wood'))).toBe(true);
    w.tick += 3 * DAY;
    expect(pullOf(w, p, 'wood')!.pull).toBeGreaterThan(0);
    expect(describePreferences(w, p).some(l => l.startsWith('Recently had enough of'))).toBe(false);
  });
});

describe('personality and divergence', () => {
  it('the same outcome is felt more by the more sociable', () => {
    const { w, p, q } = setup();
    p.traits.sociability = 0.9; q.traits.sociability = 0.1;
    sing(w, p, 2); sing(w, q, 2);
    expect(p.taste!.areas.music!.v).toBeGreaterThan(q.taste!.areas.music!.v);
  });
  it('two initially identical inhabitants develop different preferences through different experiences', () => {
    const { w, p, q } = setup();
    expect(p.traits).toEqual(q.traits);
    sing(w, p, 5);
    for (let i = 0; i < 5; i++) { w.tick += 10; think(w, q, 'argued:' + p.id, -8, DAY, 'argued'); think(w, q, 'quiet', 6, DAY / 2, 'time alone'); }
    expect(pullOf(w, p, 'music')!.v).toBeGreaterThan(20);
    expect(p.taste!.areas.solitude).toBeUndefined();
    expect(pullOf(w, q, 'socialising')!.v).toBeLessThan(-20);
    expect(pullOf(w, q, 'solitude')!.v).toBeGreaterThan(20);
  });
});

describe('ranking: bounded, discretionary only, never over survival or reach', () => {
  it('moves a liked area’s option by at most the bound, with its reason', () => {
    const { w, p } = setup();
    sing(w, p, 2); for (let i = 0; i < 8; i++) { w.tick += 10; think(w, p, 'quiet', 8, DAY / 2, 'quiet'); }
    const scored = [{ o: opt('alone', 'alone'), s: 10 }, { o: opt('gather', 'g'), s: 10 }];
    tiltPreferences(fakeCtx(w, p), scored);
    expect(scored[0].s).toBeGreaterThan(10);
    expect(scored[0].s - 10).toBeLessThanOrEqual(PREF_NUDGE_MAX);
    expect(scored[0].o.preferenceReason).toMatch(/enjoy time alone/);
  });
  it('does nothing when a need presses, danger is near, or for survival options', () => {
    const { w, p } = setup();
    for (let i = 0; i < 8; i++) { w.tick += 10; think(w, p, 'quiet', 8, DAY / 2, 'quiet'); }
    for (const c of [{ criticals: ['thirst'] }, { dangers: [{}] }, { drives: { hunger: 50, thirst: 0, energy: 0, warmth: 0, safety: 0, social: 0 } }] as Partial<Ctx>[]) {
      const scored = [{ o: opt('alone', 'alone'), s: 10 }];
      tiltPreferences(fakeCtx(w, p, c), scored);
      expect(scored[0].s).toBe(10);
    }
    expect(areaOfOption(p, opt('eat', 'eat'))).toBeNull();
    // the best option is already relief (warming up): the taste does not argue with it, even below the pressing level
    const relief = [{ o: opt('warm', 'warm'), s: 12 }, { o: opt('alone', 'alone'), s: 10 }];
    tiltPreferences(fakeCtx(w, p), relief);
    expect(relief.map(x => x.s)).toEqual([12, 10]);
    // nor with the work that provides for a bodily need (feeding the hearth)
    const hearth = [{ o: { ...opt('fuel_fire', 'hearth_fuel:1'), need: 'warmth' } as Option, s: 12 }, { o: opt('alone', 'alone'), s: 10 }];
    tiltPreferences(fakeCtx(w, p), hearth);
    expect(hearth.map(x => x.s)).toEqual([12, 10]);
    expect(areaOfOption(p, opt('drink', 'drink'))).toBeNull();
  });
  it('gives no positive pull toward a known target further than a stroll', () => {
    const { s, w, p } = setup();
    const far = makeSource(w, 'fish_spot', p.x + PREF_REACH + 6, p.y, 5), near = makeSource(w, 'fish_spot', p.x + 4, p.y, 5);
    observe(w, p, far); observe(w, p, near);
    void s;
    p.taste = { seq: 0, areas: { fish: { v: 80, n: 10, at: w.tick, e: 0, et: w.tick, fails: [], causes: [] } }, apps: [], credited: { pref: [] }, done: [] };
    const scored = [{ o: opt('gather', 'far', far.id), s: 10 }, { o: opt('gather', 'near', near.id), s: 10 }];
    tiltPreferences(fakeCtx(w, p), scored);
    expect(scored[0].s).toBe(10);
    expect(scored[1].s).toBeGreaterThan(10);
  });
  it('a real decision: a learned liking changes the first of the same legal candidates, and hunger overrides it (staged)', () => {
    const { w, p } = setup();
    const ctx0 = generateOptions(w, p, true, true);
    const ranked0 = rankOptions(ctx0);
    const alt = ranked0.find((o, i) => i > 0 && areaOfOption(p, o) && Math.abs(o.util - ranked0[0].util) < PREF_NUDGE_MAX);
    expect(alt).toBeDefined();
    if (!alt) return;
    const area = areaOfOption(p, alt)!;
    p.taste = { seq: 0, areas: { [area]: { v: 100, n: 10, at: w.tick, e: 0, et: w.tick, fails: [], causes: [{ id: 1, tick: w.tick, w: 15, why: 'staged' }] } }, apps: [], credited: { pref: [1] }, done: [] };
    const ranked1 = rankOptions(generateOptions(w, p, true, true));
    setPreferences(false);
    const ranked2 = rankOptions(generateOptions(w, p, true, true));
    setPreferences(true);
    expect(ranked2[0].key).toBe(ranked0[0].key);
    expect(ranked1[0].key === ranked0[0].key || areaOfOption(p, ranked1[0]) === area).toBe(true);
    // a pressing need: the ranking is exactly what it would be with no preferences at all
    p.needs.thirst = 5;
    const ctxCrit = generateOptions(w, p, true, true);
    expect(ctxCrit.criticals.length).toBeGreaterThan(0);
    const withPref = rankOptions(ctxCrit).map(o => o.key);
    setPreferences(false);
    const withoutPref = rankOptions(generateOptions(w, p, true, true)).map(o => o.key);
    setPreferences(true);
    expect(withPref).toEqual(withoutPref);
  });
});

describe('explanations, save and replay', () => {
  it('every inspector line names saved appraisal ids', () => {
    const { w, p, q } = setup();
    sing(w, p, 6);
    for (let i = 0; i < 4; i++) { w.tick += 10; think(w, p, 'argued:' + q.id, -10, DAY, 'argued with May'); }
    const lines = describePreferences(w, p);
    expect(lines.length).toBeGreaterThan(0);
    const ids = new Set(Object.values(p.taste!.areas).flatMap(a => a!.causes.map(c => c.id)));
    for (const l of lines) {
      if (l.startsWith('Recently had enough')) continue;
      const named = [...l.matchAll(/#(\d+)/g)].map(m => Number(m[1]));
      expect(named.length).toBeGreaterThan(0);
      for (const id of named) expect(ids.has(id)).toBe(true);
    }
  });
  it('saves, loads and validates; refuses preferences below 327', () => {
    const { w, p } = setup();
    sing(w, p, 3);
    const back = deserializeWorld(serializeWorld(w));
    expect((back.byId.get(p.id) as Person).taste).toEqual(p.taste);
    expect(deepHash(back)).toBe(deepHash(w));
    w.settings.rulesVersion = 326;
    expect(() => validatePreferences(w)).toThrow();
    w.settings.rulesVersion = 327;
    p.taste!.apps = Array.from({ length: APPRAISALS_MAX + 1 }, () => p.taste!.apps[0]);
    expect(() => validatePreferences(w)).toThrow();
  });
  it('an ordinary 327 world replays exactly, continues across a save, and keeps its ledger', () => {
    const run = () => { const w = createWorld({ ...currentWorldSettings('normal', 'pref-327', { immigration: true }), rulesVersion: 327 }); while (w.tick < 1500) stepWorld(w); return w; };
    const a = run(), b = run();
    expect(deepHash(a)).toBe(deepHash(b));
    const back = deserializeWorld(serializeWorld(a));
    for (let i = 0; i < 200; i++) { stepWorld(a); stepWorld(back); }
    expect(serializeWorld(back)).toBe(serializeWorld(a));
    expect(conservationReport(a).ok).toBe(true);
    expect(a.persons.some(p => p.taste)).toBe(true);
  }, 120000);
  it('a 326 world never carries preferences', () => {
    const w = createWorld({ ...currentWorldSettings('normal', 'pref-326', { immigration: true }), rulesVersion: 326 });
    while (w.tick < 1200) stepWorld(w);
    expect(w.persons.some(p => p.taste)).toBe(false);
  }, 120000);
});

it('friendship at work: finishing work beside a friend in sight is company for that area', () => {
  const { w, p, q } = setup();
  relOf(p, q.id).affinity = 60;
  p.taste = { seq: 0, areas: {}, apps: [], credited: { pref: [] }, done: ['wood'] };
  p.seen = [{ id: q.id, ent: 'person', x: q.x, y: q.y, work: 'wood' } as Person['seen'][number]];
  const tree = makeSource(w, 'tree', p.x + 1, p.y, 5);
  observe(w, p, tree);
  const a = newActivity(w, p, { kind: 'gather', label: 'cut wood', goal: '', need: null, targetId: tree.id, tx: tree.x, ty: tree.y, utility: 5, data: { stype: 'tree' } });
  startActivity(w, p, a);
  endActivity(w, p, 'success', 'done');
  expect(p.taste!.apps.map(x => [x.area, x.cat])).toEqual([['wood', 'company']]);
});
