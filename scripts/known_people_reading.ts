// How often each part of rules 373 (src/sim/known_people.ts) comes up in an ordinary world. Reads only, apart from --off.
//   npx vite-node scripts/known_people_reading.ts -- --seed meadow --days 30 --out <file.json> [--off all|teller,dependant,sites,home]
import { writeFileSync } from 'node:fs';
import { DAY } from '../src/sim/constants';
import { conservationReport, foodUnits } from '../src/sim/economy';
import { KNOWN_PEOPLE_PARTS, setKnownPeople } from '../src/sim/known_people';
import type { KnownPeoplePart } from '../src/sim/known_people';
import { isDependent, stageOf } from '../src/sim/people';
import { hashWorld, stepWorld } from '../src/sim/world';
import { argsOf, worldFromArgs } from './world_args';

const { opt } = argsOf(process.argv), out = opt('out', ''), days = Number(opt('days', '30')), off = opt('off', '');
if (!out) throw new Error('--out <file.json> is required');
const parts = off === 'all' ? [...KNOWN_PEOPLE_PARTS] : off.split(',').filter(Boolean) as KnownPeoplePart[];
for (const p of parts) setKnownPeople(p, false);
const { w, startDay } = worldFromArgs(opt, 'meadow');
const n: Record<string, number> = {}, turned: Record<string, number> = {};
const add = (o: Record<string, number>, k: string, by = 1) => { o[k] = (o[k] ?? 0) + by; };
// what a loaded world already holds happened before the window, so it is not counted in it
const told = new Set<string>(w.persons.flatMap((p) => Object.entries(p.whereabouts).map(([id, v]) => `${p.id}:${id}:${v.tick}`))), asks = new Set<number>(w.requests.map((r) => r.id));
const hooks = w.hooks ?? {}, ended = hooks.onActivityEnd;
w.hooks = { ...hooks, onActivityEnd(p, a, outcome, detail) {
  ended?.call(hooks, p, a, outcome, detail);
  if (a.kind !== 'plan_site') return;
  add(n, `layout ${outcome}`);
  if (outcome === 'failed') add(turned, String(detail).slice(0, 70));
} };
const start = performance.now();
for (const end = w.tick + days * DAY; w.tick < end;) {
  stepWorld(w);
  for (const r of w.requests) if (!asks.has(r.id)) { asks.add(r.id); if (r.kind === 'lodging') add(n, 'asked for a bed'); if (r.milestone === 'neighbour pantry') add(n, 'asked for a portion'); if (r.kind === 'watch') add(n, 'asked to watch a child'); }
  if (w.tick % 60) continue;
  for (const p of w.persons) if (p.alive) {
    for (const id in p.whereabouts) { const v = p.whereabouts[id]; if (v.from !== undefined) { const k = `${p.id}:${id}:${v.tick}`; if (!told.has(k)) { told.add(k); add(n, 'told where somebody was'); if (v.hops) add(n, 'of those, at second hand'); } } }
    if (stageOf(w, p) === 'child') continue;
    for (const q of w.persons) if (q.alive && q !== p && q.hhId === p.hhId && stageOf(w, q) !== 'child') {
      const truly = isDependent(w, q), s = p.seen.find((x) => x.ent === 'person' && x.id === q.id), looks = s ? s.hurt : p.concerns.some((c) => c.about === q.id && c.kind === 'hurt');
      add(n, 'pairs of grown housemates read');
      if (truly && looks) add(n, 'in need and known'); else if (truly) add(n, 'in need and not known'); else if (looks) add(n, 'thought in need and not');
    }
  }
}
const alive = w.persons.filter((p) => p.alive);
writeFileSync(out, JSON.stringify({ seed: w.settings.seed, off, from: startDay, days, people: alive.length, deaths: w.deceased.length, causes: w.deceased.reduce((o, d) => (add(o, d.cause), o), {} as Record<string, number>), buildings: w.buildings.length, sites: w.sites.length,
  foodStored: w.buildings.reduce((s, b) => s + foodUnits(b.store.items), 0), foodPiled: w.piles.reduce((s, q) => s + foodUnits(q.items), 0), foodCarried: alive.reduce((s, p) => s + foodUnits(p.inv), 0),
  counts: n, turned, conservation: conservationReport(w).ok, ms: Math.round((performance.now() - start) / (days * DAY) * 100) / 100, hash: hashWorld(w) }, null, 1));
