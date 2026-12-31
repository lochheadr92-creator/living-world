import { readFileSync } from 'node:fs';
import { deserializeWorld } from '../src/app/save';
const w = deserializeWorld(readFileSync('C:/dev/lw_labs/plan-20261222/collapse/cedar-day180.save.json', 'utf8'));
const d = w.deceased.filter((x) => x.tick > 164 * 2400 && x.cause === 'thirst') as any[];
console.log(Object.keys(d[0]).join(), d.length);
console.log(JSON.stringify(d[0]).slice(0, 2500));
const c: Record<string, number> = {};
for (const x of d) { const a = x.account ?? x.finalAccount ?? x.last ?? {}; const k = a.doing + ' | ' + a.attempt; c[k] = (c[k] ?? 0) + 1; }
console.log(Object.entries(c).sort((a, b) => b[1] - a[1]).slice(0, 40).map((x) => x.join(' x')).join('\n'));
const e = w.events.filter((x: any) => x.tick > 164.5 * 2400 && x.tick < 170 * 2400 && x.kind === 'nature') as any[];
for (const x of e) console.log((x.tick / 2400).toFixed(2), x.text);
