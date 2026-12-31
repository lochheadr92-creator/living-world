import { readFileSync } from 'node:fs';
import { deserializeWorld } from '../src/app/save';
for (const day of [144, 156, 168, 180]) {
  const w = deserializeWorld(readFileSync(`C:/dev/lw_labs/plan-20261222/collapse/cedar-day${day}.save.json`, 'utf8')) as any;
  const who: Record<string, number> = {}; const list: string[] = [];
  for (let y = 0; y < w.H; y++) for (let x = 0; x < w.W; x++) { const i = y * w.W + x; if (!w.solid[i]) continue; const e = w.byId.get(w.occ[i]) as any; const k = e ? e.ent + ':' + (e.type ?? '') : 'occ' + w.occ[i]; who[k] = (who[k] ?? 0) + 1; if (x >= 35 && x <= 45 && y >= 35 && y <= 44 && (!e || (e.ent !== 'building'))) list.push(`${x},${y} ${k}#${w.occ[i]}${e?.died ? ' died d' + (e.died / 2400).toFixed(1) : ''}`); }
  console.log('day', day, JSON.stringify(who), 'graves', w.graves.length, 'piles', w.piles.length); console.log(list.join(' | '));
}
