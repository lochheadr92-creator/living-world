// Rules 361, one draw per arm: continue a saved world and report whether handcarts get built.
//   npx vite-node scripts/cart_finish_observe.ts -- --load <save> --to 50 [--off 1]
import { conservationReport } from '../src/sim/economy';
import { setShelfCount } from '../src/sim/shelf_count';
import { DAY } from '../src/sim/constants';
import { stepWorld } from '../src/sim/world';
import { argsOf, worldFromArgs } from './world_args';

const { opt } = argsOf(process.argv);
if (opt('off', '')) setShelfCount(false);
const { w } = worldFromArgs((n: string, d: string) => (n === 'rules-up' ? '361' : opt(n, d)));
const end = Number(opt('to', '50')) * DAY;
let first = 0;
const jammed = () => w.buildings.filter((b) => b.type === 'timber_yard' && b.ops?.job?.phase === 'work' && (b.ops.job as { progress?: number }).progress! >= 1).length;
let jammedDays = 0;
while (w.tick < end) {
  stepWorld(w);
  if (!first && w.carts.length) first = w.tick;
  if (w.tick % DAY === 0) jammedDays += jammed();
}
console.log(JSON.stringify({ save: opt('load', ''), off: !!opt('off', ''), day: w.tick / DAY, carts: w.carts.length,
  firstCartDay: first ? Number((first / DAY).toFixed(1)) : null, alive: w.persons.filter((p) => p.alive).length, yardJammedDays: jammedDays, conservation: conservationReport(w).ok }));
