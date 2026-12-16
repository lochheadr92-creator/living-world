import { readFileSync } from 'node:fs';
const runs = process.argv.slice(2).map((f) => JSON.parse(readFileSync(f, 'utf8')));
const base = { 'day far': 75.1, 'day mid': 14.8, 'day close': 6.13, 'night far': 75.4, 'night mid': 14.87, 'night close': 6.2 };
const mean = (a) => a.reduce((s, x) => s + x, 0) / a.length;
console.log('| Moment, zoom | Phase 0 baseline | Phase 1 on (mean of run medians) | Phase 1 off | on - off | on vs baseline | runs x samples |');
console.log('|---|---|---|---|---|---|---|');
for (const key of Object.keys(base)) {
  const on = [], off = [];
  for (const r of runs) for (const p of r.perf) if (`${p.moment} ${p.view}` === key) { on.push(...p.on.map((x) => x.frame.median)); off.push(...p.off.map((x) => x.frame.median)); }
  const a = mean(on), b = mean(off);
  console.log(`| ${key} | ${base[key]} | ${a.toFixed(2)} | ${b.toFixed(2)} | ${(a - b).toFixed(2)} | ${(((a - base[key]) / base[key]) * 100).toFixed(1)}% | ${runs.length} x ${on.length / runs.length} |`);
}
