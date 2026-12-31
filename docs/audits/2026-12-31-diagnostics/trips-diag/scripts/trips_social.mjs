// Walks to another person that are refused on arrival, by purpose, and cart hauls. node scripts/trips_social.mjs <dir> <seeds>
import { readFileSync, existsSync } from 'node:fs';
const [dir, seedArg] = process.argv.slice(2); const o = {}; let pd = 0; const carts = {}, day = {};
for (const s of seedArg.split(',')) for (const d of [12, 24, 36, 48]) { const f = `${dir}/${s}-walks-day${d}.json`; if (!existsSync(f)) continue; const j = JSON.parse(readFileSync(f)); pd += j.people12 * j.len; const D = day[d] ??= [0, 0]; D[0] += j.people12 * j.len;
  const last = new Map(); for (const t of j.trips) last.set(t.actId, t);
  for (const t of j.trips) { if (t.stage !== '12_and_over') continue; const m = t.walkingTicks * 0.6, e = last.get(t.actId);
    if (t.kind === 'cart_haul' || t.kind === 'haul') { const c = carts[`${s} day ${d} ${t.kind}`] ??= [0, 0, 0]; c[0]++; c[1] += m; c[2] += Math.abs(t.moved?.weight ?? 0) + t.cartTransfers.filter((x) => x.to.startsWith('site') || x.from.startsWith('cart')).reduce((a, x) => a + x.n, 0); }
    if (t.kind !== 'socialize') continue; const k = (t.goal || '').replace(/[0-9]+/g, '#').replace(/ [A-Z][a-z]+/g, ' N').slice(0, 46), q = o[k] ??= [0, 0, 0, 0]; q[0]++; q[1] += m;
    if (/busy|already talking|stand close|walked away|not find/.test(e.endDetail)) { q[2]++; q[3] += m; D[1] += m; } } }
console.log('refused or missed on arrival, min/p/day by day: ' + Object.entries(day).map(([d, v]) => `${d}: ${(v[1] / v[0]).toFixed(1)}`).join('  '));
for (const [k, q] of Object.entries(o).sort((a, b) => b[1][3] - a[1][3]).slice(0, 16)) console.log(`${(q[3] / pd).toFixed(2)} of ${(q[1] / pd).toFixed(2)} min/p/day; refused ${q[2]} of ${q[0]}  ${k}`);
console.log(Object.entries(carts).map(([k, c]) => `${k}: ${c[0]} walks ${c[1].toFixed(0)} min, moved about ${c[2].toFixed(0)}`).join('\n'));
