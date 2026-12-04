import {expect,it} from 'vitest';
import {hungryHarvestScene} from './helpers/hungry_harvest';
import {addPerson,building,done} from './helpers/kit';
import {decide,generateOptions} from '../src/sim/decision';
import {observe} from '../src/sim/knowledge';
import {startActivity,stepActivity} from '../src/sim/activities';
import {deserializeWorld,serializeWorld} from '../src/app/save';
import {conservationReport,invRoom} from '../src/sim/economy';
import {DAY} from '../src/sim/constants';
import type {World,Person} from '../src/sim/types';

import type {Option} from '../src/sim/optutil';

function complete(w:World,p:Person,o:Option){
  const a=o.make!()!;
  startActivity(w,p,a);
  finishActivity(w,p);
}
function finishActivity(w:World,p:Person){
  for(let n=0;n<1000&&p.activity;n++){w.tick++;stepActivity(w,p);}
  expect(p.activity).toBeFalsy();
}
it('uses a failed visit to prepare at a known store and bring home grain',()=>{
  const {s,w,p,plot}=hungryHarvestScene(309,{wood:5,water:1,seeds:1});
  p.needs.hunger=95;
  const store=building(s,'storehouse',38,40);
  observe(w,p,store);
  plot.seedStock=0; // changed after Ada saw seed; preserve her earlier observation
  done(s);
  // Before departure Ada still remembers the seed she saw at the previous visit.
  p.beliefs[plot.id].cropSeeds=1;
  expect(invRoom(w,p,'seeds')).toBe(1);
  const choices=()=>generateOptions(w,p,true,true).options;
  complete(w,p,choices().find(o=>o.kind==='harvest')!);
  expect(p.lastResult?.outcome).toBe('failed');
  expect(p.beliefs[plot.id].cropSeeds).toBe(0);
  const copy=deserializeWorld(serializeWorld(w));
  const restored=copy.byId.get(p.id) as Person;
  expect(restored.beliefs[plot.id].cropSeeds).toBe(0);
  const without=deserializeWorld(serializeWorld(w));
  const uninformed=without.byId.get(p.id) as Person;
  delete uninformed.beliefs[plot.id].cropSeeds;
  decide(without,uninformed,'test');
  decide(copy,restored,'test');
  expect(uninformed.activity?.kind).toBe('harvest');
  expect(restored.activity?.kind).toBe('deposit');
  expect(choices().some(o=>o.kind==='harvest')).toBe(false);
  const deposit=choices().find(o=>o.kind==='deposit'&&o.goal.includes('grain in the field'));
  expect(deposit).toBeDefined();
  decide(w,p,'test');
  expect(p.activity?.kind).toBe('deposit');
  finishActivity(w,p);
  expect(store.store.items.wood).toBeGreaterThan(0);
  expect(p.inv.wood).toBeGreaterThan(0); // leaves the wood needed for the outstanding tool
  decide(w,p,'test');
  expect(p.activity?.kind).toBe('harvest');
  finishActivity(w,p);
  expect(p.inv.grain).toBeGreaterThan(0);
  expect(conservationReport(w).ok).toBe(true);
});
it('preserves unknown, stale, and refreshed seed opportunities and older rules',()=>{
  for(const version of [306,307,308,309]){
    const {w,p,plot}=hungryHarvestScene(version,{wood:5,water:1,seeds:1});
    p.needs.hunger=95;
    const offered=()=>generateOptions(w,p,true,true).options.some(o=>o.kind==='harvest');
    plot.seedStock=0;
    expect(offered()).toBe(true);
    observe(w,p,plot);
    expect(offered()).toBe(version<309);
    w.tick+=DAY;
    expect(offered()).toBe(true);
    plot.seedStock=1;observe(w,p,plot);
    expect(offered()).toBe(true);
  }
});

it('makes the same rule available to both household members while respecting what each has seen',()=>{
  const inv={wood:5,water:1,seeds:1};
  const {s,w,p,plot}=hungryHarvestScene(undefined,{...inv});
  const neighbour=addPerson(s,'Bea',40,40,{hh:p.hhId,age:43,hunger:95,inv:{...inv}});
  p.needs.hunger=95;
  observe(w,neighbour,plot);
  const harvestOffered=(farmer:Person)=>generateOptions(w,farmer,true,true).options
    .some(option=>option.kind==='harvest'&&option.targetId===plot.id);
  expect(harvestOffered(p)).toBe(true);
  expect(harvestOffered(neighbour)).toBe(true);
  plot.seedStock=0;
  observe(w,p,plot);
  expect(harvestOffered(p)).toBe(false);
  expect(harvestOffered(neighbour)).toBe(true);
  observe(w,neighbour,plot);
  expect(harvestOffered(neighbour)).toBe(false);
});
