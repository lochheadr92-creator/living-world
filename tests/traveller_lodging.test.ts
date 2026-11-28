import { expect, it } from 'vitest';
import { serializeWorld, deserializeWorld } from '../src/app/save';
import { moveSpeed, startActivity } from '../src/sim/activities';
import { DAY, START_FRAC, SUNSET } from '../src/sim/constants';
import { generateOptions } from '../src/sim/decision';
import { conservationReport } from '../src/sim/economy';
import { perceive } from '../src/sim/perception';
import { relOf } from '../src/sim/relations';
import { answerLodging, lateForHome } from '../src/sim/traveller_lodging';
import { stepWorld } from '../src/sim/world';
import { addPerson, building, done, learn, stage } from './helpers/kit';

function scene() {
  const s=stage('overnight-lodging'),w=s.w;
  w.settings.dynamics='rich'; w.settings.rulesVersion=289;
  const guest=addPerson(s,'Pia',42,24,{hunger:90,thirst:90,energy:76});
  const host=addPerson(s,'Lena',44,24,{hunger:90,thirst:90,energy:85,traits:{generosity:1}});
  const home=building(s,'hut',44,22,host.hhId,{bread:5});
  const distant=building(s,'hut',14,22,guest.hhId);
  w.households.find(h=>h.id===host.hhId)!.homeId=home.id;
  w.households.find(h=>h.id===guest.hhId)!.homeId=distant.id;
  done(s);
  w.tick=Math.round((SUNSET-START_FRAC)*DAY)-65;
  for(const p of [guest,host]) { learn(w,p,home,distant); perceive(w,p); p.nextThink=99999; }
  relOf(host,guest.id).affinity=95;
  return {s,w,guest,host,home,distant};
}
it('bases lodging on whether the known home is reachable before sunset',()=>{
  const {w,guest,distant}=scene(),speed=moveSpeed(w,guest);
  expect(lateForHome(w,guest,speed)).toBe(true);
  w.tick-=200;
  expect(lateForHome(w,guest,speed)).toBe(false);
  w.tick+=200;
  guest.x=distant.x+4;
  expect(lateForHome(w,guest,speed)).toBe(false);
});
it('hands over supper, admits the guest to a real bed, resumes there and releases it after sleep',()=>{
  const {w,guest,host,home}=scene();
  const options=()=>generateOptions(w,guest,true,true).options;
  const ask=options().find(o=>o.key.endsWith(':lodging'));
  expect(ask).toBeDefined();
  startActivity(w,guest,ask!.make!()!);
  for(let i=0;i<320 && !guest.lodging;i++) stepWorld(w);
  expect(guest.lodging?.host).toBe(host.id);
  expect(guest.foodLoan?.lender).toBe(host.id);
  expect(home.store.items.bread).toBe(4);
  for(let i=0;i<160 && guest.convId;i++) stepWorld(w);
  if(!guest.indoors && guest.activity?.targetId!==home.id) {
    const bed=options().find(o=>o.key.startsWith('guest-bed:'));
    expect(bed).toBeDefined();
    startActivity(w,guest,bed!.make!()!);
  }
  for(let i=0;i<220 && !guest.lodging?.slept;i++) stepWorld(w);
  expect(guest.indoors).toBe(home.id);
  expect(guest.activity?.kind).toBe('sleep');
  expect(w.events.some(e=>e.text.includes('as a guest in Lena'))).toBe(true);
  const copy=deserializeWorld(serializeWorld(w));
  expect(copy.persons.find(p=>p.id===guest.id)?.indoors).toBe(home.id);
  for(let i=0;i<1600 && guest.indoors===home.id;i++) stepWorld(w);
  expect(guest.indoors).not.toBe(home.id);
  expect(guest.lodging).toBeUndefined();
  expect(conservationReport(w).ok).toBe(true);
});
it('turns a traveller away if residents fill the beds, even when residents are outside',()=>{
  const {w,s,guest,host,home}=scene();
  for(const name of ['Bo','Bea','Cal']) addPerson(s,name,44,26,{hh:host.hhId});
  expect(answerLodging(w,host,guest,home.id,1)).toEqual({accepted:false,text:'We have no spare bed tonight.'});
  expect(home.store.items.bread).toBe(5);
});
