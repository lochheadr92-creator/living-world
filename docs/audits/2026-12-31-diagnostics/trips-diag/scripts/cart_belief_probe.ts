// What the holder of a cart plan believes of the yard's shelf against what is on it, in a saved world. Read only.
//   npx vite-node scripts/cart_belief_probe.ts -- a.save.json b.save.json
import { readFileSync } from 'node:fs';
import { deserializeWorld } from '../src/app/save';
import { generateOptions } from '../src/sim/decision';
import { nextProjectStep } from '../src/sim/project_step';
import { knownTextileStock } from '../src/sim/textile_stock';
import { benchStock } from '../src/sim/site_supply';
import { hashWorld } from '../src/sim/world';
import { weightOf } from '../src/sim/economy';
import { BUILD_DEF } from '../src/sim/constants';
for (const f of process.argv.slice(2).filter((a) => a.endsWith('.json'))) {
  const w = deserializeWorld(readFileSync(f, 'utf8')), h = hashWorld(w);
  console.log(f.split(/[\\/]/).pop());
  for (const b of w.buildings) if (b.type === 'timber_yard') console.log(`  yard ${b.id} hh ${b.hhId} weight ${weightOf(b.store.items)} of cap ${b.store.cap} (def ${BUILD_DEF.timber_yard.cap}) shelf ${JSON.stringify(b.store.items)} job ${b.ops?.job?.recipe ?? JSON.stringify(b.ops?.job ?? null)?.slice(0, 160)} earmarks ${JSON.stringify((b.ops as any)?.earmarks ?? null)?.slice(0, 300)}`);
  for (const p of w.persons) for (const i of p.intentions) if (p.alive && i.makes === 'cart' && i.project) {
    const b = p.beliefs[i.aboutId]; if (i.status !== 'active') { console.log(`  ${p.name} ${i.status} ${i.reason}`); continue; }
    const ctx = generateOptions(w, p, true, true), s = nextProjectStep(ctx, i.project, i);
    console.log(`  ${p.name} yard ${i.aboutId} seen ${((w.tick - b.seen) / 2400).toFixed(2)} days ago; belief items ${JSON.stringify(b.items)} inputs ${JSON.stringify(b.ops?.inputs)} output ${JSON.stringify(b.ops?.output)} | counted wood ${knownTextileStock(w, p, b, 'wood')} planks ${knownTextileStock(w, p, b, 'planks')} handles ${knownTextileStock(w, p, b, 'handles')} | step ${s.phase} ${s.node.item} x${s.quantity} of node x${s.node.quantity} | obs ${JSON.stringify(b.stockObservation)?.slice(0, 260)}`);
    console.log('     offered: ' + ctx.options.filter((o) => /yard|handcart|wood/i.test(o.label + o.goal)).slice(0, 6).map((o) => `${o.key} ${o.label} ${o.util.toFixed(1)}`).join(' ; ') + ' || blocked: ' + ctx.blocked.filter((o) => /yard|handcart|handles|planks/i.test(o.label + o.goal)).slice(0, 6).map((o) => `${o.label}: ${o.blocked}`).join(' ; '));
  }
  if (hashWorld(w) !== h) throw new Error('changed');
  // on a throwaway copy: the same person, their record of the bench counted as planRecipe counts it (site_supply.ts benchStock), and the step that follows
  const c = deserializeWorld(readFileSync(f, 'utf8'));
  for (const p of c.persons) for (const i of p.intentions) if (p.alive && i.makes === 'cart' && i.project && i.status === 'active') {
    const b = p.beliefs[i.aboutId]; const old = b.items ?? {}; const now: Record<string, number> = { ...old };
    for (const k of ['wood', 'planks', 'handles']) { const n = benchStock(c, b, k as never, (old as any)[k] ?? 0, p); if (n > 0) now[k] = n; }
    const at = nextProjectStep(generateOptions(c, p, true, true), i.project, i);
    b.items = now as never; const s = nextProjectStep(generateOptions(c, p, true, true), i.project, i);
    console.log(`  COPY ${p.name}: ${at.phase} ${at.node.item} x${at.quantity} becomes ${s.phase} ${s.node.item} x${s.quantity} (counted ${JSON.stringify({ wood: now.wood, planks: now.planks, handles: now.handles })})`);
  }
}
