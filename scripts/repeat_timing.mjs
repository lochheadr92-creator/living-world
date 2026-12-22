// Run frozen free_time_observe bundles. Each complete wave is one timing sample.
// Usage: node scripts/repeat_timing.mjs PLAN.json NEW_DIRECTORY
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { closeSync, copyFileSync, mkdirSync, openSync, readFileSync, writeFileSync } from 'node:fs';
import { cpus, platform } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

const [file, dest] = process.argv.slice(2);
const out = resolve(dest);
const plan = JSON.parse(readFileSync(file, 'utf8'));
const { seed, groups, days = 36 } = plan;
assert(days === 12 || days === 36);
const horizons = days === 12 ? [12] : [12, 36];
const digest = file => createHash('sha256').update(readFileSync(file)).digest('hex');
const record = (name, data) => writeFileSync(join(out, name), JSON.stringify(data, null, 2) + '\n', { flag: 'wx' });
const rotate = (a, i) => [...a.slice(i % a.length), ...a.slice(0, i % a.length)];
const draws = ['control', 'nudge:1', 'nudge:2', 'nudge:3', 'nudge:4'];
assert(/^[a-z0-9_-]+$/.test(seed) && groups.length > 0);
assert.equal(new Set(groups.map(g => g.name)).size, groups.length);
mkdirSync(out); // Never resume a timed wave or replace an earlier result.
for (const g of groups) {
  assert(/^[a-z0-9_-]+$/.test(g.name));
  assert(g.versions.every(Number.isSafeInteger) && new Set(g.versions).size === g.versions.length);
  assert(g.pairs.length && g.pairs.every(([a,b]) => a !== b && g.versions.includes(a) && g.versions.includes(b)));
  g.cwd = resolve(g.cwd);
  const frozen = join(out, g.name + '.mjs');
  copyFileSync(g.bundle, frozen);
  g.sha256 = digest(frozen);
}
const runner = fileURLToPath(import.meta.url);
copyFileSync(runner, join(out, 'runner.txt'));
record('plan.json', { seed, groups, draws, repeats: 3, days, horizons, budget: 1.10,
  method: 'median of three paired ratios of summed stepMs, all five draws primary, first three diagnostic',
  runner: digest(runner), node: process.version, platform: platform(), cpu: cpus()[0].model, cores: cpus().length });

function run(g, bundle, wave, version, branch) {
  const id = 'v' + version + '-' + branch.replace(':', '');
  const dir = join(wave, id);
  const log = openSync(dir + '.log', 'wx');
  const worker = spawn(process.execPath, [bundle, '--', dir, seed, String(version), String(days), branch],
    { cwd: g.cwd, windowsHide: true, stdio: ['ignore', log, log] });
  closeSync(log);
  return new Promise((resolve, reject) => {
    worker.once('error', reject);
    worker.once('exit', code => {
      if (code !== 0) return reject(new Error(id + ' failed with status ' + code));
      resolve(id);
    });
  });
}

for (let i = 0; i < 3; i++) {
  for (const g of groups) {
    const name = g.name + '-' + (i + 1);
    const wave = join(out, name);
    const bundle = join(out, g.name + '.mjs');
    assert.equal(digest(bundle), g.sha256);
    mkdirSync(wave);
    const start = new Date().toISOString();
    console.log(start, name, 'starting');
    const jobs = rotate(draws, i).flatMap((branch, j) =>
      rotate(g.versions, i + j).map(v => run(g, bundle, wave, v, branch)));
    const cells = await Promise.all(jobs);
    assert.equal(digest(bundle), g.sha256);
    const hashes = {};
    for (const id of cells) {
      const h = createHash('sha256');
      for (const f of ['meta.json', ...Array.from({ length: days }, (_, d) => (d + 1) + '.json'),
        ...horizons.map(d => 'day' + d + '.save.json')]) {
        h.update(f).update(readFileSync(join(wave, id, f)));
      }
      hashes[id] = h.digest('hex');
    }
    const end = new Date().toISOString();
    record(name + '.json', { start, end, sha256: g.sha256, hashes });
    console.log(end, name, 'complete');
  }
}
