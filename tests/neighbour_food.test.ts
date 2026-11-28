import { expect, it } from 'vitest';
import { deserializeWorld, serializeWorld } from '../src/app/save';
import { startActivity } from '../src/sim/activities';
import { DAY } from '../src/sim/constants';
import { learnDeath } from '../src/sim/death_knowledge';
import { generateOptions } from '../src/sim/decision';
import { conservationReport, produce } from '../src/sim/economy';
import { needsNeighbourFood, pantryAnswer } from '../src/sim/neighbour_food';
import { perceive } from '../src/sim/perception';
import { relOf } from '../src/sim/relations';
import { stepWorld } from '../src/sim/world';
import { addPerson, building, done, learn, stage } from './helpers/kit';

function scene(generosity: number, stock = 5) {
  const s = stage('food-next-door'), w = s.w;
  w.settings.dynamics = 'rich';
  w.settings.rulesVersion = 288;
  const a = addPerson(s,'Bo',42,24,{inv:{},hunger:88});
  const b = addPerson(s,'Lena',44,24,{inv:{},traits:{generosity},hunger:95,thirst:95,energy:95});
  const home = building(s,'hut',44,22,b.hhId,{bread:stock});
  w.households.find(h => h.id === b.hhId)!.homeId = home.id;
  done(s);
  for (const p of [a,b]) {
    learn(w,p,home); perceive(w,p); p.nextThink = 99999;
  }
  relOf(b,a.id).affinity = generosity === 1 ? 100 : 25;
  return {w,a,b,home};
}
it.each([true,false])('a family with no hall or home can receive a pantry portion, gift=%s', gift => {
  const {w,a,b,home} = scene(gift ? 1 : 0.25);
  const options = () => generateOptions(w,a,true,true).options;
  const ask = options().find(o => o.key.endsWith(':pantry'));
  expect(ask).toBeDefined();
  startActivity(w,a,ask!.make!()!);
  for(let i=0;i<450 && !w.requests.some(r=>r.status==='fulfilled');i++) stepWorld(w);
  expect(home.store.items.bread).toBe(4);
  expect(a.inv.bread).toBe(1);
  expect(a.cooldowns.askPantry).toBeGreaterThan(w.tick);
  expect(Boolean(a.foodLoan)).toBe(!gift);
  expect(conservationReport(w).ok).toBe(true);
  if(gift) return;
  expect(deserializeWorld(serializeWorld(w)).persons.find(p=>p.id===a.id)?.foodLoan).toEqual(a.foodLoan);
  for(let i=0;i<200 && a.convId;i++) stepWorld(w);
  w.tick += DAY;
  produce(w,a.inv,100,'fruit',5,'fresh food for repayment');
  perceive(w,a);
  const repay = options().find(o=>o.key.endsWith(':repay-food'));
  expect(repay).toBeDefined();
  startActivity(w,a,repay!.make!()!);
  for(let i=0;i<450 && a.foodLoan;i++) stepWorld(w);
  expect(a.foodLoan).toBeUndefined();
  expect(w.events.some(e=>e.text.includes('repaid Lena'))).toBe(true);
  expect(conservationReport(w).ok).toBe(true);
});
it('protects the neighbour’s remaining food and checks place and meal eligibility',()=>{
  const {w,a,b,home}=scene(1,2);
  expect(pantryAnswer(w,b,a,home.id,1)).toEqual({kind:'decline',reason:'own_need'});
  a.x+=20;
  expect(pantryAnswer(w,b,a,home.id,1)).toEqual({kind:'decline',reason:'no_place'});
  w.meals.push({host:b.id,accepted:[a.id],status:'gathering'} as typeof w.meals[number]);
  expect(needsNeighbourFood(w,a)).toBe(false);
  w.meals.length=0;
  w.settings.rulesVersion=287;
  expect(needsNeighbourFood(w,a)).toBe(false);
});

it('refuses a second loan and releases the obligation when the borrower learns of the lender’s death',()=>{
  const {w,a,b,home}=scene(0.25);
  a.foodLoan={lender:b.id,at:w.tick};
  expect(pantryAnswer(w,b,a,home.id,0.5)).toEqual({kind:'decline',reason:'committed'});
  relOf(a,b.id);
  learnDeath(w,a,{id:b.id,name:b.name,hhId:b.hhId,tick:w.tick},'witness');
  expect(a.foodLoan).toBeUndefined();
});
