import { readFileSync } from 'node:fs';
import { deserializeWorld } from '../src/app/save';
import { foodUnits } from '../src/sim/economy';
import { stageOf } from '../src/sim/people';
for (const [seed, days] of [['river', [144, 156, 168, 180, 192]], ['cedar', [144, 156, 168, 180]]] as [string, number[]][]) {
  let prev: Record<string, number> | null = null;
  for (const day of days) {
    const w = deserializeWorld(readFileSync(`C:/dev/lw_labs/plan-20261222/collapse/${seed}-day${day}.save.json`, 'utf8')) as any;
    const by: Record<string, number> = {}; for (const b of w.buildings) { const n = foodUnits(b.store.items); if (n) by[b.type] = (by[b.type] ?? 0) + n; }
    const pl: Record<string, number> = {}; for (const p of w.plots) pl[p.state] = (pl[p.state] ?? 0) + 1;
    const an: Record<string, number> = {}; for (const a of w.animals) an[a.type] = (an[a.type] ?? 0) + 1;
    const al = w.persons.filter((p: any) => p.alive);
    console.log(`${seed} d${day} alive ${al.length} kids ${al.filter((p: any) => stageOf(w, p) === 'child').length} hungerMean ${(al.reduce((n: number, p: any) => n + p.needs.hunger, 0) / al.length).toFixed(0)} store ${JSON.stringify(by)} plots ${w.plots.length} ${JSON.stringify(pl)} animals ${JSON.stringify(an)}`);
    if (prev) { const d = Object.entries(w.ledger.reasons as Record<string, number>).map(([k, n]) => [k, n - (prev![k] ?? 0)] as [string, number]).filter(([k, n]) => n >= 25 && !/water|wood|stone|clay|plank|brick|charcoal|iron|ore\b|tool|thatch|hut|well/i.test(k)).sort((a, b) => b[1] - a[1]); console.log('  ' + d.slice(0, 40).map(([k, n]) => `${k} ${Math.round(n)}`).join('; ')); }
    prev = { ...w.ledger.reasons };
  }
}
