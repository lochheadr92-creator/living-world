// Rules 362-364 in ordinary worlds, one draw per arm: how often each rule does anything.
//   npx vite-node scripts/batch_362_observe.ts -- --seed cedar --to 60 [--off graves,shore,season,poor,breakfast]
//   npx vite-node scripts/batch_362_observe.ts -- --load <save> --rules-up 364 --to 200
import { setChildBreakfast } from '../src/sim/child_breakfast';
import { preservesAccess } from '../src/sim/construction_access';
import { DAY } from '../src/sim/constants';
import { conservationReport } from '../src/sim/economy';
import { setGraveAccess } from '../src/sim/grave_site';
import { setPoorSign, setSeasonNews, setShoreNews } from '../src/sim/hard_news';
import { waterSign } from '../src/sim/hydrology';
import { stageOf } from '../src/sim/people';
import { stepWorld } from '../src/sim/world';
import { argsOf, worldFromArgs } from './world_args';

const { opt } = argsOf(process.argv);
const off = opt('off', '').split(',').filter(Boolean);
if (off.includes('graves')) setGraveAccess(false);
if (off.includes('shore')) setShoreNews(false);
if (off.includes('season')) setSeasonNews(false);
if (off.includes('poor')) setPoorSign(false);
if (off.includes('breakfast')) setChildBreakfast(false);
const { w, startDay } = worldFromArgs(opt);
const end = Number(opt('to', '60')) * DAY;
const n = { shoreTold: 0, shoreHops: 0, shoreListeners: 0, seasons: 0, seasonFelt: 0, seasonHeard: 0, childInvited: 0, childAte: 0, childMissed: 0, graves: 0, gravesInGaps: 0 };
const felt = new Set<string>();
const listeners = new Set<number>(), counted = new Set<number>(), told = new Set<string>(), heardLog = new Set<string>(), meals = new Map<number, { child: number }>();
const graves = new Set(w.graves.map((g) => g.id));
// what a loaded world already holds happened before the window, so it is not counted in it
for (const m of w.meals) if (m.breakfast) counted.add(m.id);
for (const p of w.persons) {
  for (const id of p.bykind.water ?? []) told.add(`${p.id}:${id}:${p.beliefs[id].learned}`);
  for (const t of p.mood?.thoughts ?? []) felt.add(`${p.id}:${t.kind}:${t.since}`);
  for (const l of p.log ?? []) heardLog.add(`${p.id}:${l.tick}`);
}
let lastHard = w.hardship ? `${w.hardship.kind}:${w.hardship.since}` : '';
const missedWhy: Record<string, number> = {};
let lowTicks = 0;
while (w.tick < end) {
  stepWorld(w);
  for (const g of w.graves) if (!graves.has(g.id)) {
    graves.add(g.id);
    n.graves++;
    // the grave is solid by now, so this asks whether the ground round it is still joined up
    if (!preservesAccess(w, g.x, g.y, 1, 1)) n.gravesInGaps++;
  }
  if (w.tick % 10) continue;
  if (w.waterBodies?.some((b) => waterSign(b) !== 'wet')) lowTicks += 10;
  const hard = w.hardship ? `${w.hardship.kind}:${w.hardship.since}` : '';
  if (hard && hard !== lastHard) n.seasons++;
  lastHard = hard;
  for (const m of w.meals) if (m.breakfast && !counted.has(m.id)) for (const id of m.accepted) {
    const p = w.persons.find((q) => q.id === id);
    if (p && stageOf(w, p) === 'child' && !counted.has(m.id)) { counted.add(m.id); meals.set(m.id, { child: id }); n.childInvited++; }
  }
  for (const [id, r] of meals) {
    const m = w.meals.find((x) => x.id === id);
    if (m && m.status !== 'done' && m.status !== 'cancelled') continue;
    if (m?.ate.includes(r.child)) n.childAte++; else { n.childMissed++; const why = m?.missed[r.child] ?? m?.end ?? 'forgotten'; missedWhy[why] = (missedWhy[why] ?? 0) + 1; }
    meals.delete(id);
  }
  for (const p of w.persons) {
    if (!p.alive) continue;
    for (const id of p.bykind.water ?? []) {
      const b = p.beliefs[id];
      if (b.src !== 'told' || (b.waterSupply !== 'dry' && b.waterSupply !== 'low')) continue;
      const key = `${p.id}:${id}:${b.learned}`;
      if (told.has(key)) continue;
      told.add(key); n.shoreTold++; listeners.add(p.id); if ((b.hops ?? 0) > 1) n.shoreHops++;
    }
    for (const t of p.mood?.thoughts ?? []) if (t.kind === 'dry' || t.kind === 'lean' || t.kind === 'flood') {
      const key = `${p.id}:${t.kind}:${t.since}`;
      if (!felt.has(key)) { felt.add(key); n.seasonFelt++; }
    }
    for (const l of p.log ?? []) if (/ told me about the (dry spell|lean season|flood)\.$/.test(l.text)) {
      const key = `${p.id}:${l.tick}`;
      if (!heardLog.has(key)) { heardLog.add(key); n.seasonHeard++; }
    }
  }
}
n.shoreListeners = listeners.size;
const causes: Record<string, number> = {};
for (const d of w.deceased ?? []) { const c = String((d as { cause?: string }).cause ?? 'unknown'); causes[c] = (causes[c] ?? 0) + 1; }
console.log(JSON.stringify({ seed: w.settings.seed, from: startDay, day: w.tick / DAY, rules: w.settings.rulesVersion, off, alive: w.persons.filter((p) => p.alive).length, ...n, lowWaterDays: Number((lowTicks / DAY).toFixed(2)), missedWhy, causes, conservation: conservationReport(w).ok }));
