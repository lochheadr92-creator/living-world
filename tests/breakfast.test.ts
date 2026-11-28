import { expect, it } from 'vitest';
import { addPerson, building, done, learn, stage } from './helpers/kit';
import { startActivity } from '../src/sim/activities';
import { generateOptions } from '../src/sim/decision';
import { consume, conservationReport } from '../src/sim/economy';
import { perceive } from '../src/sim/perception';
import { relOf } from '../src/sim/relations';
import { stepWorld } from '../src/sim/world';
import { serializeWorld, deserializeWorld } from '../src/app/save';

function family(portions: number, version = 286) {
  const s = stage('breakfast-family'), w = s.w;
  w.settings.dynamics = 'rich';
  w.settings.rulesVersion = version;
  const needs = {hunger: 70, thirst: 100, energy: 100, traits: {sociability: 1, generosity: 1}};
  const host = addPerson(s, 'Ada', 42, 24, needs);
  const guest = addPerson(s, 'Bea', 44, 24, {...needs, hh: host.hhId});
  const home = building(s,'hut',44,22,host.hhId,{bread:portions});
  w.households.find(h => h.id === host.hhId)!.homeId = home.id;
  done(s);
  for (const p of [host,guest]) {
    learn(w,p,home); perceive(w,p); p.nextThink = 99999;
  }
  relOf(guest,host.id).affinity = 100;
  relOf(host,guest.id).affinity = 100;
  return {w,host,guest,home};
}
it('only offers breakfast with food for two and a portion left at home', () => {
  for (const [n,version,offered] of [[2,286,false],[3,285,false],[3,286,true]] as const) {
    const {w,host} = family(n,version);
    expect(generateOptions(w,host,true,true).options.some(o => o.key.startsWith('breakfast:'))).toBe(offered);
  }
});
it('two housemates share real breakfast at home and retain the accepted invitation through save/load', () => {
  const {w,host,guest,home} = family(3);
  const options = (p:typeof host) => generateOptions(w,p,true,true).options;
  const invite = options(host).find(o=>o.key.startsWith('breakfast:'))!;
  startActivity(w,host,invite.make!()!);
  for(let i=0;i<300&&!w.meals.some(m=>m.accepted.includes(guest.id));i++) stepWorld(w);
  const meal = w.meals.find(m=>m.breakfast)!;
  expect(meal?.accepted).toContain(guest.id);
  expect(deserializeWorld(serializeWorld(w)).meals.find(m=>m.id===meal.id)?.breakfast).toBe(true);
  for(let i=0;i<500&&meal.status!=='done'&&meal.status!=='cancelled';i++){
    for (const [p,kind] of [[host,'host_meal'],[guest,'attend_meal']] as const) {
      if(!p.activity){
        const o=options(p).find(candidate=>candidate.kind===kind);
        if(o)startActivity(w,p,o.make!()!);
      }
    }
    stepWorld(w);
  }
  expect(meal.end).toBe('2 ate together');
  expect(home.store.items.bread).toBe(1);
  expect(w.events.some(e=>e.text.includes('hosted a shared breakfast'))).toBe(true);
  expect(conservationReport(w).ok).toBe(true);
});

it('cancels breakfast when food is spent after the invitation', () => {
  const {w,host,guest,home} = family(3);
  const invite = generateOptions(w,host,true,true).options.find(o=>o.key.startsWith('breakfast:'))!;
  startActivity(w,host,invite.make!()!);
  for(let i=0;i<300&&!w.meals.some(m=>m.accepted.includes(guest.id));i++) stepWorld(w);
  const meal = w.meals.find(m=>m.breakfast)!;
  expect(meal.accepted).toContain(guest.id);
  consume(w,home.store.items,'bread',1,'household spent a portion');
  for(let i=0;i<500&&meal.status!=='cancelled';i++) {
    if(!host.activity){
      const lay = generateOptions(w,host,true,true).options.find(o=>o.kind==='host_meal');
      if(lay) startActivity(w,host,lay.make!()!);
    }
    stepWorld(w);
  }
  expect(meal.status).toBe('cancelled');
  expect(meal.ate).toEqual([]);
  expect(home.store.items.bread).toBe(2);
  expect(conservationReport(w).ok).toBe(true);
});
