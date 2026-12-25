// Work list batch R1 (repairs to 365 and 366, and rules 367) in ordinary worlds, one draw per arm: how often each does anything.
//   npx vite-node scripts/batch_r1_observe.ts -- --seed cedar --to 60 [--off poor]
import { DAY } from '../src/sim/constants';
import { conservationReport } from '../src/sim/economy';
import { setPoorSign } from '../src/sim/hard_news';
import { regardedAs } from '../src/sim/lasting_name';
import { stepWorld } from '../src/sim/world';
import { argsOf, worldFromArgs } from './world_args';

const { opt } = argsOf(process.argv);
const off = opt('off', '').split(',').filter(Boolean);
if (off.includes('poor')) setPoorSign(false);
const { w } = worldFromArgs(opt);
const end = Number(opt('to', '60')) * DAY;
const lapses: Record<string, number> = {}, felt: Record<string, number> = {}, told: Record<string, number> = {};
const seen = new Set<string>(), seasons = new Set<string>();
/** once per person, thing and date */
const once = (key: string, into: Record<string, number>, name: string): void => { if (!seen.has(key)) { seen.add(key); into[name] = (into[name] ?? 0) + 1; } };
while (w.tick < end) {
  stepWorld(w);
  if (w.tick % 20) continue;
  if (w.hardship) seasons.add(`${w.hardship.kind}@${Math.floor(w.hardship.since / DAY)}`);
  for (const p of w.persons) {
    if (!p.alive) continue;
    for (const t of p.mood?.thoughts ?? []) if (t.kind === 'dry' || t.kind === 'lean') once(`f${p.id}:${t.kind}:${t.since}`, felt, t.kind);
    for (const l of p.log ?? []) { const m = / told me about the (dry spell|lean season)\.$/.exec(l.text); if (m) once(`t${p.id}:${l.tick}`, told, m[1]); }
    for (const [id, r] of Object.entries(p.relations)) for (const h of r.history) { const m = /did not keep a promise: (.+)$/.exec(h.text); if (m) once(`l${p.id}:${id}:${h.tick}`, lapses, m[1]); }
  }
}
const alive = w.persons.filter((p) => p.alive);
let lasting = 0, storyOnly = 0;
for (const p of alive) for (const n of Object.values(p.lasting ?? {})) for (const k of new Set([...Object.keys(n.said), ...Object.keys(n.deeds)])) if (k in n.said) lasting++; else storyOnly++;
const bad = alive.filter((p) => regardedAs(w, p.id).some((r) => r.kind === 'thief' || r.kind === 'unreliable' || r.kind === 'quarrelsome')).length;
console.log(JSON.stringify({ seed: w.settings.seed, day: w.tick / DAY, rules: w.settings.rulesVersion, off, alive: alive.length, dead: w.deceased?.length ?? 0, seasons: [...seasons], felt, told, lapses, names: { lasting, storyOnly, peopleWithABadName: bad }, conservation: conservationReport(w).ok }));
