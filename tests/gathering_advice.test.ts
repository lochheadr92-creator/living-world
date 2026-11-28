import { expect, it } from 'vitest';
import { serializeWorld, deserializeWorld } from '../src/app/save';
import { newActivity, startActivity } from '../src/sim/activities';
import { DAY } from '../src/sim/constants';
import { generateOptions } from '../src/sim/decision';
import { eveningFireWork, FIRE_TICKS } from '../src/sim/evening_fire';
import { tellGatheringPlace } from '../src/sim/gathering_advice';
import { delBelief } from '../src/sim/knowledge';
import { makeSource } from '../src/sim/sources';
import { stepWorld } from '../src/sim/world';
import { addPerson, building, done, learn, stage } from './helpers/kit';

function scene() {
  const s=stage('remembered-berry-bush'),w=s.w;
  w.settings.dynamics='rich';w.settings.rulesVersion=290;
  const elder=addPerson(s,'Mara',41,30,{age:68});
  const younger=addPerson(s,'Pia',42,31,{age:20,hunger:40,inv:{}});
  const fire=building(s,'fire',42,29);
  const bush=makeSource(w,'berry_bush',24,30,6);
  done(s);learn(w,elder,bush);delBelief(younger,bush.id);
  return {w,elder,younger,fire,bush};
}
it('a younger listener follows an elder’s fireside direction and discovers the actual stock',()=>{
  const {w,elder,younger,fire,bush}=scene();
  for(const p of [elder,younger]){
    const a=newActivity(w,p,{kind:'wander',label:'Sitting by the fire',goal:'company',here:true,utility:20,minCommit:90,maxTicks:600})!;
    a.data.evening='fire';a.data.fireId=fire.id;startActivity(w,p,a);a.duration=FIRE_TICKS;a.progress=Math.floor(FIRE_TICKS/2);
  }
  expect(eveningFireWork(w,elder,elder.activity!)).toBe(true);
  expect(younger.beliefs[bush.id].from).toBe(elder.id);
  expect(deserializeWorld(serializeWorld(w)).persons.find(p=>p.id===younger.id)?.gatheringAdvice?.source).toBe(bush.id);
  w.tick+=DAY/3;
  const option=generateOptions(w,younger,true,true).options.find(o=>o.kind==='gather'&&o.targetId===bush.id);
  expect(option?.parts.some(([why])=>why.includes('Mara recommended'))).toBe(true);
  startActivity(w,younger,option!.make!()!);
  // The earlier sight was genuine. By the time the listener walks there the source has been picked.
  bush.amount=0;
  younger.nextThink=w.tick+1000;
  for(let i=0;i<450 && younger.gatheringAdvice;i++)stepWorld(w);
  expect(younger.gatheringAdvice).toBeUndefined();
  const arrival=w.events.find(e=>e.text.includes('Mara recommended and found'));
  expect(bush.amount).toBe(1); // One unit grew back during the walk.
  expect(arrival?.text).toContain('Mara recommended and found little left');
});
it('requires a firsthand productive sight, an older teller and current rules',()=>{
  const {w,elder,younger,bush}=scene();
  w.settings.rulesVersion=289;
  expect(tellGatheringPlace(w,elder,younger)).toBe(false);
  w.settings.rulesVersion=290;elder.beliefs[bush.id].src='told';
  expect(tellGatheringPlace(w,elder,younger)).toBe(false);
  expect(tellGatheringPlace(w,younger,elder)).toBe(false);
});
