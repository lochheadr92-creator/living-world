// Why walks end without the thing they went for, minutes per person per day. node scripts/trips_missed.mjs <dir> <seeds>
import { readFileSync, existsSync } from 'node:fs';
const [dir, seedArg] = process.argv.slice(2), seeds = seedArg.split(',');
for (const days of [[12], [24], [36], [48], [12, 24, 36, 48]]) {
  let pd = 0; const by = {}, kind = {}, sw = {};
  for (const d of days) for (const s of seeds) { const f = `${dir}/${s}-walks-day${d}.json`; if (!existsSync(f)) continue; const j = JSON.parse(readFileSync(f)); pd += j.people12 * j.len; const last = new Map(); for (const t of j.trips) last.set(t.actId, t);
    for (const t of j.trips) { if (t.stage !== '12_and_over') continue; const e = last.get(t.actId); const m = t.walkingTicks * 0.6; const k = kind[t.kind] ??= { all: 0, none: 0, switched: 0, n: 0, nn: 0, ns: 0 }; k.all += m; k.n++;
      if (e.outcome === 'arrived_no_job') { k.none += m; k.nn++; const r = `${t.kind}: ${(e.endDetail || '').replace(/[A-Z][a-z]+/g, 'NAME').slice(0, 62)}`; (by[r] ??= [0, 0])[0]++; by[r][1] += m; }
      if (e.outcome === 'switched_mid_walk' || e.outcome === 'gave_up_before_arrival') { k.switched += m; k.ns++; const r = `${t.kind}: ${(e.endDetail || '').replace(/[A-Z][a-z]+/g, 'NAME').slice(0, 50)}`; (sw[r] ??= [0, 0])[0]++; sw[r][1] += m; } } }
  if (!pd) continue; const all = days.length > 1;
  const T = (f) => Object.values(kind).reduce((a, k) => a + f(k), 0) / pd;
  console.log(`\nday ${days.join('+')}: walking ${T((k) => k.all).toFixed(1)}; arrived and did nothing ${T((k) => k.none).toFixed(1)}; turned back ${T((k) => k.switched).toFixed(1)} min/p/day`);
  if (!all) continue;
  for (const [k, o] of Object.entries(kind).sort((a, b) => b[1].none + b[1].switched - a[1].none - a[1].switched).slice(0, 14)) console.log(`   ${k.padEnd(14)} all ${(o.all / pd).toFixed(1).padStart(5)}  nothing ${(o.none / pd).toFixed(1).padStart(5)} (${(100 * o.nn / o.n).toFixed(0)}% of walks)  turned back ${(o.switched / pd).toFixed(1).padStart(5)} (${(100 * o.ns / o.n).toFixed(0)}%)`);
  console.log('  arrived and did nothing'); for (const [k, o] of Object.entries(by).sort((a, b) => b[1][1] - a[1][1]).slice(0, 28)) console.log(`   ${(o[1] / pd).toFixed(2).padStart(6)}  n ${String(o[0]).padStart(4)}  ${k}`);
  console.log('  turned back'); for (const [k, o] of Object.entries(sw).sort((a, b) => b[1][1] - a[1][1]).slice(0, 14)) console.log(`   ${(o[1] / pd).toFixed(2).padStart(6)}  n ${String(o[0]).padStart(4)}  ${k}`);
}
