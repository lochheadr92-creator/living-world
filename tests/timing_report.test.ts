import { afterEach, describe, expect, it, vi } from 'vitest';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { pairedTiming, timingReport } from '../scripts/timing_report';

const files = vi.hoisted(() => new Map<string, string>());
vi.mock('node:fs', () => ({
  readFileSync(file: string, encoding?: string) {
    const text = files.get(file);
    if (text === undefined) throw Error('missing ' + file);
    return encoding ? text : Buffer.from(text);
  },
}));
afterEach(() => files.clear());

it('compares within each wave before taking the median and keeps all crossings visible', () => {
  const a = pairedTiming([{ candidate: 110, baseline: 100 }, { candidate: 70, baseline: 50 }, { candidate: 190, baseline: 200 }]);
  expect(a).toMatchObject({ ratios: [1.1, 1.4, 0.95], median: 1.1, withinBudget: true, straddles: true });
  const b = pairedTiming([{ candidate: 110003, baseline: 100000 }, { candidate: 97, baseline: 100 }, { candidate: 120, baseline: 100 }]);
  expect(b.withinBudget).toBe(false);
  expect(b.straddles).toBe(true);
  expect(() => pairedTiming(b.samples.slice(1))).toThrow();
  expect(() => pairedTiming([...a.samples.slice(1), { candidate: 0, baseline: 1 }])).toThrow();
});

const root = 'timings';
const sha = (s: string) => createHash('sha256').update(s).digest('hex');

function fixture(changed = false, days = 36) {
  const horizons = days === 12 ? [12] : [12, 36];
  const draws = ['control', 'nudge:1', 'nudge:2', 'nudge:3', 'nudge:4'];
  const group = { name: 'one', sha256: sha('worker'), versions: [326, 331], pairs: [[331, 326]] };
  files.set(join(root, 'plan.json'), JSON.stringify({ groups: [group], runner: sha('runner'), seed: 'meadow', draws,
    days, repeats: 3, horizons, budget: 1.1 }));
  files.set(join(root, 'one.mjs'), 'worker');
  files.set(join(root, 'runner.txt'), 'runner');
  for (const wave of [1, 2, 3]) {
    const folder = join(root, 'one-' + wave), hashes: Record<string, string> = {};
    for (const version of group.versions) for (const branch of draws) {
      const id = 'v' + version + '-' + branch.replace(':', '');
      const sum = createHash('sha256');
      const add = (name: string, entry: unknown) => {
        const text = JSON.stringify(entry);
        files.set(join(folder, id, name), text);
        sum.update(name).update(text);
      };
      add('meta.json', { settings: { seed: 'meadow', population: 28, harsh: false, immigration: true,
        scene: 'natural', dynamics: 'rich', rulesVersion: version }, days, branch, traceMode: false });
      for (let day = 1; day <= days; day++) {
        const stepMs = version === 331 && day > 12 && draws.indexOf(branch) >= 3 ? 160 : 100;
        add(day + '.json', { hash: changed && wave === 3 ? 'drift' : 'same', saveBytes: 2, stepMs });
      }
      for (const d of horizons) add('day' + d + '.save.json', {});
      hashes[id] = sum.digest('hex');
    }
    files.set(folder + '.json', JSON.stringify({ sha256: group.sha256, hashes }));
  }
}

describe('timing evidence', () => {
  it('keeps a registered short comparison at its original 12-day horizon', () => {
    fixture(false, 12);
    expect(timingReport(root).rows.map(r => r.days)).toEqual([12, 12]);
  });
  it('includes the two late draws and all 36 days in the primary result', () => {
    fixture();
    const { rows } = timingReport(root);
    expect(rows.map(r => [r.days, r.count, r.median, r.withinBudget])).toEqual([
      [12, 5, 1, true], [12, 3, 1, true], [36, 5, 1.16, false], [36, 3, 1, true],
    ]);
  });
  it.each(['one-2.json', 'one.mjs', join('one-3', 'v331-control', 'day36.save.json'),
    join('one-2', 'v326-nudge4', '17.json')])('refuses missing or altered evidence in %s', key => {
    fixture();
    const f = join(root, key);
    if (key === 'one-2.json') files.delete(f);
    else files.set(f, files.get(f) + ' ');
    expect(() => timingReport(root)).toThrow();
  });
  it('refuses changed simulation outcomes even with a valid receipt', () => {
    fixture(true);
    expect(() => timingReport(root)).toThrow(/simulation changed/);
  });
});
