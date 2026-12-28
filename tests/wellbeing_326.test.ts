import { deepHash } from './helpers/golden';
import {it,expect} from 'vitest';
import {stage,addPerson,done,give} from './helpers/kit';
import {serializeWorld,deserializeWorld} from '../src/app/save';
import {createWorld} from '../src/sim/factory';
import {currentWorldSettings} from '../src/sim/profiles';
import {stepWorld,hashWorld} from '../src/sim/world';
import {DAY} from '../src/sim/constants';
import {relOf} from '../src/sim/relations';
import {newActivity} from '../src/sim/activities';
import {think,thoughtsOf,lift,allocation,updateMood} from '../src/sim/mood';
import {completedTool} from '../src/sim/tool_pride';
import {chat,compliment,made,used,dress,repaired,sleepTick,woke,wellbeingTick,sowed,harvested,personalGift} from '../src/sim/wellbeing';
import type {Conversation,Person} from '../src/sim/types';
function setup(v=326){
  const s=stage('verified-wellbeing'),w=s.w;
  w.settings.rulesVersion=v;w.settings.dynamics='rich';
  const p=addPerson(s,'Jo',40,40,{age:29}),q=addPerson(s,'May',41,40,{age:31});
  done(s);
  for(const x of [p,q]){
    x.traits.diligence=.5;
    for(const key of Object.keys(x.needs) as (keyof Person['needs'])[])x.needs[key]=90;
  }
  relOf(p,q.id).affinity=40;relOf(q,p.id).affinity=40;
  w.tick=DAY;
  const c:Conversation={id:1,a:p.id,b:q.id,purpose:'chat',start:w.tick-110,end:w.tick,phase:1,nextAt:w.tick,requestId:0,data:{}};
  return {w,p,q,c};
}
const keys=(p:Person)=>p.mood?.thoughts.map(t=>t.kind)??[];
it('does not give 325 a new memory, new caps or first bonus',()=>{
  const {w,p,q,c}=setup(325);
  const t=give(w,p,'axe');completedTool(w,p,t);used(w,p,t);chat(w,c,p,q,10,10);
  expect(p.wellbeing).toBeUndefined();
  expect(p.mood?.thoughts[0].value).toBe(4);
  expect(keys(q)).toEqual([]);
});
it('applies caps after decay and leaves grief untouched',()=>{
  const {w,p}=setup();
  think(w,p,'lost:99',-50,DAY,'grief');
  for(const cat of ['comfort','bond','fun','pride'] as const)lift(w,p,cat,'fixture',12,DAY,'test');
  expect(allocation(w,p.mood!.thoughts)).toEqual([-50,8,12,5,0]);
  expect(thoughtsOf(w,p).reduce((a,b)=>a+b.value,0)).toBe(-25);
  expect(lift(w,p,'comfort','fixture',1,DAY,'weaker',undefined,0)).toBe(false);
  w.tick+=DAY/2;
  expect(allocation(w,p.mood!.thoughts)).toEqual([-25,6,6,6,6]);
});
it('only evicts weaker minor thoughts and never grief',()=>{
  const {w,p}=setup();
  for(let i=0;i<13;i++)think(w,p,'lost:'+i,-20,DAY,'grief');
  lift(w,p,'fun','view',1,100,'view');
  expect(lift(w,p,'bond','support',4,DAY,'supported')).toBe(true);
  expect(keys(p)).not.toContain('lift:fun:view');
  expect(keys(p).filter(k=>k.startsWith('lost:'))).toHaveLength(13);
});
it('requires a known maker, visible object and real chat, with a two-way cooldown',()=>{
  const {w,p,q,c}=setup();
  const t=give(w,q,'axe');
  p.seen=[{id:q.id,carrying:['axe']} as Person['seen'][number]];
  const tryIt=()=>Array.from({length:80},(_,i)=>i+1).some(id=>compliment(w,{...c,id},p,q));
  expect(tryIt()).toBe(false);
  made(w,q,t);q.x+=10;expect(tryIt()).toBe(false);q.x-=10;
  p.needs.thirst=1;expect(tryIt()).toBe(false);p.needs.thirst=95;
  const trust=q.relations[p.id].trust;
  expect(tryIt()).toBe(true);expect(tryIt()).toBe(false);
  expect(q.relations[p.id].trust).toBe(trust);
  expect(q.relations[p.id].affinity).toBe(42);
  expect(keys(q)).toContain('lift:recognition:craft');
  const b=deserializeWorld(serializeWorld(w));
  expect(deepHash(b)).toBe(deepHash(w));
  expect(b.persons.find(a=>a.id===p.id)?.wellbeing?.receipts).toHaveLength(1);
  w.tick+=3*DAY;expect(tryIt()).toBe(false);
});
it('does not infer ownership from holding a loan or sharing a household',()=>{
  const {w,p,q,c}=setup();
  const t=give(w,q,'toy');
  p.seen=[{id:q.id,carrying:['toy']} as Person['seen'][number]];
  personalGift(w,p,q,t);
  t.loan={lender:p.id,borrower:q.id,due:w.tick+DAY};
  for(let id=1;id<50;id++)expect(compliment(w,{...c,id},p,q)).toBe(false);
  t.loan=null;
  expect(Array.from({length:50},(_,id)=>compliment(w,{...c,id},p,q)).some(Boolean)).toBe(true);
  expect(keys(q)).toContain('lift:recognition:gift');
});
it('requires sustained bedding use and recovered energy, never a brief nap',()=>{
  const {w,p}=setup();
  const t=give(w,p,'bedding');t.textile!.equipped=true;
  const a=newActivity(w,p,{kind:'sleep',label:'Sleep',goal:'Sleep',data:{energy0:40}});
  p.pose='sleep';
  for(let i=0;i<100;i++){a.progress++;sleepTick(w,p,a);w.tick++}
  woke(w,p,a);expect(keys(p)).toEqual([]);
  a.progress=0;
  for(let i=0;i<250;i++){a.progress++;sleepTick(w,p,a);w.tick++}
  woke(w,p,a);expect(keys(p)).toContain('lift:comfort:bed');
  expect(keys(p)).not.toContain('lift:home:settled');
});
it('awards a real recovery once, keeping the original hardship',()=>{
  const {w,p}=setup();w.tick+=30-p.id%30;
  p.needs.hunger=5;wellbeingTick(w,p);updateMood(w,p);
  w.tick+=30;p.needs.hunger=75;wellbeingTick(w,p);
  expect(keys(p)).toEqual(expect.arrayContaining(['hungry','lift:relief:shortage']));
  const until=p.mood!.thoughts.at(-1)!.until;
  w.tick+=30;p.needs.hunger=1;wellbeingTick(w,p);
  w.tick+=30;p.needs.hunger=90;wellbeingTick(w,p);
  expect(p.mood!.thoughts.at(-1)!.until).toBe(until);
});
it('tracks only actual planting, clothing use and bounded attachment',()=>{
  const {w,p}=setup();
  sowed(w,p,1);harvested(w,p,1,w.tick-1,2);expect(keys(p)).toEqual([]);
  harvested(w,p,1,w.tick,3);expect(keys(p)).toContain('lift:pride:harvest');
  const t=give(w,p,'garment');dress(w,p,t,false);expect(t.wornOnce).toBe(true);
  repaired(w,p,t);dress(w,p,t,false);expect(t.freshlyMended).toBeUndefined();
  for(let i=0;i<9;i++){const x=give(w,p,'axe');made(w,p,x);used(w,p,x);used(w,p,x)}
  expect(p.wellbeing?.objects).toHaveLength(5);
  expect(p.wellbeing?.objects.every(o=>o.uses<=1)).toBe(true);
});
it('keeps the same ordinary world under observation across save and continuation',()=>{
  const a=createWorld(currentWorldSettings('normal','meadow')), b=deserializeWorld(serializeWorld(a));
  let n=0;a.hooks={onMoodChoice:()=>n++};
  for(let i=0;i<800;i++){stepWorld(a);stepWorld(b)}
  expect(n).toBeGreaterThan(0);expect(deepHash(a)).toBe(deepHash(b));
  const c=deserializeWorld(serializeWorld(a));
  for(let i=0;i<80;i++){stepWorld(a);stepWorld(c)}
  expect(deepHash(a)).toBe(deepHash(c));
});

it('settled builds across four separate nights at home, then fades while away',()=>{
  const w=createWorld(currentWorldSettings('normal','meadow'));
  const p=w.persons.find(x=>w.households.some(h=>h.id===x.hhId&&h.homeId))!;
  const id=w.households.find(h=>h.id===p.hhId)!.homeId;
  const home=w.byId.get(id)!;
  if(home.ent!=='building')throw Error('home missing');
  home.condition=100;p.indoors=id;p.pose='sleep';p.needs.warmth=90;p.needs.energy=90;
  const bed=give(w,p,'bedding');bed.textile!.equipped=true;
  w.light=.1;
  const amount=()=>p.mood?.thoughts.find(t=>t.kind==='lift:home:settled')?.value??0;
  for(let n=0;n<4;n++){
    w.tick=DAY*(n+1);
    const a=newActivity(w,p,{kind:'sleep',label:'Night',goal:'Rest',data:{energy0:40}});
    for(let i=0;i<210;i++){w.tick++;a.progress++;sleepTick(w,p,a)}
    woke(w,p,a);expect(amount()).toBe([2,4,6,10][n]);
  }
  delete p.indoors;
  const at=w.tick;
  for(let i=1;i<=5;i++){
    w.tick=at+i*DAY;w.tick+=(30-(w.tick+p.id)%30)%30;
    wellbeingTick(w,p);expect(amount()).toBe([10,7.5,5,2.5,0][i-1]);
  }
});
it('rejects oversized recognition and attachment state at the save boundary',()=>{
  const {w,p}=setup();
  const t=give(w,p,'axe');made(w,p,t);
  p.wellbeing!.objects=Array(6).fill(p.wellbeing!.objects[0]);
  expect(()=>deserializeWorld(serializeWorld(w))).toThrow(/Invalid wellbeing/);
});
it('requires a successful positive conversation before giving company benefits',()=>{
  const {w,p,q,c}=setup();
  chat(w,{...c,data:{sour:true}},p,q,20,20);
  chat(w,{...c,start:w.tick-5},p,q,20,20);
  chat(w,c,p,q,45,45);
  expect(keys(p)).toEqual([]);
  chat(w,c,p,q,20,20);
  expect(keys(p)).toContain('lift:bond:company');
  expect(keys(q)).toContain('lift:bond:company');
});
