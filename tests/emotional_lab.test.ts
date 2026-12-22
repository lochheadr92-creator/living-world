import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { expect, it } from 'vitest';
import { parseIntervention } from '../scripts/lab/lab';
import { deathsSince, emotionalTrace } from '../scripts/lab/emotional_trace';
import { immigrationTick, killPerson } from '../src/sim/lifecycle';
import { generateOptions, rankOptions } from '../src/sim/decision';
import { makeSource } from '../src/sim/sources';
import { think } from '../src/sim/mood';
import type { Option } from '../src/sim/optutil';
import { appraiseEnd, hasPreferences, pullOf } from '../src/sim/rules_327';
import type { Activity } from '../src/sim/types';
import { addPerson, building, done, stage } from './helpers/kit';

it('rich-no-327 removes the preference consumer but preserves the shared source for later stages', () => {
  const s = stage('emotional-removal');
  const { w } = s;
  const p = addPerson(s, 'Ada', 40, 43, { age: 35 });
  done(s);
  w.settings.dynamics = 'rich';
  w.tick = 1200;
  const restore = parseIntervention('rich-no-327').install!();
  try {
    for (const version of [326, 327]) {
      w.settings.rulesVersion = version;
      think(w, p, 'killed_wolf', 10, 600, 'defended the household');
      expect(p.taste).toBeUndefined();
    }
    w.settings.rulesVersion = 329;
    think(w, p, 'killed_wolf', 10, 600, 'defended the household');
    expect(p.memories?.[0]).toMatchObject({ app: 1, area: 'hunting', cause: 'killed_wolf' });
    expect(p.taste?.credited.pref).toEqual([]);
    expect(pullOf(w, p, 'hunting')).toBeNull();
    expect(hasPreferences(w)).toBe(false);
    const a = { kind: 'hunt', data: {}, label: 'hunting' } as Activity;
    appraiseEnd(w, p, a, 'failed', 'lost the track');
    appraiseEnd(w, p, a, 'failed', 'lost the track');
    expect(p.taste?.apps.map(x => x.cat)).toEqual(['success', 'frustration', 'disappointment']);
    expect(pullOf(w, p, 'hunting')).toBeNull();
  } finally { restore(); }
  expect(hasPreferences(w)).toBe(true);
});

it('diagnostic re-ranking never adds the same blocked option to a child’s saved decision', () => {
  const s = stage('child-counterfactual');
  const { w } = s;
  const p = addPerson(s, 'Sue', 40, 43, { age: 8 });
  const tree = makeSource(w, 'tree', 40, 44, 5);
  done(s);
  w.settings.dynamics = 'rich';
  w.settings.rulesVersion = 330;
  w.tick = 1200;
  const ctx = generateOptions(w, p, true);
  ctx.blocked = [];
  ctx.options = (['alone', 'wander', 'gather'] as const).map(kind => ({
    key: kind, kind, targetId: kind === 'gather' ? tree.id : 0, label: kind, goal: '',
    util: 10, need: null, eta: 5, parts: [], make: () => null,
  } as Option));
  const ranked = rankOptions(ctx);
  expect(ranked).toHaveLength(2);
  expect(ctx.blocked).toHaveLength(1);
  ranked[0].preferenceReason = 'exercise the counterfactual';
  emotionalTrace(w).hooks.onLegalRanking!(ctx, ranked, 'test');
  expect(ctx.blocked).toHaveLength(1);
});

it('counts people removed during a tick once, including two causes on the same day', () => {
  const s = stage('emotional-death-counts');
  const first = addPerson(s, 'Ada', 40, 43);
  const second = addPerson(s, 'Uma', 42, 43);
  const last = addPerson(s, 'Max', 44, 43);
  const w = done(s);
  w.tick = 1000;
  killPerson(w, first, 'exposure');
  expect(w.persons).not.toContain(first);
  expect(deathsSince(w, 0)).toEqual({ died: 1, 'died exposure': 1 });
  const cursor = w.deceased.length;
  expect(deathsSince(w, cursor)).toEqual({ died: 0 });
  w.tick += 2400;
  killPerson(w, second, 'exposure');
  killPerson(w, last, 'hunger');
  expect(deathsSince(w, cursor)).toEqual({ died: 2, 'died exposure': 1, 'died hunger': 1 });
});

it('recovers missing legacy counts from the final save and rejects explicit contradictory counts', async () => {
  const path = pathToFileURL(join(process.cwd(), 'scripts/lab/emotional.mjs')).href;
  const { survival } = await import(path);
  const dir = mkdtempSync(join(tmpdir(), 'lw-emotional-survival-'));
  try {
    const world = { tick: 4800, persons: [{ alive: true }], deceased: [{ tick: 2400, cause: 'exposure' }] };
    writeFileSync(join(dir, 'day2.save.json'), JSON.stringify({ world }));
    const earlier = { alive: 2, died: 0 };
    const later = { alive: 1, died: 1, 'died exposure': 1 };
    expect(survival(dir, [{ alive: 2 }, { alive: 1 }])).toEqual({ deaths: 1, causes: { exposure: 1 } });
    expect(survival(dir, [earlier, later])).toEqual({ deaths: 1, causes: { exposure: 1 } });
    expect(() => survival(dir, [earlier, { alive: 1, died: 0 }])).toThrow(/death/i);
    expect(() => survival(dir, [earlier, { alive: 1, died: 1, 'died hunger': 1 }])).toThrow(/death/i);
    expect(() => survival(dir, [{ ...later, alive: 2 }, { ...earlier, alive: 1 }])).toThrow(/death/i);
    expect(() => survival(dir, [earlier, { ...later, alive: 2 }])).toThrow(/population/i);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

it('traces an arrival without counting the party, its food or a random draw in its own admission', () => {
  const s = stage('arrival-evidence');
  for (let n = 0; n < 4; n++) addPerson(s, 'P' + n, 20 + n, 20, { inv: { berries: 12 }, age: 25 });
  building(s, 'hut', 24, 22);
  const w = done(s);
  w.settings = { ...w.settings, rulesVersion: 331, dynamics: 'rich', immigration: true };
  const trace = emotionalTrace(w);
  w.hooks = trace.hooks;
  const random = { ...w.rng };
  for (let i = 0; i < 40 && w.persons.length === 4; i++) {
    w.tick = 5011 + i * 400;
    immigrationTick(w);
    w.tick++;
    trace.afterTick();
  }
  expect(w.persons.length).toBeGreaterThan(4);
  expect({ ...w.rng }).toEqual(random);
  const people = w.persons.slice(4);
  killPerson(w, people[0], 'exposure');
  const { arrivals, deaths } = trace.day();
  expect(arrivals.at(-1)).toMatchObject({ pop: 4, food: 48, roofs: 1, since: null,
    party: people.map(p => ({ id: p.id, name: p.name })) });
  expect(deaths).toMatchObject([{ id: people[0].id, recent: [{ event: 'start', kind: 'explore' }] }]);
  expect(trace.day().deaths).toEqual([]);
});

it('pairs each draw, pins the removal to the current head, and resumes only intact cells', async () => {
  const modulePath = pathToFileURL(join(process.cwd(), 'scripts/lab/emotional.mjs')).href;
  const { runEmotional } = await import(modulePath);
  const out = mkdtempSync(join(tmpdir(), 'lw-emotional-'));
  const calls: string[][] = [];
  const node = async (script: string, args: string[], log: import('node:fs').WriteStream) => {
    calls.push(args.slice(1));
    expect(script).toBe('scripts/free_time_observe.ts');
    const dir = args[0];
    writeFileSync(join(dir, 'meta.json'), '{}');
    for (let i = 1; i <= 12; i++) writeFileSync(join(dir, i + '.json'), '{}');
    writeFileSync(join(dir, 'day12.save.json'), '{}');
    await new Promise<void>(resolve => log.end(resolve));
    return 0;
  };
  const run = () => runEmotional({ out, node, cores: 4, days: '12', seeds: ['forest'], versions: ['329', 'rich-no-329'] });
  try {
    await run();
    expect(calls).toHaveLength(10);
    expect(calls[0]).toEqual(['forest', '329', '12', 'control']);
    expect(calls[9]).toEqual(['forest', '329', '12', 'nudge:4', 'rich-no-329']);
    calls.length = 0;
    await run();
    expect(calls).toHaveLength(0);
    writeFileSync(join(out, 'v329', 'forest-nudge2', '3.json'), '{');
    await run();
    expect(calls).toEqual([['forest', '329', '12', 'nudge:2']]);
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});

it('keeps recent observations for a resident who never arrived through immigration', () => {
  const s = stage('resident-evidence');
  const resident = addPerson(s, 'Ada', 20, 20, { age: 25 });
  addPerson(s, 'Ben', 21, 20, { age: 24 });
  const w = done(s);
  const trace = emotionalTrace(w);
  trace.hooks.onFoodIntake!(resident, 4);
  expect(trace.day().deaths).toEqual([]);
  w.tick++;
  trace.hooks.onFoodIntake!(resident, 7);
  killPerson(w, resident, 'exposure');
  expect(trace.day().deaths).toMatchObject([{ id: resident.id, recent: [
    { event: 'ate', nutrition: 4 }, { event: 'ate', nutrition: 7 },
  ] }]);
  expect(trace.day().deaths).toEqual([]);
});
