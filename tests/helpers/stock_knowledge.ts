// STAGED stock-evidence fixture. It proves an information contract, not ordinary-world activation.
import { addPerson, building, done, stage } from './kit';
import { makeHousePile } from '../../src/sim/buildings';
import { newCart } from '../../src/sim/carts';
import { addItem, weightOf } from '../../src/sim/economy';
import { observe } from '../../src/sim/knowledge';
import { makeSource } from '../../src/sim/sources';
import { mintTool } from '../../src/sim/tools';
import type { Items } from '../../src/sim/types';

export function stockFixture(version = 342, stock: Items = { grain: 12 }, fullStock?: Items) {
  const s = stage('stock-evidence-contract'), { w } = s;
  w.settings.dynamics = 'rich'; w.settings.rulesVersion = version; w.settings.immigration = true;
  w.tick = 1200; w.light = 0.9;
  Object.assign(w.weather, { temp: 12, rain: 0, storm: 0, kind: 'clear', nextChange: 5000 });
  const p = addPerson(s, 'Reader', 20.5, 62.5, { sex: 'f', age: 30, hunger: 35, thirst: 85, energy: 75, inv: { grain: 1 } });
  const teller = addPerson(s, 'Teller', 22.5, 62.5, { sex: 'm', age: 30, hunger: 90, thirst: 90, energy: 90 });
  const kin = addPerson(s, 'Kin', 70.5, 30.5, { hh: p.hhId, age: 30, hunger: 90, thirst: 90, energy: 90 });
  const stranger = addPerson(s, 'Stranger', 70.5, 32.5, { age: 30, hunger: 90, thirst: 90, energy: 90 });
  const home = building(s, 'hut', 20, 60, p.hhId, { grain: 1, berries: 2 });
  w.households.find(h => h.id === p.hhId)!.homeId = home.id;
  const ownCellar = building(s, 'cellar', 24, 60, p.hhId, { grain: 9, fish: 4 });
  const workshop = building(s, 'smithy', 16, 60, teller.hhId, { charcoal: 5, iron: 3 });
  const theirs = building(s, 'cellar', 24, 64, teller.hhId, { grain: 9, fish: 4 });
  const shared = building(s, 'storehouse', 18, 66, 0, stock);
  const empty = building(s, 'storehouse', 16, 64);
  const unseen = building(s, 'hut', 28, 60, teller.hhId, { fish: 7 });
  const full = building(s, 'storehouse', 25, 66);
  const contents = fullStock ?? { grain: full.store.cap - weightOf({ wood: 5 }), wood: 5 };
  for (const k of Object.keys(contents) as (keyof Items)[]) addItem(full.store.items, k, contents[k] ?? 0);
  const cart = newCart(w, 20.5, 64.5, p.hhId);
  addItem(cart.load, 'wood', 10);
  const pile = makeHousePile(w, 20, 65, { fish: 5 }, 'staged stock heap');
  if (!pile) throw new Error('Staged pile was not created');
  const bush = makeSource(w, 'berry_bush', 22, 64, 6);
  // Textile goods have physical tool records as well as finite item counts.
  const garments = shared.store.items.garment ?? 0;
  if (garments) { delete shared.store.items.garment; for (let i = 0; i < garments; i++) mintTool(w, 'garment', 0, 0, shared.id, shared.store.items, p.id, 'staged starting textile', false); }
  done(s);
  // Each open place is within ordinary sense range; only the distant hut interior remains unseen.
  for (const e of [home, ownCellar, workshop, theirs, shared, empty, unseen, full, cart, pile, bush]) observe(w, p, e);
  return { ...s, p, teller, kin, stranger, home, ownCellar, workshop, theirs, shared, empty, unseen, full, cart, pile, bush };
}
