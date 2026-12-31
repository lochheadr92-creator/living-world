import { readFileSync } from 'node:fs';
import { deserializeWorld } from '../src/app/save';
for (const day of [156, 168, 180]) {
  const w = deserializeWorld(readFileSync(`C:/dev/lw_labs/plan-20261222/collapse/cedar-day${day}.save.json`, 'utf8')) as any;
  console.log('--- day', day);
  const inb = (x: number, y: number) => x >= 35 && x <= 45 && y >= 35 && y <= 45;
  for (const s of w.sites) if (inb(s.x, s.y)) console.log('site', s.id, s.type, s.x, s.y, s.w, s.h, 'hh', s.hhId, 'by', s.founder ?? s.ownerId ?? s.by, 'since d', ((s.created ?? s.since ?? s.tick ?? 0) / 2400).toFixed(1), 'work', s.work + '/' + s.workTotal, JSON.stringify(s.delivered), JSON.stringify(s.required));
  for (const b of w.buildings) if (inb(b.x, b.y)) console.log('bld', b.id, b.type, b.x, b.y, b.w, b.h, 'door', b.doorX, b.doorY, 'built d', ((b.built ?? b.builtTick ?? 0) / 2400).toFixed(1), 'cond', Math.round(b.condition));
  for (let y = 36; y <= 44; y++) { let l = ''; for (let x = 35; x <= 45; x++) l += w.solid[y * w.W + x] ? '#' : '.'; console.log(l); }
  for (const k of Object.keys(w)) if (Array.isArray(w[k]) && w[k].length && !['persons','buildings','sites','sources'].includes(k)) { const h = w[k].filter((e: any) => e && Number.isFinite(e.x) && Number.isFinite(e.y) && e.x >= 37 && e.x < 42 && e.y >= 37 && e.y < 42); if (h.length) console.log(k, h.length, JSON.stringify(h[0]).slice(0, 160)); }
}
