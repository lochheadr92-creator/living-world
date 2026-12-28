// Rules 328: emotional memories (src/sim/rules_328.ts, docs/MEMORIES_328.md). Scenes are STAGED unless a test says otherwise.
import { deepHash } from './helpers/golden';
import { describe, expect, it } from 'vitest';
import { addPerson, done, stage } from './helpers/kit';
import { deserializeWorld, serializeWorld } from '../src/app/save';
import { DAY } from '../src/sim/constants';
import { conservationReport } from '../src/sim/economy';
import { createWorld } from '../src/sim/factory';
import { lift, think } from '../src/sim/mood';
import { currentWorldSettings } from '../src/sim/profiles';
import { hashWorld, stepWorld } from '../src/sim/world';
import { newActivity, startActivity } from '../src/sim/activities';
import { setPreferences } from '../src/sim/rules_327';
import {
  MEMORIES_MAX, MEMORY_PULL_MAX, cellOf, creditMemory, describeMemories, recallOnSight, setMemories, tiltMemories, validateMemories,
} from '../src/sim/rules_328';
import type { Ctx, Option } from '../src/sim/optutil';
import type { Person, World } from '../src/sim/types';

function setup(v = 328) {
  const s = stage('rules-328');
  const w = s.w;
  w.settings.rulesVersion = v;
  w.settings.dynamics = 'rich';
  const t = { sociability: 0.5, diligence: 0.5, curiosity: 0.5, generosity: 0.5, caution: 0.5 };
  const p = addPerson(s, 'Jo', 40, 40, { age: 29, traits: t }), q = addPerson(s, 'May', 42, 40, { age: 31, traits: { ...t } });
  done(s);
  for (const x of [p, q]) for (const k of Object.keys(x.needs) as (keyof Person['needs'])[]) x.needs[k] = 90;
  w.tick = DAY;
  return { w, p, q };
}
const fakeCtx = (w: World, p: Person, o: Partial<Ctx> = {}): Ctx =>
  ({ world: w, p, criticals: [], dangers: [], drives: { hunger: 0, thirst: 0, energy: 0, warmth: 0, safety: 0, social: 0 }, ...o }) as unknown as Ctx;
const talk = (targetId: number): Option => ({ kind: 'socialize', key: 'chat:' + targetId, label: 'chat', goal: '', need: 'social', util: 10, parts: [], eta: 20, targetId }) as Option;
const appCount = (p: Person) => p.taste?.seq ?? 0;

describe('formation', () => {
  it('a strong outcome becomes a memory with its place and appraisal id; a weak one does not', () => {
    const { w, p } = setup();
    think(w, p, 'sang', 3, DAY / 2, 'sang at the fire');
    expect(p.memories ?? []).toHaveLength(0);
    think(w, p, 'killed_wolf', 10, 2 * DAY, 'killed a wolf');
    expect(p.memories).toHaveLength(1);
    const m = p.memories![0];
    expect(m).toMatchObject({ area: 'hunting', cause: 'killed_wolf', cell: cellOf(p.x, p.y), n: 1 });
    expect(p.taste!.apps.some(a => a.id === m.app)).toBe(true);
  });
  it('a loss is remembered with no area, points at the person, and touches no preference', () => {
    const { w, p, q } = setup();
    think(w, p, 'lost:' + q.id, -30, 10 * DAY, `lost ${q.name}`);
    expect(p.memories![0]).toMatchObject({ area: null, who: q.id });
    expect(Object.keys(p.taste!.areas)).toHaveLength(0);
  });
  it('takes each appraisal id once and merges a repeat with the same person at the same place', () => {
    const { w, p, q } = setup();
    think(w, p, 'argued:' + q.id, -12, DAY, 'argued with May');
    const app = p.taste!.apps.at(-1)!;
    expect(creditMemory(w, p, app, 'again')).toBe(false);
    w.tick += 100;
    think(w, p, 'argued:' + q.id, -12, DAY, 'argued with May');
    expect(p.memories).toHaveLength(1);
    expect(p.memories![0].n).toBe(2);
  });
  it('the sociable remember company that the reserved let pass', () => {
    const { w, p, q } = setup();
    p.traits.sociability = 0.9; q.traits.sociability = 0.1;
    lift(w, p, 'bond', 'company', 5, DAY, 'good company', 'sociability');
    lift(w, q, 'bond', 'company', 5, DAY, 'good company', 'sociability');
    expect(p.memories ?? []).toHaveLength(1);
    expect(q.memories ?? []).toHaveLength(0);
  });
  it('stays within 16, evicts deterministically, and keeps a protected memory', () => {
    const run = () => {
      const { w, p, q } = setup();
      think(w, p, 'lost:' + q.id, -30, 10 * DAY, 'lost May');
      for (let i = 0; i < 40; i++) { w.tick += 50; p.x = 10 + (i % 20) * 4; p.y = 40 + Math.floor(i / 20) * 4; think(w, p, 'argued:' + q.id, -8, DAY, 'quarrel ' + i); }
      return p.memories!;
    };
    const a = run(), b = run();
    expect(a.length).toBe(MEMORIES_MAX);
    expect(a.some(m => m.cause.startsWith('lost:'))).toBe(true);
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
  });
  it('nothing below 328, nothing with the switch thrown, and nothing when preferences are thrown', () => {
    { const { w, p } = setup(327); think(w, p, 'killed_wolf', 10, DAY, 'wolf'); expect(p.memories).toBeUndefined(); expect(p.taste).toBeDefined(); }
    { const { w, p } = setup(); setMemories(false); try { think(w, p, 'killed_wolf', 10, DAY, 'wolf'); expect(p.memories).toBeUndefined(); expect(p.taste).toBeDefined(); } finally { setMemories(true); } }
    { const { w, p } = setup(); setPreferences(false); try { think(w, p, 'killed_wolf', 10, DAY, 'wolf'); expect(p.memories).toBeUndefined(); } finally { setPreferences(true); } }
  });
});

describe('recall', () => {
  it('starting an activity in the area at the place recalls once a day, fading, and forms nothing new', () => {
    const { w, p } = setup();
    think(w, p, 'killed_wolf', 10, 2 * DAY, 'killed a wolf');
    const seq = appCount(p), n = p.memories!.length;
    const hunt = () => startActivity(w, p, newActivity(w, p, { kind: 'hunt', label: 'hunt', goal: '', need: null, targetId: 0, tx: p.x, ty: p.y, utility: 5, data: {} }));
    hunt();
    expect(p.memories![0].recalls).toBe(1);
    const echo = p.mood!.thoughts.find(t => t.kind === 'lift:fun:memory')!;
    expect(echo.why).toMatch(/I remember killed a wolf/);
    hunt();
    expect(p.memories![0].recalls).toBe(1); // cooldown
    w.tick += DAY;
    hunt();
    expect(p.memories![0].recalls).toBe(2);
    expect(p.mood!.thoughts.find(t => t.kind === 'lift:fun:memory')!.value).toBeLessThan(echo.value);
    expect(appCount(p)).toBe(seq);
    expect(p.memories!.length).toBe(n);
  });
  it('a person newly in sight brings back a memory about them; someone already in sight does not', () => {
    const { w, p, q } = setup();
    think(w, p, 'argued:' + q.id, -12, DAY, 'argued with May');
    p.seen = [{ id: q.id, ent: 'person', x: q.x, y: q.y } as Person['seen'][number]];
    recallOnSight(w, p, new Set([q.id]));
    expect(p.memories![0].recalls).toBe(0);
    recallOnSight(w, p, new Set());
    expect(p.memories![0].recalls).toBe(1);
    expect(p.mood!.thoughts.some(t => t.kind === 'memory:sore' && t.value < 0)).toBe(true);
  });
});

describe('social approach', () => {
  it('a warm memory of a person makes approaching them likelier, a sore one less, bounded, with reasons', () => {
    const { w, p, q } = setup();
    for (let i = 0; i < 4; i++) { w.tick += 10; p.x = 10 + i * 8; think(w, p, 'argued:' + q.id, -12, DAY, 'argued with May'); }
    const scored = [{ o: talk(q.id), s: 10 }];
    tiltMemories(fakeCtx(w, p), scored);
    expect(scored[0].s).toBeLessThan(10);
    expect(10 - scored[0].s).toBeLessThanOrEqual(MEMORY_PULL_MAX);
    expect(scored[0].o.memoryReason).toMatch(/#\d+/);
    const peace = [{ o: { ...talk(q.id), key: `socialize:${q.id}:apologize`, tag: 'peace' } as Option, s: 10 }];
    tiltMemories(fakeCtx(w, p), peace);
    expect(peace[0].s).toBe(10); // a sore memory never argues against making peace
  });
  it('never under a pressing need, danger, or when the best option serves a bodily need', () => {
    const { w, p, q } = setup();
    think(w, p, 'argued:' + q.id, -12, DAY, 'argued with May');
    for (const c of [{ criticals: ['thirst'] }, { dangers: [{}] }] as Partial<Ctx>[]) {
      const scored = [{ o: talk(q.id), s: 10 }];
      tiltMemories(fakeCtx(w, p, c), scored);
      expect(scored[0].s).toBe(10);
    }
    const warm = [{ o: { ...talk(0), kind: 'warm', key: 'warm', need: 'warmth' } as Option, s: 12 }, { o: talk(q.id), s: 10 }];
    tiltMemories(fakeCtx(w, p), warm);
    expect(warm.map(x => x.s)).toEqual([12, 10]);
  });
});

describe('explanations, save and replay', () => {
  it('inspector lines name the appraisal ids', () => {
    const { w, p, q } = setup();
    think(w, p, 'argued:' + q.id, -12, DAY, 'argued with May');
    const lines = describeMemories(w, p);
    expect(lines[0]).toMatch(/^Meaningful memory: I remember argued with May \(with May\) \(#\d+\)\.$/);
    const id = Number(/#(\d+)/.exec(lines[0])![1]);
    expect(p.memories!.some(m => m.app === id)).toBe(true);
  });
  it('saves, loads, validates, and refuses memories below 328', () => {
    const { w, p } = setup();
    think(w, p, 'killed_wolf', 10, DAY, 'wolf');
    const back = deserializeWorld(serializeWorld(w));
    expect((back.byId.get(p.id) as Person).memories).toEqual(p.memories);
    expect(deepHash(back)).toBe(deepHash(w));
    w.settings.rulesVersion = 327;
    expect(() => validateMemories(w)).toThrow();
  });
  it('an ordinary 328 world replays exactly, continues across a save and keeps its ledger', () => {
    const run = () => { const w = createWorld({ ...currentWorldSettings('normal', 'mem-328', { immigration: true }), rulesVersion: 328 }); while (w.tick < 1500) stepWorld(w); return w; };
    const a = run(), b = run();
    expect(deepHash(a)).toBe(deepHash(b));
    const back = deserializeWorld(serializeWorld(a));
    for (let i = 0; i < 200; i++) { stepWorld(a); stepWorld(back); }
    expect(serializeWorld(back)).toBe(serializeWorld(a));
    expect(conservationReport(a).ok).toBe(true);
  }, 120000);
  it('a 327 world never carries memories', () => {
    const w = createWorld({ ...currentWorldSettings('normal', 'mem-327', { immigration: true }), rulesVersion: 327 });
    while (w.tick < 1200) stepWorld(w);
    expect(w.persons.some(p => p.memories)).toBe(false);
  }, 120000);
});
