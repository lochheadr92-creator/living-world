// Why a finished gather brings little, and pack weight by class. node scripts/trips_small_loads.mjs <dir> <seeds>
import { readFileSync, existsSync } from 'node:fs';
const [dir, seedArg] = process.argv.slice(2), seeds = seedArg.split(',');
const sum = (v) => v.reduce((a, b) => a + b, 0), pc = (a, b) => (b ? 100 * a / b : 0).toFixed(1) + '%';
const cls = (t) => { const m = t.moved, a = t.tinyGatherPackAudit; const u = m?.units ?? 0; const room = a?.roomUnits ?? null, src = a?.believedSourceUnits ?? null, want = a?.wantedUnits ?? a?.requestedUnits ?? null; if (room !== null && room <= 2) return 'pack has room for 2 or fewer'; if (src !== null && src <= 2) return 'source believed to hold 2 or fewer'; if (want !== null && want <= 2) return 'wanted 2 or fewer'; if (t.plannedUnits !== null && t.plannedUnits <= 2) return 'planned 2 or fewer'; return 'planned more, came short'; };
for (const d of [12, 24, 36, 48]) {
  const js = seeds.map((s) => `${dir}/${s}-walks-day${d}.json`).filter(existsSync).map((x) => JSON.parse(readFileSync(x))); if (!js.length) continue;
  const T = js.flatMap((j) => j.trips.filter((t) => t.stage === '12_and_over')), W = sum(T.map((t) => t.walkingTicks));
  const g = T.filter((t) => t.kind === 'gather' && t.outcome === 'arrived_did_job'), tiny = g.filter((t) => (t.moved?.units ?? 0) <= 2);
  if (d === 24) { console.log('sample audit', JSON.stringify(tiny.find((t) => t.tinyGatherPackAudit)?.tinyGatherPackAudit)?.slice(0, 400)); console.log('moved', JSON.stringify(T.find((t) => t.kind === 'deposit' && t.moved)?.moved), 'delta', JSON.stringify(T.find((t) => t.kind === 'deposit' && t.moved)?.packDelta)); }
  console.log(`day ${d}: gathers done ${g.length}, two units or fewer ${pc(tiny.length, g.length)}, their walking ${pc(sum(tiny.map((t) => t.walkingTicks)), W)} of all`);
  for (const [n, f] of [['eat', (t) => /hunger/.test(t.goal)], ['all but eating', (t) => !/hunger/.test(t.goal)]]) { const q = tiny.filter(f), o = {}; for (const t of q) o[cls(t)] = (o[cls(t)] ?? 0) + 1; console.log(`   ${n} (${q.length}): ` + Object.entries(o).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${pc(v, q.length)}`).join('; ')); }
  const WT = { wood: 2, stone: 3, clay: 2, seeds: 0.25, grain: 1, berries: 1, fruit: 1, fish: 1 };
  void WT;
}
