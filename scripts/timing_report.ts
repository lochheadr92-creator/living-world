// node --experimental-strip-types scripts/timing_report.ts PATH
// Compare only complete waves of the same frozen observer and exact simulation histories.
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

interface Group {
  name: string;
  sha256: string;
  versions: number[];
  pairs: [number, number][];
}
interface Cell {
  history: string;
  ms: number[];
  saveBytes: number[];
}

const digest = (file: string) => createHash('sha256').update(readFileSync(file)).digest('hex');
const json = (file: string) => JSON.parse(readFileSync(file, 'utf8'));
const draws = ['control', 'nudge:1', 'nudge:2', 'nudge:3', 'nudge:4'];
const cellId = (v: number, draw: string) => 'v' + v + '-' + draw.replace(':', '');

export function pairedTiming(samples: { candidate: number; baseline: number }[]) {
  assert.equal(samples.length, 3, 'three complete waves required');
  const ratios = samples.map(({ candidate, baseline }) => {
    assert(Number.isSafeInteger(candidate) && Number.isSafeInteger(baseline) && candidate > 0 && baseline > 0,
      'missing or invalid step time');
    return candidate / baseline;
  });
  const [min, median, max] = [...ratios].sort((a, b) => a - b);
  return { samples, ratios, min, median, max, withinBudget: median <= 1.10, straddles: min <= 1.10 && max > 1.10 };
}

function readCell(dir: string, seed: string, version: number, branch: string, receipt: string, horizons: number[]): Cell {
  const sum = createHash('sha256'), history = createHash('sha256');
  const days = horizons[horizons.length - 1];
  function read(name: string) {
    const data = readFileSync(join(dir, name));
    sum.update(name).update(data);
    return data;
  }
  const { git, ...meta } = JSON.parse(read('meta.json').toString());
  assert.deepEqual(meta, { settings: { seed, population: 28, harsh: false, immigration: true, scene: 'natural',
    dynamics: 'rich', rulesVersion: version }, days, branch, traceMode: false }, dir);
  const ms: number[] = [], saveBytes: number[] = [];
  for (let d = 1; d <= days; d++) {
    const { stepMs, ...day } = JSON.parse(read(d + '.json').toString());
    assert(Number.isSafeInteger(stepMs) && stepMs > 0 && Number.isSafeInteger(day.saveBytes) && day.saveBytes > 0 &&
      typeof day.hash === 'string' && day.hash.length, 'missing daily observation in ' + dir);
    ms.push(stepMs);
    saveBytes.push(day.saveBytes);
    history.update(JSON.stringify(day));
  }
  for (const d of horizons) {
    const save = read('day' + d + '.save.json');
    assert.equal(save.length, saveBytes[d - 1], dir + ' save size mismatch');
    history.update(save);
  }
  assert.equal(sum.digest('hex'), receipt, dir + ' changed after measurement');
  return { ms, saveBytes, history: history.digest('hex') };
}

export function timingReport(dir: string) {
  const plan = json(join(dir, 'plan.json'));
  assert.deepEqual(plan.draws, draws);
  assert(plan.days === 12 || plan.days === 36);
  const horizons = plan.days === 12 ? [12] : [12, 36];
  assert.deepEqual(plan.horizons, horizons);
  assert.equal(plan.repeats, 3);
  assert.equal(plan.budget, 1.10);
  assert.equal(digest(join(dir, 'runner.txt')), plan.runner);
  const groups: Group[] = plan.groups;
  assert(groups.length && new Set(groups.map(g => g.name)).size === groups.length);
  const rows = [];
  for (const group of groups) {
    assert(/^[a-z0-9_-]+$/.test(group.name));
    assert.equal(digest(join(dir, group.name + '.mjs')), group.sha256);
    assert(group.versions.every(Number.isSafeInteger) && new Set(group.versions).size === group.versions.length);
    assert(group.pairs.length && group.pairs.every(([a, b]) => a !== b && group.versions.includes(a) && group.versions.includes(b)));
    const reference = new Map<string, string>();
    const waves = [1, 2, 3].map(i => {
      const wave = join(dir, group.name + '-' + i), receipt = json(wave + '.json');
      assert.equal(receipt.sha256, group.sha256);
      assert.equal(Object.keys(receipt.hashes).length, group.versions.length * draws.length);
      const cells = new Map<string, Cell>();
      for (const v of group.versions) for (const draw of draws) {
        const id = cellId(v, draw);
        const cell = readCell(join(wave, id), plan.seed, v, draw, receipt.hashes[id], horizons);
        if (i === 1) reference.set(id, cell.history);
        else assert.equal(cell.history, reference.get(id), wave + '/' + id + ' simulation changed');
        cells.set(id, cell);
      }
      return cells;
    });
    for (const [candidate, baseline] of group.pairs) for (const days of horizons) for (const count of [5, 3]) {
      const total = (wave: Map<string, Cell>, version: number) => draws.slice(0, count)
        .flatMap(draw => wave.get(cellId(version, draw))!.ms.slice(0, days)).reduce((a, b) => a + b, 0);
      const samples = waves.map(wave => ({ candidate: total(wave, candidate), baseline: total(wave, baseline) }));
      const bytes = (version: number) => draws.slice(0, count)
        .reduce((s, draw) => s + waves[0].get(cellId(version, draw))!.saveBytes[days - 1], 0);
      rows.push({ group: group.name, candidate, baseline, days, count, primary: count === 5,
        ...pairedTiming(samples), saveRatio: bytes(candidate) / bytes(baseline) });
    }
  }
  return { seed: plan.seed, plan: digest(join(dir, 'plan.json')), rows };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  console.log(JSON.stringify(timingReport(resolve(process.argv[2])), null, 2));
}
