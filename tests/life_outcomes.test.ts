// Exercise the actual reports and their exit codes. No simulator or lab workers are needed.
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';

let root: string;
beforeEach(() => { root = mkdtempSync(join(tmpdir(), 'living-world outcomes ')); });
afterEach(() => { rmSync(root, { recursive: true, force: true }); });
const write = (path: string, data: unknown) => writeFileSync(join(root, path), JSON.stringify(data) + '\n');
const run = (...args: string[]) => spawnSync(process.execPath, args, { encoding: 'utf8', timeout: 120000 });

it('reports ensemble shifts and extinction, and still rejects incompatible or impossible data', () => {
  const header = { profile: 'Large', dynamics: 'rich', rulesVersion: 358, arrivals: true, fork: 0, days: 12 };
  const row = { ...header, spec: 'control', seed: 'river', outcome: { people: 0, deaths: 100, tools: 0 } };
  const metrics = { people: { mean: 100, sd: 1 }, deaths: { mean: 0, sd: 0 }, tools: { mean: 65, sd: 2 } };
  write('reference.json', { ...header, n: 8, metrics });
  const compare = () => run(resolve('node_modules/vite-node/dist/cli.mjs'), resolve('scripts/gates.ts'),
    '--', root, '--file', join(root, 'reference.json'));
  write('lab_control.jsonl', row);
  const result = compare();
  expect(result.status, result.stderr).toBe(0);
  for (const name of ['people', 'deaths', 'tools', 'seeds under 50']) expect(result.stdout).toContain('INVESTIGATE  ' + name);
  expect(result.stdout).toContain('river=0');
  expect(result.stdout).toContain('skip  meanCondition');
  expect(result.stdout).not.toMatch(/FAIL|all gates pass/);
  write('lab_control.jsonl', { ...row, rulesVersion: 357 });
  const mismatch = compare();
  expect(mismatch.status).toBe(1);
  expect(mismatch.stdout).toContain('different experiment');
  write('lab_control.jsonl', { ...row, outcome: { people: 0, deaths: -1 } });
  const invalid = compare();
  expect(invalid.status).toBe(1);
  expect(invalid.stderr).toContain('Invalid deaths');
}, 130000);

function cohort({ excess = false, critical = false, noWaking = false } = {}) {
  for (const seed of ['meadow', 'river', 'forest']) for (const draw of ['control', 'nudge1', 'nudge2']) {
    for (const arm of ['before', 'after']) {
      const dir = arm + '/' + seed + '-' + draw;
      mkdirSync(join(root, dir), { recursive: true });
      const changed = arm === 'after';
      const deceased = changed ? [{ tick: 10, cause: 'age' }, { tick: 15, cause: 'wolf' }] : [];
      const alive = 2 - deceased.length;
      const awake = changed && noWaking ? 0 : 100;
      write(dir + '/1.json', {
        people: awake ? { a: { awake, sum: 25, 'time travel': changed ? 55 : 10, 'critical warmth': changed ? 30 : 0 } } : {},
        time: { awake, 'opportunity act': changed ? 0 : 10 },
        life: changed ? { alive, died: 2, 'died age': 1, 'died wolf': 1 } : { alive, died: 0 },
        stepMs: changed ? (excess ? 111 : 110) : 100, saveBytes: changed ? (excess ? 1160 : 1150) : 1000,
        areaStarts: changed && awake ? { a: { music: 12 } } : {}, prefTo: { a: { music: 6 } },
        fails: { a: { 'music failed': 6, 'music success': 6 } },
        moments: { 'pref_changed survival_critical': changed && critical ? 1 : 0 },
      });
      write(dir + '/day1.save.json', { world: { tick: 2400, persons: Array(alive).fill({ alive: true }), deceased } });
    }
  }
}
const stage = () => run('scripts/stage_check.mjs', root, 'before', 'after', '1', 'fixture');
const report = () => JSON.parse(readFileSync(join(root, 'fixture_check.json'), 'utf8'));

it('separates life events, historical flags and inclusive engineering limits', () => {
  cohort();
  const result = stage();
  expect(result.status, result.stderr).toBe(0);
  expect(result.stdout).not.toContain('FAIL');
  expect(result.stdout).toContain('stage 3 age, 3 wolf');
  const data = report();
  expect(data.seeds.river.stage[0]).toMatchObject({ alive: 0, deaths: 2, prefPerPersonDay: null });
  expect(data.outcomes).toHaveLength(21);
  for (const outcome of data.outcomes) expect(outcome.investigate, outcome.metric).toBe(true);
  expect(data.engineering).toHaveLength(6);
  for (const item of data.engineering) expect(item.pass).toBe(true);
  cohort({ excess: true });
  const costly = stage();
  expect(costly.status, costly.stderr).toBe(0);
  expect(costly.stdout).toContain('FAIL runtime');
  expect(costly.stdout).toContain('FAIL save size');
  expect(costly.stdout).not.toContain('FAIL deaths');
  expect(report().outcomes).toEqual(data.outcomes);
});

it('keeps deaths when waking rates are unavailable and rejects a contradictory death register', () => {
  cohort({ noWaking: true });
  const result = stage();
  expect(result.status, result.stderr).toBe(0);
  expect(result.stdout).toContain('critical needs unavailable');
  expect(result.stdout).toContain('INVESTIGATE deaths');
  expect(result.stdout).not.toMatch(/NaN|Infinity/);
  expect(report().outcomes).toContainEqual(expect.objectContaining({ metric: 'travel', observed: null, investigate: null }));
  write('after/river-control/day1.save.json', { world: { tick: 2400, persons: [], deceased: [] } });
  const invalid = stage();
  expect(invalid.status).toBe(1);
  expect(invalid.stderr).toContain('Death counts disagree');
});

it('retains both day-36 death references even when only one signals a change', () => {
  for (const seed of ['meadow', 'river', 'forest']) for (const arm of ['before', 'after']) {
    for (const draw of ['control', 'nudge1', 'nudge2']) {
      const dir = arm + '/' + seed + '-' + draw;
      mkdirSync(join(root, dir), { recursive: true });
      const died = draw === 'control' || (arm === 'after' && draw === 'nudge1');
      const deceased = died ? [{ tick: 35 * 2400 + 10, cause: 'age' }] : [];
      for (let day = 1; day <= 36; day++) {
        write(dir + '/' + day + '.json', {
          people: { a: { awake: 100, sum: 25 } }, time: { awake: 100 }, stepMs: 100, saveBytes: 1000,
          life: day === 36 && died ? { alive: 1, died: 1, 'died age': 1 } : { alive: 2, died: 0 },
        });
      }
      write(dir + '/day36.save.json', { world: { tick: 36 * 2400, persons: [{ alive: true }, { alive: !died }], deceased } });
    }
  }
  const result = run('scripts/stage_check.mjs', root, 'before', 'after', '36', 'fixture');
  expect(result.status, result.stderr).toBe(0);
  expect(result.stdout).not.toContain('FAIL');
  expect(report().outcomes).toContainEqual(expect.objectContaining({ metric: 'deaths', reference: 1 / 3, observed: 2 / 3, investigate: true }));
  expect(report().outcomes).toContainEqual(expect.objectContaining({ metric: 'deaths +1 SD', observed: 2 / 3, investigate: false }));
}, 30000);

it('distinguishes repetition from a preference overriding a critical choice', () => {
  const repetition = () => run('scripts/repetition_check.mjs', root, 'before', 'after', '1');
  cohort();
  const normal = repetition();
  expect(normal.status, normal.stderr).toBe(0);
  expect(normal.stdout).toContain('INVESTIGATE repetition');
  expect(normal.stdout).toContain('Repetition signals · 9');
  expect(normal.stdout).not.toContain('FAIL');
  expect(run('scripts/repetition_check.mjs', root, 'before', 'after', '1', 'control').stdout).toContain('Repetition signals · 3');
  cohort({ critical: true });
  expect(repetition().stdout).toContain('Critical preference contract · FAIL');
});
