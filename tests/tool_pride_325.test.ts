import { deepHash } from './helpers/golden';
import {it,expect} from 'vitest';
import {addPerson,building,done,stage} from './helpers/kit';
import {serializeWorld,deserializeWorld} from '../src/app/save';
import {handlerOf,newActivity} from '../src/sim/activities';
import {lendTool,breakTool,wearFor} from '../src/sim/tools';
import {DAY} from '../src/sim/constants';
import {think,thoughtsOf,moodWeight,setMoodEffects} from '../src/sim/mood';
import {hashWorld,stepWorld} from '../src/sim/world';
import {toolRecipe} from '../src/sim/wooden_spear';
import {completedTool,successfulUse} from '../src/sim/tool_pride';
import {createWorld} from '../src/sim/factory';
import {currentWorldSettings} from '../src/sim/profiles';

function setup(version=325){
 const s=stage('pride'), w=s.w;
 w.settings.rulesVersion=version; w.settings.dynamics='rich';
 const b=building(s,'fire',40,43);
 const p=addPerson(s,'Ada',41,44,{age:35}), q=addPerson(s,'Bo',43,44,{age:35});
 done(s);
 const craft=()=>{
  const r=toolRecipe(w,'axe');
  p.inv={wood:r.wood,stone:r.stone};
  const a=newActivity(w,p,{kind:'craft',label:'axe',goal:'axe',targetId:b.id,data:{tool:'axe'}});
  const h=handlerOf('craft')!;
  expect(h.begin!(w,p,a)).toBeUndefined();
  a.progress=a.duration-2;
  expect(h.work(w,p,a)).toBe('continue');
  return ()=>h.work(w,p,a);
 };
 return {w,p,q,craft};
}
it('requires paid completed work and preserves old rules',()=>{
 for(const version of [324,325]){
  const {w,p,craft}=setup(version);
  const fail=craft();p.inv={};expect(fail()).toMatch(/^fail/);
  const finish=craft();expect(p.workmanship).toBeUndefined();
  expect(finish()).toBe('done');
  expect(p.inv.wood??0).toBe(0);expect(p.inv.stone??0).toBe(0);
  const t=w.tools.at(-1)!;expect(t.maker).toBe(p.id);
  expect(p.workmanship?.ids).toEqual(version===325?[t.id]:undefined);
  if(version===325){
   expect(thoughtsOf(w,p)[0]).toEqual({value:4,why:'Finished making an axe. (24h left)'});
   expect(moodWeight(p,'drink')).toBe(1);
   try {setMoodEffects(false);expect(moodWeight(p,'craft')).toBe(1)} finally {setMoodEffects(true)}
   w.tick+=DAY/2;expect(thoughtsOf(w,p)[0].value).toBe(2);
   w.tick+=DAY/2;expect(thoughtsOf(w,p)).toEqual([]);
  }
 }
});
it('requires successful local observed use, then consumes the single opportunity across saves',()=>{
 const {w,p,q,craft}=setup();craft()();
 const t=w.tools.at(-1)!;
 successfulUse(w,p,t);
 expect(lendTool(w,t,p,q,w.tick+DAY)).toBe(true);
 expect(deserializeWorld(serializeWorld(w)).tools.at(-1)?.holder).toBe(q.id);
 const x=p.x;p.x+=20;wearFor(w,q,'chop',5);p.x=x;
 p.pose='sleep';wearFor(w,q,'chop',5);p.pose='stand';
 const cell=Math.floor(p.y)*w.W+42;
 w.solid[cell]=1;wearFor(w,q,'chop',5);w.solid[cell]=0;
 p.workmanship!.ids=[];wearFor(w,q,'chop',5);p.workmanship!.ids=[t.id];
 wearFor(w,q,'chop',0);expect(t.prideWitnessed).toBeUndefined();
 wearFor(w,q,'chop',5);expect(t.prideWitnessed).toBe(true);
 expect(thoughtsOf(w,p).some(a=>a.why.includes('using the axe I made'))).toBe(true);
 w.tick+=100;
 const back=deserializeWorld(serializeWorld(w));
 expect(deepHash(back)).toBe(deepHash(w));
 wearFor(back,back.persons.find(a=>a.id===q.id)!,'chop',5);
 wearFor(w,q,'chop',5);expect(p.workmanship?.sightings).toHaveLength(1);
 for(let i=0;i<60;i++){stepWorld(w);stepWorld(back)}
 expect(deepHash(back)).toBe(deepHash(w));
 breakTool(w,t,'broken');expect(deepHash(deserializeWorld(serializeWorld(w)))).toBe(deepHash(w));
});
it('protects grief at capacity and discards pride before legacy thoughts',()=>{
 const {w,p,craft}=setup();
 think(w,p,'lost:42',-50,5*DAY,'bereaved');
 for(let i=0;i<12;i++)think(w,p,'a'+i,-1,DAY,'hardship');
 craft()();expect(p.mood?.thoughts).toHaveLength(14);
 think(w,p,'hurt',-12,DAY,'hurt');craft()();
 expect(p.mood?.thoughts[0].value).toBe(-50);
 expect(p.mood?.thoughts.some(t=>t.kind.startsWith('pride'))).toBe(false);
 w.tick+=DAY;craft()();expect(p.mood?.thoughts).toHaveLength(2);
});
it('bounds identity and rolling repeats without weakening the first reward',()=>{
 const {w,p,craft}=setup();craft()();
 const t=w.tools.at(-1)!;completedTool(w,p,t);expect(p.workmanship?.completions).toHaveLength(1);
 w.tick+=10;craft()();expect(p.mood?.thoughts[0].value).toBe(4);
 w.tick+=DAY-11;craft()();expect(p.mood?.thoughts[0].value).toBe(1);
 for(let i=0;i<16;i++)craft()();
 expect(p.workmanship?.ids).toHaveLength(14);expect(p.workmanship?.ids).not.toContain(t.id);
 expect(p.workmanship?.completions).toHaveLength(3);
});
it('observer leaves ordinary continuation unchanged',()=>{
 const w=createWorld(currentWorldSettings('normal','meadow')), b=deserializeWorld(serializeWorld(w));
 let count=0;w.hooks={onMoodChoice:()=>{count++}};
 for(let i=0;i<300;i++){stepWorld(w);stepWorld(b)}
 expect(count).toBeGreaterThan(0);expect(deepHash(w)).toBe(deepHash(b));
});
