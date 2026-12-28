// Rules 329: anticipation (src/sim/rules_329.ts, docs/ANTICIPATION_329.md). Scenes are STAGED unless a test says otherwise.
import { deepHash } from './helpers/golden';
import { describe, expect, it } from 'vitest';
import { addPerson, building, done, learn, stage } from './helpers/kit';
import { deserializeWorld, serializeWorld } from '../src/app/save';
import { DAY } from '../src/sim/constants';
import { createWorld } from '../src/sim/factory';
import { currentWorldSettings } from '../src/sim/profiles';
import { hashWorld, stepWorld } from '../src/sim/world';
import { ATTEND_PULL, LOOKING_MAX, anticipationTick, describeAnticipation, setAnticipation, tiltAnticipation, validateAnticipation } from '../src/sim/rules_329';
import type { KnownGathering } from '../src/sim/gathering_knowledge';
import type { Ctx, Option } from '../src/sim/optutil';
import type { Occasion, Person, World } from '../src/sim/types';

function setup(v = 329) {
  const s = stage('rules-329');
  const w = s.w;
  w.settings.rulesVersion = v;
  w.settings.dynamics = 'rich';
  const t = { sociability: 0.5, diligence: 0.5, curiosity: 0.5, generosity: 0.5, caution: 0.5 };
  const p = addPerson(s, 'Jo', 40, 40, { age: 29, traits: t }), q = addPerson(s, 'May', 41, 40, { age: 31, traits: { ...t } });
  done(s);
  for (const x of [p, q]) for (const k of Object.keys(x.needs) as (keyof Person['needs'])[]) x.needs[k] = 90;
  w.tick = 2 * DAY;
  const o = { id: 77, kind: 'feast', placeId: 1, x: 44, y: 40, at: w.tick + 600, until: w.tick + 1200, attended: [], about: [], status: 'called' } as unknown as Occasion;
  w.occasions = [o];
  return { s, w, p, q, o };
}
const told = (w: World, p: Person, o: Occasion, via: number): void => {
  const e: KnownGathering = { id: o.id, kind: o.kind, placeId: o.placeId, x: o.x, y: o.y, at: o.at, until: o.until, learned: w.tick, route: 'told', via };
  p.knownGatherings = [...(p.knownGatherings ?? []), e];
};
const fakeCtx = (w: World, p: Person, o: Partial<Ctx> = {}): Ctx =>
  ({ world: w, p, criticals: [], dangers: [], drives: { hunger: 0, thirst: 0, energy: 0, warmth: 0, safety: 0, social: 0 }, ...o }) as unknown as Ctx;
const attend = (id: number): Option => ({ kind: 'attend', key: `attend:${id}`, label: 'go', goal: '', need: 'social', util: 10, parts: [], eta: 40, targetId: 1 }) as Option;

describe('who anticipates', () => {
  it('two matched inhabitants: only the one told of the gathering looks forward to it', () => {
    const { w, p, q, o } = setup();
    told(w, p, o, q.id);
    anticipationTick(w, p); anticipationTick(w, q);
    expect(p.looking).toHaveLength(1);
    expect(p.looking![0]).toMatchObject({ key: 'g:77', src: 'told', about: 'feast' });
    expect(q.looking ?? []).toHaveLength(0);
    expect(p.mood!.thoughts.some(t => t.kind === 'lift:fun:anticipation')).toBe(true);
    expect(q.mood?.thoughts.some(t => t.kind === 'lift:fun:anticipation') ?? false).toBe(false);
    expect(describeAnticipation(w, p)).toEqual(['Looking forward to the feast (May told me).']);
  });
  it('not before a day ahead, never from the world schedule, never a funeral', () => {
    const { w, p, o } = setup();
    o.at = w.tick + 2 * DAY; o.until = o.at + 600;
    told(w, p, o, 0);
    anticipationTick(w, p);
    expect(p.looking ?? []).toHaveLength(0);
    const f = setup();
    f.o.kind = 'funeral' as Occasion['kind'];
    told(f.w, f.p, f.o, 0);
    anticipationTick(f.w, f.p);
    expect(f.p.looking ?? []).toHaveLength(0);
  });
  it('a hope 80% reached is looked forward to; reached or slipping, it is let go', () => {
    const { s, w, p } = setup();
    p.goal = { kind: 'home', since: 0, progress: 0.85, done: 0 } as Person['goal'];
    // life.ts computes progress from live condition. The person needs their own evidence.
    const hut = building(s, 'hut', 45, 45, p.hhId);
    hut.condition = 51;
    anticipationTick(w, p);
    expect(p.looking ?? []).toEqual([]);
    learn(w, p, hut);
    anticipationTick(w, p);
    expect(p.looking!.map(l => l.key)).toEqual(['hope']);
    hut.condition = 30;
    anticipationTick(w, p);
    expect(p.looking!.map(l => l.key)).toEqual(['hope']);
    learn(w, p, hut);
    anticipationTick(w, p);
    expect(p.looking).toEqual([]);
    hut.condition = 51;
    learn(w, p, hut);
    anticipationTick(w, p);
    expect(p.looking!.map(l => l.key)).toEqual(['hope']);
    p.goal!.done = w.tick;
    anticipationTick(w, p);
    expect(p.looking).toEqual([]);
  });
  it('nothing below 329, and nothing with the switch thrown', () => {
    { const { w, p, o } = setup(328); told(w, p, o, 0); anticipationTick(w, p); expect(p.looking).toBeUndefined(); }
    { const { w, p, o } = setup(); setAnticipation(false); try { told(w, p, o, 0); anticipationTick(w, p); expect(p.looking).toBeUndefined(); } finally { setAnticipation(true); } }
  });
});

describe('expiry, disappointment and farming', () => {
  it('missing it disappoints once; going does not; nothing is paid for it ending', () => {
    const { w, p, q, o } = setup();
    told(w, p, o, 0); told(w, q, o, 0);
    anticipationTick(w, p); anticipationTick(w, q);
    w.tick = o.until + 10;
    (o as Occasion).attended.push(q.id);
    anticipationTick(w, p); anticipationTick(w, q);
    expect(p.mood!.thoughts.filter(t => t.kind === 'missed_gathering')).toHaveLength(1);
    expect(q.mood!.thoughts.some(t => t.kind === 'missed_gathering')).toBe(false);
    expect(p.looking).toEqual([]);
    const before = p.mood!.thoughts.length;
    anticipationTick(w, p);
    expect(p.mood!.thoughts.length).toBe(before);
    expect(p.taste?.seq ?? 0).toBe(0); // no appraisal record from anticipation or disappointment
  });
  it('a gathering forgotten (dropped from their record) ends silently', () => {
    const { w, p, o } = setup();
    told(w, p, o, 0);
    anticipationTick(w, p);
    p.knownGatherings = [];
    w.tick += 120;
    anticipationTick(w, p);
    expect(p.looking).toEqual([]);
    expect(p.mood!.thoughts.some(t => t.kind === 'missed_gathering')).toBe(false);
  });
  it('looking forward is one slot and stays bounded however often it is checked', () => {
    const { w, p, o } = setup();
    for (let i = 0; i < 6; i++) told(w, p, { ...o, id: 100 + i, at: o.at + i } as Occasion, 0);
    for (let i = 0; i < 10; i++) { anticipationTick(w, p); w.tick += 60; }
    expect(p.looking!.length).toBeLessThanOrEqual(LOOKING_MAX);
    expect(p.mood!.thoughts.filter(t => t.kind === 'lift:fun:anticipation')).toHaveLength(1);
  });
});

describe('attendance', () => {
  it('raises attending the looked-forward gathering by at most 2, within a stroll, under the guards', () => {
    const { w, p, o } = setup();
    told(w, p, o, 0);
    anticipationTick(w, p);
    const scored = [{ o: attend(77), s: 10 }, { o: attend(5), s: 10 }];
    tiltAnticipation(fakeCtx(w, p), scored);
    expect(scored.map(x => x.s)).toEqual([10 + ATTEND_PULL, 10]);
    expect(scored[0].o.anticipationReason).toMatch(/I was told/);
    const pressing = [{ o: attend(77), s: 10 }];
    tiltAnticipation(fakeCtx(w, p, { criticals: ['thirst'] } as Partial<Ctx>), pressing);
    expect(pressing[0].s).toBe(10);
    p.looking![0].x = p.x + 40;
    const far = [{ o: attend(77), s: 10 }];
    tiltAnticipation(fakeCtx(w, p), far);
    expect(far[0].s).toBe(10);
  });
});

describe('save and replay', () => {
  it('saves, loads, validates and refuses anticipation below 329', () => {
    const { w, p, o } = setup();
    told(w, p, o, 0);
    anticipationTick(w, p);
    const back = deserializeWorld(serializeWorld(w));
    expect((back.byId.get(p.id) as Person).looking).toEqual(p.looking);
    expect(deepHash(back)).toBe(deepHash(w));
    w.settings.rulesVersion = 328;
    expect(() => validateAnticipation(w)).toThrow();
  });
  it('an ordinary 329 world replays exactly and continues across a save', () => {
    const run = () => { const w = createWorld({ ...currentWorldSettings('normal', 'ant-329', { immigration: true }), rulesVersion: 329 }); while (w.tick < 1500) stepWorld(w); return w; };
    const a = run(), b = run();
    expect(deepHash(a)).toBe(deepHash(b));
    const back = deserializeWorld(serializeWorld(a));
    for (let i = 0; i < 200; i++) { stepWorld(a); stepWorld(back); }
    expect(serializeWorld(back)).toBe(serializeWorld(a));
  }, 120000);
});
