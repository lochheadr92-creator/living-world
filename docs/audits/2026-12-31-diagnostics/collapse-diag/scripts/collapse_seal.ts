// Read-only: how few graves would shut the people at each fire in. A minimum cut (vertex capacities) from the eight tiles round a fire to any tile
// 12 or more away. A tile costs 1 if a grave may be put there (killPerson's own test: free land, not sand, not a doorway), otherwise it cannot be cut.
// An upper bound: closing a tile can also close a diagonal step, which this does not count. npx vite-node scripts/collapse_seal.ts -- <save>...
import { readFileSync } from 'node:fs';
import { deserializeWorld } from '../src/app/save';
import { DAY } from '../src/sim/constants';
import { tileCost } from '../src/sim/pathfinding';
import { isFreeLand } from '../src/sim/registry';
import { graveMayTake } from '../src/sim/grave_site';
import { T } from '../src/sim/types';
const DX = [1, -1, 0, 0, 1, 1, -1, -1], DY = [0, 0, 1, -1, 1, -1, 1, -1];
for (const f of process.argv.slice(2).filter((a) => a !== '--')) {
  const w = deserializeWorld(readFileSync(f, 'utf8')), W = w.W, H = w.H, N = W * H;
  const open = Array.from({ length: N }, (_, i) => tileCost(w, i) > 0);
  const cost = Array.from({ length: N }, (_, i) => { const x = i % W, y = Math.floor(i / W); return isFreeLand(w, x, y) && w.terrain[i] !== T.SAND && graveMayTake(w, x, y) ? 1 : 1e6; });
  const nb = (i: number): number[] => { const x = i % W, y = Math.floor(i / W), o: number[] = []; for (let k = 0; k < 8; k++) { const nx = x + DX[k], ny = y + DY[k]; if (nx < 0 || ny < 0 || nx >= W || ny >= H || !open[ny * W + nx]) continue; if (k >= 4 && (!open[y * W + nx] || !open[ny * W + x])) continue; o.push(ny * W + nx); } return o; };
  const alive = w.persons.filter((p) => p.alive), parts: string[] = [];
  for (const fire of w.buildings.filter((b) => b.type === 'fire')) {
    const ring: number[] = []; for (let k = 0; k < 8; k++) { const i = (fire.y + DY[k]) * W + fire.x + DX[k]; if (open[i]) ring.push(i); }
    const src = new Set(ring), far = (i: number): boolean => Math.max(Math.abs((i % W) - fire.x), Math.abs(Math.floor(i / W) - fire.y)) >= 12;
    // nodes: 2i in, 2i+1 out; residual capacities kept in a map
    const cap = new Map<number, Map<number, number>>(); const add = (a: number, b: number, c: number): void => { let m = cap.get(a); if (!m) cap.set(a, (m = new Map())); m.set(b, (m.get(b) ?? 0) + c); let r = cap.get(b); if (!r) cap.set(b, (r = new Map())); if (!r.has(a)) r.set(a, 0); };
    for (let i = 0; i < N; i++) { if (!open[i] || Math.abs((i % W) - fire.x) > 13 || Math.abs(Math.floor(i / W) - fire.y) > 13) continue; add(2 * i, 2 * i + 1, src.has(i) ? 1e6 : cost[i]); for (const n of nb(i)) add(2 * i + 1, 2 * n, 1e6); }
    let flow = 0;
    for (;;) { const from = new Map<number, number>(), q = ring.map((i) => 2 * i); for (const s of q) from.set(s, -1); let end = -1; for (let h = 0; h < q.length && end < 0; h++) for (const [b, c] of cap.get(q[h]) ?? []) if (c > 0 && !from.has(b)) { from.set(b, q[h]); q.push(b); if (b % 2 === 1 && far(b >> 1)) { end = b; break; } } if (end < 0) break; let m = 1e9; for (let b = end; from.get(b)! >= 0; b = from.get(b)!) m = Math.min(m, cap.get(from.get(b)!)!.get(b)!); for (let b = end; from.get(b)! >= 0; b = from.get(b)!) { const a = from.get(b)!; cap.get(a)!.set(b, cap.get(a)!.get(b)! - m); cap.get(b)!.set(a, (cap.get(b)!.get(a) ?? 0) + m); } flow += m; if (flow >= 1e6) break; }
    parts.push(`fire ${fire.x},${fire.y}: ${flow >= 1e6 ? 'cannot be shut by graves' : flow + ' graves'} (open tiles beside it ${ring.length}, people within 4: ${alive.filter((p) => Math.hypot(p.x - fire.x - 0.5, p.y - fire.y - 0.5) <= 4).length})`);
  }
  console.log(`${w.settings.seed} d${w.tick / DAY} alive ${alive.length} graves ${w.graves.length}, fires ${parts.length}: ${parts.join('; ')}`);
}
