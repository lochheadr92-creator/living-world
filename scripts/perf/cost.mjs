// What one tick costs in several bundles, from the same saves. Every sample is a fresh process, the bundles take turns in going first,
// and the middle sample is reported. For the project budget use scripts/repeat_timing.mjs (docs/STEP_TIMING.md); this is for finding out quickly.
// Usage: node scripts/perf/cost.mjs <a.cjs,b.cjs,...> <samples> <at once> <warm-up ticks> <timed ticks> <save.json ...>
import { execFile } from 'node:child_process';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { basename, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const args = process.argv.slice(2);
if (args[0] === 'one') {
  const [, file, save, warm, ticks] = args, m = createRequire(import.meta.url)(resolve(file)), w = m.deserializeWorld(readFileSync(save, 'utf8')), t = [];
  for (let i = 0; i < +warm; i++) m.stepWorld(w);
  for (let i = 0; i < +ticks; i++) { const s = performance.now(); m.stepWorld(w); t.push(performance.now() - s); }
  t.sort((a, b) => a - b);
  const at = (q) => t[Math.min(t.length - 1, Math.floor(q * t.length))];
  console.log(JSON.stringify({ mean: t.reduce((a, b) => a + b, 0) / t.length, p95: at(.95), p99: at(.99), max: at(1), hash: m.hashWorld(w) }));
} else {
  const [list, samples, atOnce, warm, ticks, ...saves] = args, files = list.split(','), jobs = [], got = new Map();
  for (let r = 0; r < +samples; r++) for (const s of saves) for (let i = 0; i < files.length; i++) jobs.push([files[(i + r) % files.length], s]);
  const worker = async () => {
    for (let j; (j = jobs.shift());) {
      const [f, s] = j;
      const out = await new Promise((ok, no) => execFile(process.execPath, [fileURLToPath(import.meta.url), 'one', f, s, warm, ticks], (e, o, err) => e ? no(new Error(err)) : ok(JSON.parse(o))));
      const key = s + '|' + f;
      got.set(key, [...got.get(key) ?? [], out]);
    }
  };
  await Promise.all(Array.from({ length: +atOnce }, worker));
  const middle = (a) => a.sort((x, y) => x - y)[a.length >> 1];
  for (const s of saves) {
    if (new Set(files.flatMap((f) => got.get(s + '|' + f).map((x) => x.hash))).size !== 1) throw new Error('The bundles did not live the same life from ' + s);
    console.log(basename(dirname(s)) + '/' + basename(s));
    const row = (f) => Object.fromEntries(['mean', 'p95', 'p99', 'max'].map((k) => [k, middle(got.get(s + '|' + f).map((x) => x[k]))])), base = row(files[0]);
    for (const f of files) { const r = row(f); console.log(' ', basename(f).padEnd(20), ...['mean', 'p95', 'p99', 'max'].map((k) => `${k} ${r[k].toFixed(2)}`), `mean ${((r.mean / base.mean - 1) * 100).toFixed(1)}%`); }
  }
}
