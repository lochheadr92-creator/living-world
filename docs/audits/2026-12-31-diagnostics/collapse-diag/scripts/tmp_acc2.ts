import { readFileSync } from 'node:fs';
import { deserializeWorld } from '../src/app/save';
const w = deserializeWorld(readFileSync('C:/dev/lw_labs/plan-20261222/collapse/cedar-day180.save.json', 'utf8')) as any;
const d = w.deceased.filter((x: any) => x.tick > 164 * 2400 && x.cause === 'thirst').map((x: any) => x.id);
const rows = d.map((id: number) => w.persons.find((q: any) => q.id === id)).filter(Boolean);
console.log(rows.length, w.W, w.H);
for (const p of rows) console.log(p.id, (p.diedTick / 2400).toFixed(2), p.x.toFixed(1), p.y.toFixed(1), 'th', Math.round(p.needs.thirst), 'hu', Math.round(p.needs.hunger), 'wa', Math.round(p.needs.warmth), JSON.stringify(p.finalAccount?.blocked ?? []).slice(0, 200));
console.log(JSON.stringify(rows[0].finalAccount), JSON.stringify(rows[0].lastDecision).slice(0, 1800));
const wells = w.buildings.filter((b: any) => b.type === 'well'); console.log(wells.map((b: any) => b.id + ':' + b.x + ',' + b.y).join(' '));
