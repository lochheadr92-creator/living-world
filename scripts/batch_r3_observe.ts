// Work list batch R3 (rules 368 and 369) in ordinary worlds, one draw per arm: do lives go on as before when people remember less and look less often?
//   npx vite-node scripts/batch_r3_observe.ts -- --seed cedar --to 60 [--off memory,look]
import { DAY } from '../src/sim/constants';
import { conservationReport } from '../src/sim/economy';
import { setLookTurn } from '../src/sim/look_turn';
import { setPlaceMemory } from '../src/sim/place_memory';
import { stepWorld } from '../src/sim/world';
import { argsOf, worldFromArgs } from './world_args';

const { opt } = argsOf(process.argv);
const off = opt('off', '').split(',').filter(Boolean);
if (off.includes('memory')) setPlaceMemory(false);
if (off.includes('look')) setLookTurn(false);
const { w } = worldFromArgs(opt);
const end = Number(opt('to', '60')) * DAY;
const acts: Record<string, number> = {}, bites = new Set<string>();
let samples = 0, hungry = 0, thirsty = 0, step = 0, near = 0, unseen = 0;
while (w.tick < end) {
  const t = performance.now();
  stepWorld(w);
  step += performance.now() - t;
  // is a wolf beside somebody awake one they know is there?
  if (w.tick % 5 === 0) for (const a of w.animals) if (a.type === 'wolf') for (const p of w.persons) {
    if (!p.alive || p.indoors || p.pose === 'sleep' || Math.hypot(a.x - p.x, a.y - p.y) > 5) continue;
    near++;
    if (!p.seen.some((s) => s.id === a.id)) unseen++;
  }
  if (w.tick % 60) continue;
  for (const p of w.persons) {
    if (!p.alive) continue;
    samples++;
    if (p.needs.hunger < 25) hungry++;
    if (p.needs.thirst < 25) thirsty++;
    if (p.injury) bites.add(`${p.id}:${p.injury.kind}:${p.injury.until}`);
    const k = p.activity?.kind ?? 'none';
    acts[k] = (acts[k] ?? 0) + 1;
  }
}
const alive = w.persons.filter((p) => p.alive), causes: Record<string, number> = {}, types: Record<string, number> = {}, food: Record<string, number> = {};
for (const d of w.deceased ?? []) { const c = String((d as unknown as { cause?: string }).cause ?? 'unknown'); causes[c] = (causes[c] ?? 0) + 1; }
for (const b of w.buildings) { types[b.type] = (types[b.type] ?? 0) + 1; for (const [k, n] of Object.entries(b.store.items)) food[k] = (food[k] ?? 0) + (n ?? 0); }
const pc = (n: number): number => +(100 * n / Math.max(1, samples)).toFixed(2), of = (...ks: string[]): number => pc(ks.reduce((n, k) => n + (acts[k] ?? 0), 0));
const records = alive.map((p) => Object.keys(p.beliefs).length).sort((a, b) => a - b);
console.log(JSON.stringify({
  seed: w.settings.seed, day: w.tick / DAY, rules: w.settings.rulesVersion, off, alive: alive.length, dead: Object.values(causes).reduce((a, b) => a + b, 0), causes, injuries: bites.size,
  wolfBeside: near, wolfBesideUnseen: unseen, hungry: pc(hungry), thirsty: pc(thirsty), records: { median: records[records.length >> 1], max: records[records.length - 1] }, msPerStep: +(step / w.tick).toFixed(2),
  share: { sleep: of('sleep'), gather: of('gather'), explore: of('explore'), talk: of('converse', 'socialize'), drink: of('drink'), visit: of('visit') }, buildings: w.buildings.length, huts: (types.hut ?? 0) + (types.house ?? 0), lean: types.lean_to ?? 0, wood: food.wood ?? 0, stone: food.stone ?? 0, grain: food.grain ?? 0, bread: food.bread ?? 0, berries: food.berries ?? 0, fish: food.fish ?? 0,
  conservation: conservationReport(w).ok,
}));
