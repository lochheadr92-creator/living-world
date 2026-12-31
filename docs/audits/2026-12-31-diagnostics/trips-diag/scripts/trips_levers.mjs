// Ceilings, by detour arithmetic: what walking would go if a walk were not made, and what the weight in the pack costs. node scripts/trips_levers.mjs <dir> <seeds>
// Detour of a stop S between the place before (A) and the place after (B): |AS| + |SB| - |AB|, straight tiles, at the pace of the walk itself.
import { readFileSync, existsSync } from 'node:fs';
const [dir, seedArg] = process.argv.slice(2), seeds = seedArg.split(',');
const src = readFileSync('src/sim/constants.ts', 'utf8'), at = src.indexOf('export const WEIGHT'), block = src.slice(at, src.indexOf('};', at));
const WT = Object.fromEntries([...block.matchAll(/(\w+)\s*:\s*([\d.]+)/g)].map((m) => [m[1], Number(m[2])]));
const TOOLS = new Set(['axe', 'spear', 'hoe', 'pick', 'hammer', 'saw', 'rod', 'basket', 'knife', 'bow', 'net', 'trap', 'jar']), FOOD = new Set(['berries', 'fruit', 'grain', 'fish', 'bread', 'meat', 'flour', 'egg', 'milk', 'cheese', 'dried_fish', 'smoked_fish', 'dried_meat', 'smoked_meat', 'pork', 'bacon', 'water', 'beer']);
const cls = (k) => k === 'basket' ? 'basket' : TOOLS.has(k) ? 'tools' : k === 'seeds' ? 'seeds' : FOOD.has(k) ? 'food and water' : ['garment', 'gloves', 'shoes', 'blanket', 'bedding'].includes(k) ? 'clothing' : 'materials';
const sum = (v) => v.reduce((a, b) => a + b, 0), D = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]), n1 = (x) => x.toFixed(1);
for (const d of [12, 24, 36, 48]) {
  const js = seeds.map((s) => `${dir}/${s}-walks-day${d}.json`).filter(existsSync).map((x) => JSON.parse(readFileSync(x))); if (!js.length) continue;
  let pd = 0, W = 0; const R = {}, add = (k, detour, whole) => { const o = R[k] ??= [0, 0, 0]; o[0]++; o[1] += detour; o[2] += whole; };
  const w = {}; let loadTicks = 0, excess = {}, capT = 0, tight = 0;
  for (const j of js) { pd += j.people12 * j.len; const by = new Map();
    for (const t of j.trips) { if (t.stage !== '12_and_over') continue; W += t.walkingTicks; const pk = t.packStart; let tot = 0; for (const [k, v] of Object.entries(pk.items)) { const g = cls(k), x = v * (WT[k] ?? 1); w[g] = (w[g] ?? 0) + x * t.walkingTicks; tot += x; excess[g] = (excess[g] ?? 0) + t.walkingTicks * 0.22 * x / pk.cap; } if (tot > pk.weight * 1.05 + 0.3) tight++; loadTicks += t.walkingTicks; capT += pk.cap * t.walkingTicks; (by.get(t.person) ?? by.set(t.person, []).get(t.person)).push(t); }
    for (const v of by.values()) { v.sort((a, b) => a.startTick - b.startTick); const seen = [];
      for (let i = 0; i < v.length; i++) { const t = v[i], nx = v[i + 1], pv = v[i - 1]; if (!t.targetTile || !['arrived_did_job', 'arrived_no_job'].includes(t.outcome)) continue; const pace = t.walkedDistance / Math.max(1, t.walkingTicks) || 0.115; const B = nx?.targetTile ?? null; const back = seen.find((q) => q.kind === t.kind && t.startTick - q.startTick < 2400 && D(q.targetTile, t.targetTile) <= 2);
        const det = B && nx.startTick - t.endTick < 1200 ? Math.max(0, D(t.startPos, t.endPos) + D(t.endPos, B) - D(t.startPos, B)) / Math.max(0.06, pace) : t.walkingTicks; const u = t.moved?.units ?? 0;
        if (t.kind === 'drink') { add('drink, all', det, t.walkingTicks); if (pv?.kind === 'sleep') add('drink, first thing after sleep', det, t.walkingTicks); if (t.homeDistStart !== null && t.homeDistStart < 4) add('drink, leaving from home', det, t.walkingTicks); }
        if (t.kind === 'deposit') { add('deposit, all', det, t.walkingTicks); if (u <= 2) add('deposit, two units or fewer', det, t.walkingTicks); if (back) add('deposit, same place again inside a day', det, t.walkingTicks); if (back && u <= 2) add('deposit, same place again and two or fewer', det, t.walkingTicks); if (pv?.kind === 'deposit' && t.startTick - pv.endTick < 60) add('deposit straight after another deposit', det, t.walkingTicks); if (u === 0) add('deposit, nothing put down', det, t.walkingTicks); if (/feed the household|bring food home/.test(t.goal) && u <= 2) add('deposit, food home, two or fewer', det, t.walkingTicks); if (/grain/.test(t.goal) && u <= 2) add('deposit, grain or baking, two or fewer', det, t.walkingTicks); }
        if (t.kind === 'haul') { add('haul to a site, all', det, t.walkingTicks); if (u <= 2) add('haul to a site, two or fewer', det, t.walkingTicks); }
        if (t.kind === 'gather' && !/hunger/.test(t.goal)) { add('gather not to eat, all', det, t.walkingTicks); if (u <= 2) add('gather not to eat, two or fewer', det, t.walkingTicks); }
        if (t.kind === 'socialize') add('walk to ask or greet', det, t.walkingTicks); seen.push(t); } } }
  console.log(`\nday ${d}: walking ${n1(W * 0.6 / pd)} min/p/day. Ceilings (detour removed; the whole walk in brackets), min/p/day`);
  for (const [k, o] of Object.entries(R)) console.log(`   ${k.padEnd(46)} n/p/day ${(o[0] / pd).toFixed(2)}  ${n1(o[1] * 0.6 / pd).padStart(6)}  (${n1(o[2] * 0.6 / pd)})`);
  console.log(`   pack on the walk, mean cap ${n1(capT / loadTicks)}: ` + Object.entries(w).sort((a, b) => b[1] - a[1]).map(([k, x]) => `${k} ${(x / loadTicks).toFixed(2)}`).join(', ') + `; walks whose items outweigh the record ${tight}`);
  console.log('   minutes the weight costs, min/p/day: ' + Object.entries(excess).sort((a, b) => b[1] - a[1]).map(([k, x]) => `${k} ${n1(x * 0.6 / pd)}`).join(', '));
}
