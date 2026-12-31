// The cart funnel and every cart plan, from scripts/trips_carts_diag.ts. node scripts/carts_report.mjs <dir> <seeds>
import { readFileSync, existsSync } from 'node:fs';
const [dir, seedArg] = process.argv.slice(2);
for (const s of seedArg.split(',')) {
  const f = `${dir}/${s}-carts.json`; if (!existsSync(f)) continue; const j = JSON.parse(readFileSync(f));
  console.log(`\n==== ${s} to day ${j.days}; yards ${JSON.stringify(j.firstYard.map((y) => [y.day, 'hh' + y.hh]))}; carts built ${JSON.stringify(j.cartsBuilt)}`);
  console.log('ledger ' + JSON.stringify(j.reasons));
  const ks = Object.keys(j.funnel), st = [...new Set(ks.flatMap((k) => Object.keys(j.funnel[k])))].sort();
  console.log('stage'.padEnd(42) + ks.map((k) => ('d' + k).padStart(7)).join('') + '   people');
  for (const q of st) console.log(q.padEnd(42) + ks.map((k) => String(j.funnel[k][q] ?? 0).padStart(7)).join('') + '   ' + j.peopleAtStage[q]);
  for (const [g, o] of Object.entries(j.why)) console.log(g + ': ' + Object.entries(o).sort((a, b) => b[1] - a[1]).slice(0, 12).map(([k, v]) => `${k} ${v}`).join('; '));
  const y = {}; for (const e of j.yard) { const k = e.ev + ' ' + (e.recipe ?? e.what) + (e.outcome ? ' ' + e.outcome + ' (' + e.detail + ')' : ''); y[k] = (y[k] ?? 0) + 1; } console.log('yard work: ' + Object.entries(y).sort((a, b) => b[1] - a[1]).slice(0, 24).map(([k, v]) => `${k} ${v}`).join('; '));
  for (const p of j.plans) { const m = {}; for (const x of p.samples) m[x.step] = (m[x.step] ?? 0) + 1; const T = Object.values(p.ticksByActivity).reduce((a, b) => a + b, 0);
    const rk = {}; for (const x of p.samples) { const k = x.rank < 0 ? 'step not offered' : x.rank === 0 ? 'step first' : 'step beaten'; rk[k] = (rk[k] ?? 0) + 1; }
    const tb = {}; for (const x of p.samples) if (x.rank > 0) { const k = x.top.split(' ')[0]; tb[k] = (tb[k] ?? 0) + 1; }
    const lastS = p.samples.at(-1);
    console.log(`-- plan ${p.id} ${p.name} day ${(p.since / 2400).toFixed(1)} to ${p.ended ? (p.ended / 2400).toFixed(1) : 'open'} ${p.status}: ${p.reason} | nodes ${(p.nodes ?? []).map((n) => `${n.item}x${n.q}:${n.method}`).join(' ')}`);
    console.log('   steps sampled ' + Object.entries(m).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k, v]) => `${k} ${v}`).join('; ') + ' | ' + Object.entries(rk).map(([k, v]) => `${k} ${v}`).join(', ') + ' | beaten by ' + Object.entries(tb).sort((a, b) => b[1] - a[1]).slice(0, 7).map(([k, v]) => `${k} ${v}`).join(', '));
    console.log('   time ' + Object.entries(p.ticksByActivity).sort((a, b) => b[1] - a[1]).slice(0, 9).map(([k, v]) => `${k} ${(100 * v / T).toFixed(1)}%`).join(', ') + ' | last shelf ' + JSON.stringify(lastS?.shelf) + ' pack ' + JSON.stringify(lastS?.pack)); }
}
