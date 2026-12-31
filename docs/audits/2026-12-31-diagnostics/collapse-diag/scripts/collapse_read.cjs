// Reads a collapse_probe JSON. node scripts/collapse_read.cjs <replay.json> [original.json]
const fs = require('fs');
const j = JSON.parse(fs.readFileSync(process.argv[2]));
const o = process.argv[3] ? JSON.parse(fs.readFileSync(process.argv[3])) : null;
const S = (x) => JSON.stringify(x);
const top = (r, n = 8) => S(Object.fromEntries(Object.entries(r).sort((a, b) => b[1] - a[1]).slice(0, n)));
if (o) for (const d of j.daily) { const q = o.days.find((x) => x.day === d.day); if (!q) continue; const bad = ['alive', 'born', 'came', 'died', 'store', 'wild', 'crit', 'hungryShare', 'buildings', 'hardship'].filter((k) => q[k] !== d[k]); const c = S(Object.entries(q.causes).sort()) === S(Object.entries(d.causes).sort()); console.log('match day', d.day, bad.length ? 'DIFF ' + bad.map((k) => k + ' ' + q[k] + '/' + d[k]) : 'all 10 fields', c ? 'causes equal' : 'CAUSES DIFFER'); }
for (const d of j.daily) {
  const used = Object.values(d.used).reduce((a, b) => a + b, 0);
  console.log(`d${d.day} alive ${d.alive} died ${S(d.causes)} wells ${d.wells} ground ${d.ground} (${d.dGround}) lake ${d.lake} (${d.dLake}) lakeRain ${d.lakeRain} evap ${d.evaporated} raised ${d.moved['water rises in the well'] ?? 0} used ${used} per head ${(used / d.alive).toFixed(2)} drank ${d.drankPeople} rain ${d.rainMean} storm ${d.stormMean} T ${d.tmin}..${d.tmax} mean ${d.tmean} graves ${d.graves ?? ''} store ${d.store} crit ${d.crit}`);
  console.log('   used ' + top(d.used) + '\n   ends ' + top(d.outcomes, 14));
}
if (process.argv.includes('--food')) for (const d of j.daily) { const f = Object.entries(d.ledger).filter(([k]) => /eaten|ate|meal|harvest|gather|caught|catch|spoil|rot|bake|bread|berr|fish|grain|milk|meat|fruit|egg|feed|seed|mill|picked|livestock|animal/i.test(k)); console.log('food d' + d.day, 'store', d.store, top(Object.fromEntries(f), 24)); }
let dn = 0;
for (const s of j.samples) if (s.t % 200 === 0 && (s.below14 > 0 || s.day % 1 < 0.01)) console.log(`${s.day} al ${s.alive} th ${s.th} <35 ${s.below35} <14 ${s.below14} zero ${s.zero} wet wells ${s.wellsWithWater}/${s.wells} raised ${s.raised} ground ${s.ground} lake ${s.lake} T ${s.temp} low do ${S(s.lowDo)} knowWell ${s.lowKnowWell} knowShore ${s.lowKnowShore} near ${s.lowNearest} false ${s.falseWet}/${s.wellBeliefsWet} sites ${s.sites} plans ${s.wellPlans} dryAll ${s.everyKnownWellDry}`), dn++;
for (const d of j.dead.filter((x) => x.cause === 'thirst').slice(0, 3)) { console.log(d.id, d.name, d.day, S(d.last ?? {}).slice(0, 900)); console.log('  ends ' + (d.ends ?? []).slice(-14).map((e) => `${(e.t / 2400).toFixed(2)} ${e.k} ${e.o} ${e.d} th${e.th}`).join(' | ')); console.log('  trail ' + (d.trail ?? []).filter((_, i) => i % 5 === 0).map((e) => `${(e.t / 2400).toFixed(2)} ${e.k} ${e.x},${e.y} th${e.th} wa${e.wa}`).join(' | ')); }
const fails = {}; for (const d of j.dead.filter((x) => x.cause === 'thirst')) for (const e of d.ends ?? []) if ((e.k === 'drink') && e.o !== 'success') fails[e.d] = (fails[e.d] ?? 0) + 1; console.log('drink failures of the thirst dead', S(fails));
const own = j.dead.filter((x) => x.cause === 'thirst').map((d) => { const l = (d.trail ?? []).slice(-1)[0]; return l ? l.x + ',' + l.y : '?'; }); const c = {}; for (const k of own) c[k] = (c[k] ?? 0) + 1; console.log('where the thirst dead stood last', S(c));
