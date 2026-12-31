// Walks that serve a workshop plan, and how many of them bring what the holder's own bench record already shows. node scripts/trips_plan_report.mjs <root> <seeds>
import { readFileSync, existsSync } from 'node:fs';
const [root, seedArg] = process.argv.slice(2), seeds = seedArg.split(',');
const sum = (v) => v.reduce((a, b) => a + b, 0), n1 = (x) => (x ?? 0).toFixed(1).padStart(6), pc = (a, b) => (b ? 100 * a / b : 0).toFixed(1) + '%';
for (const d of [12, 24, 36, 48]) { const pool = { tk: 0, pd: 0, plan: 0, need: 0, W: 0 }, by = {};
  for (const s of seeds) { const f = `${root}/attr${d}/${s}-walks-day${d}.json`; if (!existsSync(f)) continue; const j = JSON.parse(readFileSync(f));
    const ex = new Map(j.extra.map((e) => [e.actId + '|' + e.kind, e])), T = j.trips.filter((t) => t.stage === '12_and_over'), pd = j.people12 * j.len, W = sum(T.map((t) => t.walkingTicks));
    const P = T.map((t) => ({ t, x: ex.get(t.actId + '|' + t.kind) })).filter((q) => q.x?.planStep), N = P.filter((q) => q.x.needless);
    const w = (v) => sum(v.map((q) => q.t.walkingTicks)) * 0.6 / pd;
    console.log(`day ${d} ${s.padEnd(7)} plan-serving walks ${String(P.length).padStart(4)} ${n1(w(P))} min/p/day; bench already held it ${String(N.length).padStart(4)} (${pc(N.length, P.length)}) ${n1(w(N))} min/p/day; people on them ${new Set(N.map((q) => q.t.person)).size}`);
    pool.pd += pd; pool.W += W * 0.6;
    for (const q of P) { const k = `${q.x.planMakes}: ${q.x.planStep}`; const o = by[k] ??= [0, 0, 0, 0]; o[0]++; o[1] += q.t.walkingTicks * 0.6; if (q.x.needless) { o[2]++; o[3] += q.t.walkingTicks * 0.6; } } }
  if (!pool.pd) continue; const all = Object.values(by);
  console.log(`day ${d} pooled: all walking ${n1(pool.W / pool.pd)}; plan-serving ${n1(sum(all.map((o) => o[1])) / pool.pd)}; needless ${n1(sum(all.map((o) => o[3])) / pool.pd)} min/p/day`);
  for (const [k, o] of Object.entries(by).sort((a, b) => b[1][1] - a[1][1]).slice(0, 14)) console.log(`     ${k.padEnd(34)} n ${String(o[0]).padStart(4)} ${n1(o[1] / pool.pd)}  needless n ${String(o[2]).padStart(4)} ${n1(o[3] / pool.pd)}`);
}
// small gathers, with what the person believed and what the source held
for (const d of [12, 24, 36, 48]) { const o = {}, w = {}; let n = 0; for (const s of seeds) { const f = `${root}/attr${d}/${s}-walks-day${d}.json`; if (!existsSync(f)) continue; const j = JSON.parse(readFileSync(f)); const ex = new Map(j.extra.map((e) => [e.actId + '|' + e.kind, e]));
    for (const t of j.trips) { if (t.stage !== '12_and_over' || t.kind !== 'gather' || t.outcome !== 'arrived_did_job') continue; const x = ex.get(t.actId + '|' + t.kind); if (!x || (t.moved?.units ?? 0) > 2) continue; n++; const wt = { wood: 2, stone: 3, clay: 3, ore: 3, fish: 1.5, hay: .5 }[x.item] ?? 1;
      const k = /hunger/.test(t.goal) ? 'eaten there' : (x.srcReal ?? 9) <= 2 ? 'source held 2 or fewer' : x.room < 3 * wt ? 'pack had room for 2 or fewer' : (t.plannedUnits ?? 9) <= 2 ? 'asked for 2 or fewer with room and stock' : 'other'; o[k] = (o[k] ?? 0) + 1; const g = `${x.item}: ${t.goal.replace(/[0-9]+/g, '#').slice(0, 40)}`; if (k.startsWith('asked')) w[g] = (w[g] ?? 0) + 1; } }
  if (n) console.log(`day ${d} gathers of 2 or fewer (${n}): ` + Object.entries(o).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${pc(v, n)}`).join('; ') + '\n      asked for few: ' + Object.entries(w).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k, v]) => `${k} ${v}`).join('; ')); }
