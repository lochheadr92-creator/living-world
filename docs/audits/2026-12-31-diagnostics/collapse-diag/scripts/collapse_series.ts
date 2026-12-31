// Read-only: water, wells and what people believe, one block per save. npx vite-node scripts/collapse_series.ts -- <save>...
import { readFileSync } from 'node:fs';
import { deserializeWorld } from '../src/app/save';
import { DAY } from '../src/sim/constants';
for (const f of process.argv.slice(2).filter((a) => a !== '--')) {
  const w = deserializeWorld(readFileSync(f, 'utf8'));
  const alive = w.persons.filter((p) => p.alive);
  const wells = w.buildings.filter((b) => b.type === 'well');
  const g = wells.map((b) => w.groundwater?.[b.id]?.amount ?? 0);
  const up = wells.map((b) => b.store.items.water ?? 0);
  const bodies = (w.waterBodies ?? []).map((b) => `${Math.round(b.amount)}/${b.capacity}`).join(' ');
  const cap = (w.waterBodies ?? []).reduce((n, b) => n + b.capacity, 0);
  const lake = (w.waterBodies ?? []).reduce((n, b) => n + b.amount, 0);
  const home = w.buildings.filter((b) => b.type !== 'well').reduce((n, b) => n + (b.store.items.water ?? 0), 0);
  const pack = alive.reduce((n, p) => n + (p.inv.water ?? 0), 0);
  const sum = g.reduce((a, b) => a + b, 0);
  const stock = sum + lake + home + pack + up.reduce((a, b) => a + b, 0);
  const know = { lakeWet: 0, wellWet: 0, none: 0 };
  for (const p of alive) {
    const bs = Object.values(p.beliefs);
    const lw = bs.some((b) => b.kind === 'water' && b.waterSupply !== 'dry');
    const ww = bs.some((b) => b.btype === 'well' && (b.items?.water ?? 0) >= 1);
    if (lw) know.lakeWet++; if (ww) know.wellWet++; if (!lw && !ww) know.none++;
  }
  console.log(`${w.settings.seed} d${(w.tick / DAY).toFixed(0)} alive ${alive.length} wells ${wells.length} (usable ${wells.filter((b) => b.condition >= 10).length}, sites ${w.sites.filter((s) => s.type === 'well').length}) pplPerWell ${(alive.length / Math.max(1, wells.length)).toFixed(1)} ground ${Math.round(sum)}/${wells.length * 240} emptyGround ${g.filter((x) => x < 1).length} raised ${up.reduce((a, b) => a + b, 0)} lake ${Math.round(lake)}/${cap} [${bodies}] home ${home} pack ${pack} DAYS@2.4 ${(stock / (2.4 * alive.length)).toFixed(1)} rain ${w.weather.rain.toFixed(2)} T ${w.weather.temp.toFixed(0)} thirstMean ${(alive.reduce((n, p) => n + p.needs.thirst, 0) / alive.length).toFixed(0)} know ${JSON.stringify(know)}`);
}
