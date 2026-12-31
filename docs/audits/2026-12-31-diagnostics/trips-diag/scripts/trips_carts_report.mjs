// Tables from scripts/trips_carts_diag.ts output. node scripts/trips_carts_report.mjs <dir> [seeds] [detail day]
import { readFileSync, existsSync } from 'node:fs';
const [dir, seedArg = 'meadow,river,fern,gen-1'] = process.argv.slice(2);
const seeds = seedArg.split(','), DAYS = [12, 24, 36, 48], DAY = 2400, MIN = 0.6; // a tick is 0.6 of a minute
const sum = (v) => v.reduce((a, b) => a + b, 0), med = (v) => { const s = [...v].sort((a, b) => a - b); return s.length ? s[s.length >> 1] : 0; };
const pc = (a, b) => (b ? (100 * a / b).toFixed(1) : '-').padStart(5), n1 = (x, p = 6) => (x ?? 0).toFixed(1).padStart(p);
const HAUL = new Set(['deposit', 'haul', 'give', 'fulfill', 'cart_haul']);
const WORK = new Set(['gather', 'withdraw', 'deposit', 'haul', 'build', 'operate', 'craft', 'plan_site', 'repair', 'till', 'plant', 'tend', 'harvest', 'fuel_fire', 'tool_work', 'fetch_water', 'explore', 'hunt', 'butcher', 'cart_haul', 'mine', 'claim_home', 'set_net', 'milk', 'shear', 'herd', 'livestock']);
const purposeOf = (t) => {
  const g = (t.goal || '').toLowerCase(), k = t.kind;
  if (k !== 'gather' && k !== 'withdraw') return '';
  if (/hunger|eat|hungry|meal/.test(g) && !/bake|household.s grain/.test(g)) return 'food to eat now';
  if (/fire|fuel|warm/.test(g)) return 'fuel';
  if (/winter|reserve|lean|store|stock|put .* by|household fed|larder|keep us|food for|food home/.test(g)) return 'food to store';
  if (/bake|bread|flour|grain into/.test(g)) return 'baking';
  if (/site|hut|cabin|house|lean-to|build|yard|kiln|bakery|granary|well|hall|storehouse|roof|smithy|quarry|cellar|for the /.test(g)) return 'building material';
  if (/basket|axe|rod|spear|pick|hammer|saw|tool|knife|hoe|net/.test(g)) return 'tool material';
  if (/animal|sheep|hay|goat|chick|fodder|feed/.test(g)) return 'animals';
  return 'other: ' + g.replace(/[0-9]+/g, '#').slice(0, 34);
};
const all = {};
for (const s of seeds) for (const d of DAYS) {
  const f = `${dir}/${s}-walks-day${d}.json`; if (!existsSync(f)) continue;
  const j = JSON.parse(readFileSync(f)); const ex = new Map(j.extra.map((e) => [e.actId + '|' + e.kind, e]));
  const acts = new Map();
  for (const t of j.trips) { if (t.stage !== '12_and_over') continue; const k = t.actId + '|' + t.kind + '|' + t.targetTile; const a = acts.get(k); if (!a) acts.set(k, { ...t, legs: 1, w: t.walkingTicks, dist: t.walkedDistance, first: t, x: ex.get(t.actId + '|' + t.kind) }); else { a.legs++; a.w += t.walkingTicks; a.dist += t.walkedDistance; a.outcome = t.outcome; a.endDetail = t.endDetail; a.endPos = t.endPos; a.toKind = t.toKind; } }
  const list = [...acts.values()].sort((a, b) => a.startTick - b.startTick);
  const last = new Map(); // repeats: same person, origin within 2 tiles, target within 2 tiles, inside a day
  for (const t of list) { t.purpose = purposeOf(t); t.fail = ['arrived_no_job', 'switched_mid_walk', 'gave_up_before_arrival', 'ended_other'].includes(t.outcome); if (!t.targetTile) continue;
    const h = last.get(t.person) ?? []; const near = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) <= 2;
    const live = h.filter((q) => t.startTick - q.startTick <= DAY);
    t.repeat = live.some((q) => q.kind === t.kind && near(q.startPos, t.startPos) && near(q.targetTile, t.targetTile));
    t.sameDest = live.some((q) => q.kind === t.kind && near(q.targetTile, t.targetTile));
    live.push(t); last.set(t.person, live); }
  (all[s] ??= {})[d] = { ...j, list };
}
const cells = (d) => seeds.map((s) => all[s]?.[d]).filter(Boolean);
console.log('A. size and pace, people of 12 and over');
console.log('seed   day  n12  walk%  min/p/day  trips/p/day  tiles/trip mean med  tiles/p/day  pace(of base)  path/straight  terrain load dark elder health tired');
for (const s of seeds) for (const d of DAYS) { const c = all[s]?.[d]; if (!c) continue; const S = c.speed, pd = S.awake && c.people12 * c.len;
  const L = c.list, X = L.map((t) => t.x).filter((x) => x && x.straight > 1), dists = L.map((t) => t.dist);
  console.log(`${s.padEnd(7)}${String(d).padStart(3)} ${String(c.people12).padStart(4)}  ${pc(S.ticks, S.awake)}  ${n1(S.ticks * MIN / pd)}     ${n1(L.length / pd)}       ${n1(sum(dists) / L.length)} ${n1(med(dists))}    ${n1(S.moved * 0.13 / pd)}       ${(S.moved / S.ticks).toFixed(3)}         ${(sum(X.map((x) => x.planned)) / sum(X.map((x) => x.straight))).toFixed(3)}      ${['terrain', 'load', 'dark', 'elder', 'health', 'tired'].map((k) => (S[k] / S.ticks).toFixed(3)).join(' ')}`); }
const table = (cs, key, top) => { const m = new Map(); let W = 0, pd = 0;
  for (const c of cs) { pd += c.people12 * c.len; for (const t of c.list) { W += t.w; const k = key(t); let g = m.get(k); if (!g) m.set(k, g = []); g.push(t); } }
  console.log('  kind / purpose'.padEnd(46) + ' trips  /p/day  tiles mean  med   share%  min/p/day  pack%  missed% ticks  repeat% sameDest%  at-it ticks');
  for (const [k, g] of [...m].sort((a, b) => sum(b[1].map((t) => t.w)) - sum(a[1].map((t) => t.w))).slice(0, top)) { const w = sum(g.map((t) => t.w)), ds = g.map((t) => t.dist);
    console.log('  ' + k.slice(0, 43).padEnd(44) + String(g.length).padStart(5) + '  ' + n1(g.length / pd, 5) + '   ' + n1(sum(ds) / g.length) + ' ' + n1(med(ds)) + '   ' + pc(w, W) + '   ' + n1(w * MIN / pd) + '    ' + pc(sum(g.map((t) => t.packStart ? t.packStart.weight / t.packStart.cap : 0)), g.length) + '  ' + pc(g.filter((t) => t.fail).length, g.length) + '  ' + pc(sum(g.filter((t) => t.fail).map((t) => t.w)), w) + '  ' + pc(g.filter((t) => t.repeat).length, g.length) + '  ' + pc(g.filter((t) => t.sameDest).length, g.length) + '  ' + n1(med(g.filter((t) => t.outcome === 'arrived_did_job' && t.activityEndTick).map((t) => t.activityEndTick - t.endTick)))); } };
for (const d of DAYS) { console.log(`\nB. day ${d}, seeds pooled, by kind and purpose`); table(cells(d), (t) => t.kind + (t.purpose ? ' / ' + t.purpose : ''), 24); }
console.log('\nC. minutes per person per day by kind, by day (pooled)'); { const ks = new Map();
  for (const d of DAYS) for (const c of cells(d)) for (const t of c.list) { const o = ks.get(t.kind) ?? {}; o[d] = (o[d] ?? 0) + t.w; ks.set(t.kind, o); }
  const pd = Object.fromEntries(DAYS.map((d) => [d, sum(cells(d).map((c) => c.people12 * c.len))]));
  for (const [k, o] of [...ks].sort((a, b) => (b[1][48] ?? 0) - (a[1][48] ?? 0)).slice(0, 18)) console.log('  ' + k.padEnd(16) + DAYS.map((d) => n1((o[d] ?? 0) * MIN / (pd[d] || 1), 8)).join('')); }
console.log('\nD. how walks end, share of walking ticks'); for (const d of DAYS) { const o = {}; let W = 0; for (const c of cells(d)) for (const t of c.list) { o[t.outcome] = (o[t.outcome] ?? 0) + t.w; W += t.w; } console.log('  day ' + d + '  ' + Object.entries(o).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${pc(v, W).trim()}`).join('; ')); }
{ const o = {}; let W = 0; for (const c of cells(48)) for (const t of c.list) { W += t.w; if (t.fail) { const k = `${t.kind}: ${t.outcome} "${t.endDetail}"` + (t.outcome === 'switched_mid_walk' ? ' > ' + t.toKind : ''); const q = o[k] ??= [0, 0]; q[0]++; q[1] += t.w; } } console.log('  day 48, largest missed'); for (const [k, v] of Object.entries(o).sort((a, b) => b[1][1] - a[1][1]).slice(0, 26)) console.log(`   ${pc(v[1], W)}%  n ${String(v[0]).padStart(4)}  ${k}`); }
console.log('\nE. nearer places (trips with a target the test covers)');
for (const d of DAYS) for (const kind of ['gather', 'withdraw', 'deposit', 'operate', 'drink', 'fetch_water']) { const g = cells(d).flatMap((c) => c.list).filter((t) => t.kind === kind && t.x); if (!g.length) continue; const pd = sum(cells(d).map((c) => c.people12 * c.len));
  const kn = g.filter((t) => t.x.knownNearer !== null), off = g.filter((t) => t.x.offeredNearer), rn = g.filter((t) => t.x.realNearest !== null && t.x.realNearest < t.x.chosenDist - 2);
  const save = (v, f) => sum(v.map(f)) / 0.115 * MIN / pd;
  console.log(`  day ${d} ${kind.padEnd(12)} n ${String(g.length).padStart(4)}  nearer known ${pc(kn.length, g.length)}%  (straight tiles ${n1(sum(kn.map((t) => t.x.chosenDist)) / (kn.length || 1))} against ${n1(sum(kn.map((t) => t.x.knownNearer)) / (kn.length || 1))}, ceiling ${n1(save(kn, (t) => t.x.chosenDist - t.x.knownNearer))} min/p/day)  offered nearer ${pc(off.length, g.length)}% (ceiling ${n1(sum(off.map((t) => t.x.offeredNearer.chosenEta - t.x.offeredNearer.eta)) * MIN / pd)}, mean util given up ${n1(sum(off.map((t) => t.x.offeredUtil - t.x.offeredNearer.util)) / (off.length || 1))})  a real nearer source ${pc(rn.length, g.length)}%`); }
console.log('\nF. where trips start and end from home, and gather yields'); for (const d of DAYS) { const L = cells(d).flatMap((c) => c.list); for (const k of ['gather', 'deposit', 'withdraw', 'haul', 'operate', 'build', 'drink', 'eat_store']) { const g = L.filter((t) => t.kind === k); if (!g.length) continue; const h = g.map((t) => t.homeDistTarget).filter((x) => x !== null), done = g.filter((t) => t.outcome === 'arrived_did_job' && t.moved), u = done.map((t) => t.moved.units ?? 0), lf = done.map((t) => t.loadFraction).filter((x) => x !== null);
  console.log(`  day ${d} ${k.padEnd(10)} target from home med ${n1(med(h))}  trip med ${n1(med(g.map((t) => t.dist)))}  units moved med ${n1(med(u))}  load of pack ${pc(sum(lf), lf.length)}%  pack at start ${pc(sum(g.map((t) => t.packStart.weight / t.packStart.cap)), g.length)}%`); } }
console.log('\nG. largest goals day 48'); { const m = {}; let W = 0; for (const c of cells(48)) for (const t of c.list) { const k = t.kind + ': ' + (t.goal || '').replace(/[0-9]+/g, '#').slice(0, 70); (m[k] ??= [0, 0])[0]++; m[k][1] += t.w; W += t.w; } for (const [k, v] of Object.entries(m).sort((a, b) => b[1][1] - a[1][1]).slice(0, 45)) console.log(`  ${pc(v[1], W)}% n ${String(v[0]).padStart(4)} ${k}`); }
