// Read-only: which ground can be walked from which. Connected pockets of walkable tiles (findPath's own rules: 8 ways, no corner cutting),
// who stands in each, and which wells and shores can be reached from it. npx vite-node scripts/collapse_pockets.ts -- [--map] <save>...
import { readFileSync } from 'node:fs';
import { deserializeWorld } from '../src/app/save';
import { DAY } from '../src/sim/constants';
import { tileCost } from '../src/sim/pathfinding';
import { isWaterAccess } from '../src/sim/registry';
const argv = process.argv.slice(2).filter((a) => a !== '--');
const DX = [1, -1, 0, 0, 1, 1, -1, -1], DY = [0, 0, 1, -1, 1, -1, 1, -1];
for (const f of argv.filter((a) => a !== '--map')) {
  const w = deserializeWorld(readFileSync(f, 'utf8'));
  const W = w.W, H = w.H, comp = new Int32Array(W * H).fill(-1), size: number[] = [];
  const open = Array.from({ length: W * H }, (_, i) => tileCost(w, i) > 0);
  const reach = (x: number, y: number, k: number): number => { const nx = x + DX[k], ny = y + DY[k]; if (nx < 0 || ny < 0 || nx >= W || ny >= H || !open[ny * W + nx]) return -1; if (k >= 4 && (!open[y * W + nx] || !open[ny * W + x])) return -1; return ny * W + nx; };
  for (let s = 0; s < W * H; s++) { if (!open[s] || comp[s] >= 0) continue; const c = size.length; size.push(0); const q = [s]; comp[s] = c; while (q.length) { const i = q.pop()!; size[c]++; for (let k = 0; k < 8; k++) { const n = reach(i % W, Math.floor(i / W), k); if (n >= 0 && comp[n] < 0) { comp[n] = c; q.push(n); } } } }
  const at = (x: number, y: number): number[] => { const i = Math.floor(y) * W + Math.floor(x); if (comp[i] >= 0) return [comp[i]]; const o = new Set<number>(); for (let k = 0; k < 8; k++) { const n = reach(Math.floor(x), Math.floor(y), k); if (n >= 0) o.add(comp[n]); } return [...o]; };
  const alive = w.persons.filter((p) => p.alive), main = size.indexOf(Math.max(...size));
  const wells = w.buildings.filter((b) => b.type === 'well');
  const wellOf = wells.map((b) => ({ b, c: comp[Math.floor(b.y + 1.5) * W + Math.floor(b.x - 0.5)] ?? -1 }));
  const shore = new Map<number, number>(); for (let i = 0; i < W * H; i++) if (comp[i] >= 0 && isWaterAccess(w, i % W, Math.floor(i / W))) shore.set(comp[i], (shore.get(comp[i]) ?? 0) + 1);
  const ppl = new Map<string, typeof alive>(); for (const p of alive) { const k = at(p.x, p.y).sort((a, b) => a - b).join('+') || 'sealed'; ppl.set(k, [...(ppl.get(k) ?? []), p]); }
  console.log(`== ${w.settings.seed} d${w.tick / DAY} alive ${alive.length}; pockets ${size.length}, main ${size[main]} tiles; wells whose standing tile is shut ${wellOf.filter((x) => x.c < 0).length}, in main ${wellOf.filter((x) => x.c === main).length}, elsewhere ${wellOf.filter((x) => x.c >= 0 && x.c !== main).length}`);
  for (const [k, ps] of [...ppl].sort((a, b) => b[1].length - a[1].length).slice(0, 8)) {
    const cs = k === 'sealed' ? [] : k.split('+').map(Number);
    console.log(`  pocket ${k}${cs.includes(main) ? ' MAIN' : ''}: ${ps.length} people, ${cs.reduce((n, c) => n + size[c], 0)} tiles, wells ${wellOf.filter((x) => cs.includes(x.c)).length}, shore tiles ${cs.reduce((n, c) => n + (shore.get(c) ?? 0), 0)}, thirst mean ${Math.round(ps.reduce((n, p) => n + p.needs.thirst, 0) / ps.length)}, below 14 ${ps.filter((p) => p.needs.thirst < 14).length}, indoors ${ps.filter((p) => p.indoors).length}`);
    if (!cs.includes(main) && cs.length && ps.length > 2) {
      const walls: Record<string, number> = {}; const seen = new Set<number>(); let x0 = 99, y0 = 99, x1 = 0, y1 = 0;
      for (let i = 0; i < W * H; i++) if (cs.includes(comp[i])) { const x = i % W, y = Math.floor(i / W); x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); for (let k2 = 0; k2 < 8; k2++) { const nx = x + DX[k2], ny = y + DY[k2]; if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue; const n = ny * W + nx; if (seen.has(n) || open[n]) continue; seen.add(n); const b = w.buildings.find((q) => nx >= q.x && nx < q.x + q.w && ny >= q.y && ny < q.y + q.h); const s = w.sources.find((q) => Math.floor(q.x) === nx && Math.floor(q.y) === ny); const key = b ? b.type : s ? s.type : w.terrain[n] === 0 ? 'terrain0' : 'other' + w.terrain[n]; walls[key] = (walls[key] ?? 0) + 1; } }
      console.log(`    box ${x0},${y0} to ${x1},${y1}; walls ${JSON.stringify(walls)}`);
      if (argv.includes('--map')) for (let y = Math.max(0, y0 - 4); y <= Math.min(H - 1, y1 + 4); y++) { let l = ''; for (let x = Math.max(0, x0 - 6); x <= Math.min(W - 1, x1 + 6); x++) { const i = y * W + x; const b = w.buildings.find((q) => x >= q.x && x < q.x + q.w && y >= q.y && y < q.y + q.h); const s = w.sources.find((q) => Math.floor(q.x) === x && Math.floor(q.y) === y && w.solid[i]); l += cs.includes(comp[i]) ? (alive.some((p) => Math.floor(p.x) === x && Math.floor(p.y) === y) ? 'P' : '.') : open[i] ? ',' : b ? (b.type === 'well' ? 'W' : b.type[0].toUpperCase()) : s ? s.type[0] : w.solid[i] ? '#' : '~'; } console.log('    ' + l); }
    }
  }
}
