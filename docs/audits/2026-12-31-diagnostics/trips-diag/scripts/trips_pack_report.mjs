// What a pack holds on the walks that carry it, and what a deposit puts down. node scripts/trips_pack_report.mjs <dir> <seeds>
import { readFileSync, existsSync } from 'node:fs';
const [dir, seedArg] = process.argv.slice(2), seeds = seedArg.split(',');
const sum = (v) => v.reduce((a, b) => a + b, 0), f = (x, p = 6) => (x ?? 0).toFixed(1).padStart(p), pc = (a, b) => f(b ? 100 * a / b : 0) + '%';
const norm = (s) => (s || '').replace(/[0-9]+/g, '#').slice(0, 62);
const top = (rows, key, W, n, extra) => { const m = {}; for (const t of rows) { const k = key(t); (m[k] ??= []).push(t); } for (const [k, g] of Object.entries(m).sort((a, b) => sum(b[1].map((t) => t.walkingTicks)) - sum(a[1].map((t) => t.walkingTicks))).slice(0, n)) console.log(`    ${pc(sum(g.map((t) => t.walkingTicks)), W)} n ${String(g.length).padStart(4)}  ${k} ${extra ? extra(g) : ''}`); };
for (const d of [12, 24, 36, 48]) {
  const js = seeds.map((s) => `${dir}/${s}-walks-day${d}.json`).filter(existsSync).map((x) => JSON.parse(readFileSync(x)));
  if (!js.length) continue;
  const ex = new Map(js.flatMap((j) => j.extra.map((e) => [j.seed + e.actId + e.kind, e])));
  const T = js.flatMap((j) => j.trips.filter((t) => t.stage === '12_and_over').map((t) => ({ ...t, x: ex.get(j.seed + t.actId + t.kind), seed: j.seed })));
  const W = sum(T.map((t) => t.walkingTicks)), pd = sum(js.map((j) => j.people12 * j.len));
  console.log(`\nday ${d}, ${js.length} worlds, ${pd} person-days`);
  const dep = T.filter((t) => t.kind === 'deposit'), done = dep.filter((t) => t.outcome === 'arrived_did_job');
  console.log('  deposit walks by place and goal (share of all walking)'); top(dep, (t) => (t.x?.targetKind ?? '?') + ' | ' + norm(t.goal), W, 9, (g) => { const m = {}; let n = 0; for (const t of g) if (t.moved?.byItem) { n++; for (const [k, v] of Object.entries(t.moved.byItem)) m[k] = (m[k] ?? 0) + Math.abs(v); } return '[' + Object.entries(m).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([k, v]) => `${k} ${(v / (n || 1)).toFixed(1)}`).join(', ') + ' a walk]'; });
  const h = {}; for (const t of done) { const u = t.moved?.units ?? 0; const k = u <= 0 ? '0' : u <= 1 ? '1' : u <= 2 ? '2' : u <= 4 ? '3-4' : '5+'; h[k] = (h[k] ?? 0) + 1; } console.log('  units put down a finished deposit: ' + Object.entries(h).map(([k, v]) => `${k}: ${pc(v, done.length)}`).join('  '));
  const items = (rows, key) => { const m = {}; let cap = 0, wt = 0; for (const t of rows) { const p = t[key]; if (!p) continue; cap += p.cap; wt += p.weight; for (const [k, v] of Object.entries(p.items)) m[k] = (m[k] ?? 0) + v; } return `cap ${(cap / rows.length).toFixed(1)} held ${(wt / rows.length).toFixed(1)}  ` + Object.entries(m).sort((a, b) => b[1] - a[1]).slice(0, 14).map(([k, v]) => `${k} ${(v / rows.length).toFixed(2)}`).join(', '); };
  console.log('  units in the pack leaving to deposit: ' + items(dep, 'packStart')); console.log('  units in the pack after a deposit:   ' + items(done.filter((t) => t.packAfter), 'packAfter'));
  const g = T.filter((t) => t.kind === 'gather'); console.log('  units in the pack leaving to gather:  ' + items(g, 'packStart'));
  const gd = g.filter((t) => t.outcome === 'arrived_did_job'), gu = {}; for (const t of gd) { const u = t.moved?.units ?? 0; const k = u <= 0 ? '0' : u <= 1 ? '1' : u <= 2 ? '2' : u <= 4 ? '3-4' : '5+'; gu[k] = (gu[k] ?? 0) + 1; } console.log('  units gained a finished gather: ' + Object.entries(gu).map(([k, v]) => `${k}: ${pc(v, gd.length)}`).join('  '));
  console.log('  gather goals'); top(g, (t) => (t.x?.item ?? '?') + ' | ' + norm(t.goal), W, 9);
  console.log('  haul, give, socialize, drink'); top(T.filter((t) => ['haul', 'give', 'socialize', 'drink', 'withdraw', 'fetch_water'].includes(t.kind)), (t) => t.kind + ' ' + (t.x?.targetKind ?? '?') + ' | ' + norm(t.goal), W, 14);
  // chains: what the walk after each walk is, and work time between
  const by = new Map(); for (const t of T) { const k = t.seed + t.person; (by.get(k) ?? by.set(k, []).get(k)).push(t); }
  const pair = {}; for (const v of by.values()) { v.sort((a, b) => a.startTick - b.startTick); for (let i = 1; i < v.length; i++) { const k = v[i - 1].kind + ' > ' + v[i].kind; (pair[k] ??= []).push(v[i].walkingTicks); } }
  console.log('  commonest next walks: ' + Object.entries(pair).sort((a, b) => b[1].length - a[1].length).slice(0, 10).map(([k, v]) => `${k} ${v.length}`).join('; '));
  const dr = T.filter((t) => t.kind === 'drink' && t.x); console.log(`  drink: walks over 8 tiles ${pc(dr.filter((t) => t.walkedDistance > 8).length, dr.length)} of walks, ${pc(sum(dr.filter((t) => t.walkedDistance > 8).map((t) => t.walkingTicks)), sum(dr.map((t) => t.walkingTicks)))} of their ticks`);
  const lens = [[0, 4], [4, 8], [8, 12], [12, 20], [20, 999]]; console.log('  walks by length, share of walks and of walking: ' + lens.map(([a, b]) => { const q = T.filter((t) => t.walkedDistance >= a && t.walkedDistance < b); return `${a}-${b === 999 ? '' : b}: ${pc(q.length, T.length).trim()} / ${pc(sum(q.map((t) => t.walkingTicks)), W).trim()}`; }).join('   '));
}
