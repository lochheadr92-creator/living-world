import {it,expect} from 'vitest';
import {addPerson,stage,done} from './helpers/kit';
import {makeCtx,type Option} from '../src/sim/optutil';
import {launch,rankOptions} from '../src/sim/decision';
import {newActivity} from '../src/sim/activities';
import {comparisonOf,traits379} from '../src/sim/personality';
import {parseIntervention} from '../scripts/lab/lab';
import {perceive} from '../src/sim/perception';
import {socialOptions} from '../src/sim/options_social';
import {updateConversations,surplusOf} from '../src/sim/social';
import {relOf} from '../src/sim/relations';
import {recordAppraisal} from '../src/sim/rules_327';
import {conservationReport} from '../src/sim/economy';
import {DAY} from '../src/sim/constants';
import type {Belief,Intention,Conversation} from '../src/sim/types';
import {stepWorld} from '../src/sim/world';
import {serializeWorld,deserializeWorld} from '../src/app/save';

function scene() {
  const s=stage('character');
  const p=addPerson(s,'Jo',40,40,{age:32,inv:{berries:6}});
  const q=addPerson(s,'May',41,40,{age:29,hunger:33});
  const w=s.w;
  w.settings.rulesVersion=379;
  w.settings.dynamics='rich';
  done(s);
  w.tick=DAY;
  for(const t of traits379) p.traits[t]=.5;
  for(const k of Object.keys(p.needs) as (keyof typeof p.needs)[]) p.needs[k]=95;
  perceive(w,p,false);
  const ctx=makeCtx(w,p,true);
  function opt(kind:Option['kind'],key:string,util:number,targetId=0):Option {
    return {kind,key,label:key,goal:'fixture',util,need:null,eta:10,targetId,parts:[],
      make:()=>newActivity(w,p,{kind,label:key,goal:'fixture',utility:util,tx:42,ty:40,targetId})};
  }
  const a=opt('till','field',30), b=opt('explore','frontier',28);
  b.nearbyFrontier=true;
  ctx.options=[a,b];
  const choose=()=>rankOptions(ctx)[0];
  function without(part:string) {
    const restore=parseIntervention('rich-no-stage2-'+part).install!();
    try{return choose();} finally {restore();}
  }
  return {w,p,q,ctx,opt,a,b,choose,without};
}
it('first frontier attracts curiosity once, without revealing a thing or creating an option',()=>{
  const {w,p,ctx,a,b,choose,without}=scene();
  p.traits.curiosity=1;
  const before=serializeWorld(w);
  expect(choose()).toBe(b);
  expect(without('curiosity')).toBe(a);
  expect(without('personality')).toBe(a);
  expect(serializeWorld(w)).toBe(before);
  p.lastExploreTick=w.tick-800;
  expect(choose()).toBe(a);
  p.lastExploreTick=-9999;
  ctx.options=[a];
  expect(choose()).toBe(a);
  ctx.options.push(b);
  w.settings.rulesVersion=378;
  expect(choose()).toBe(without('curiosity'));
  expect(choose()).toBe(a);
});
it('a reserved person seeks quiet but still chooses a friend, a busy friend is unavailable',()=>{
  const {ctx,p,q,a,opt,choose,without}=scene();
  p.traits.sociability=0;
  const alone=opt('alone','alone',28);
  ctx.options=[a,alone];
  expect(choose()).toBe(alone);
  expect(without('sociability')).toBe(a);
  const chat=opt('socialize','socialize:'+q.id+':chat',30,q.id);
  ctx.options=[a,chat];
  expect(choose()).toBe(a);
  p.traits.sociability=1;
  expect(choose()).toBe(chat);
  p.traits.sociability=.2;
  relOf(p,q.id).affinity=55;
  expect(choose()).toBe(chat);
  ctx.seenPersons.find(s=>s.id===q.id)!.busyTalking=true;
  ctx.options=[];
  socialOptions(ctx);
  expect(ctx.options.some(o=>o.key===chat.key)).toBe(false);
});
it.each(['received','reserved','apart','fed'])('voluntary offer, contact and real inventory: %s',mode=>{
  const {w,ctx,p,q,a,without,choose}=scene();
  p.traits.generosity=1;
  socialOptions(ctx);
  const offer=ctx.options.find(o=>o.voluntaryOffer)!;
  expect(offer).toBeDefined();
  offer.util=28;
  ctx.options=[a,offer];
  expect(choose()).toBe(offer);
  expect(without('generosity')).toBe(a);
  expect(launch(w,p,ctx,'fixture',true)).toBe(true);
  const data=p.activity!.data.conv;
  expect(data.spareOnly).toBe(true);
  expect(p.activity!.data.why).toContain('looked hungry');
  expect(q.inv.berries??0).toBe(0);
  if(mode==='reserved') {
    p.intentions.push({status:'active',wants:{berries:6}} as Intention);
    expect(surplusOf(w,p,'berries')).toBe(0);
  }
  if(mode==='apart') q.x+=10;
  if(mode==='fed') q.needs.hunger=100;
  const id=p.convId=q.convId=w.nextId++;
  w.conversations.push({id,a:p.id,b:q.id,start:w.tick,phase:2,nextAt:w.tick,end:0,purpose:'offer',requestId:0,data} as Conversation);
  updateConversations(w);
  const n=q.inv.berries??0;
  expect(n).toBe(mode==='received'?data.items.berries:0);
  expect(p.inv.berries).toBe(6-n);
  expect(conservationReport(w).ok).toBe(true);
});
it('caution reads dated reports and a bite memory, never an unseen wolf',()=>{
  const {w,p,a,ctx,opt,choose,without}=scene();
  const berry=opt('gather','berries',32,90000);
  const b=p.beliefs[berry.targetId]={kind:'berry_bush',id:berry.targetId,amount:6,x:43,y:40,seen:w.tick,src:'seen'} as Belief;
  ctx.options=[a,berry];
  p.traits.caution=1;
  expect(choose()).toBe(berry);
  b.src='told';
  expect(choose()).toBe(a);
  expect(without('caution')).toBe(berry);
  b.src='seen';
  p.placeMemories=[{kind:'danger',x:56,y:40,since:w.tick,until:w.tick+DAY,strength:1,about:999,name:'wolf attack'}];
  expect(choose()).toBe(a);
  ctx.options.push(opt('flee','escape',1));
  expect(choose().kind).toBe('flee');
});
it('diligence returns to an available plan after a break, respects rest, failure and closure',()=>{
  const {w,p,a,ctx,opt,choose,without}=scene();
  const step=opt('craft','craft:basket',13);
  const plan={id:5,kind:'tool',status:'active',since:w.tick-50,until:w.tick+30,stepKey:step.key,
    stepKind:'make',makes:'basket',setAside:1,blocked:'',wants:{}} as Intention;
  p.intentions=[plan];
  p.traits.diligence=1;
  ctx.options=[a,step];
  expect(without('diligence')).toBe(a);
  expect(choose()).toBe(step);
  ctx.drives.energy=60;
  expect(choose()).toBe(a);
  const rest=opt('rest','rest:here',35);rest.need='energy';
  ctx.options.push(rest);
  expect(choose()).toBe(rest);
  ctx.options.pop(); ctx.drives.energy=0;
  plan.blocked='missing wood';
  expect(choose()).toBe(a);
  plan.blocked='';plan.status='dropped';
  expect(choose()).toBe(a);
});
it('curiosity and sociability share one ranking, removing one preserves the other',()=>{
  const {p,ctx,a,b,opt}=scene();
  p.traits.curiosity=1;p.traits.sociability=0;
  ctx.options=[a,b,opt('alone','alone',27)];
  for(const part of ['sociability','curiosity'] as const){
    const restore=parseIntervention('rich-no-stage2-'+part).install!();
    try {
      const c=comparisonOf(rankOptions(ctx))!;
      expect(c.rows.flatMap(r=>r.pulls.map(a=>a.trait))).toEqual([part==='curiosity'?'sociability':'curiosity']);
    } finally {restore();}
  }
});
it('likes can reinforce or resist curiosity, a need protects both, rejected setup gets no credit',()=>{
  const {w,p,ctx,a,b,choose,without,opt}=scene();
  p.traits.curiosity=1;
  recordAppraisal(w,p,'exploring','fixture','success',1,'did','fixture');
  const f=p.taste!.areas.exploring!;
  f.v=12;
  expect(without('personality')).toBe(b);
  expect(choose()).toBe(b);
  f.v=-12;
  expect(choose()).toBe(a);
  f.v=12;
  const drink=opt('drink','drink:inv',31);drink.need='thirst';
  ctx.options.push(drink);ctx.criticals=['thirst'];
  expect(choose()).toBe(drink);
  ctx.options.pop();ctx.criticals=[];f.v=0;
  b.make=()=>null;
  expect(launch(w,p,ctx,'fixture',true)).toBe(true);
  expect(p.activity!.kind).toBe(a.kind);
  expect(p.lastDecision?.because).not.toContain('Chose');
});
it('a saved decision continues identically with observer hooks',()=>{
  const {w,p,ctx}=scene();
  p.traits.curiosity=1;
  launch(w,p,ctx,'fixture',true);
  expect(p.activity!.data.why).toContain('Chose');
  const other=deserializeWorld(serializeWorld(w,6));
  other.hooks={onLegalRanking(_,r){comparisonOf(r);}};
  for(let i=0;i<120;i++){stepWorld(w);stepWorld(other);}
  expect(serializeWorld(w)).toBe(serializeWorld(other));
  expect(conservationReport(other).ok).toBe(true);
});
it('a friend already counted by social gravity is not counted again, experience removes novelty',()=>{
  const {ctx,p,q,w,opt,a,choose,without}=scene();
  p.traits.curiosity=.88;p.traits.sociability=.9;
  relOf(p,q.id).affinity=50;
  const fruit=opt('gather','gather:90000',28,90000);
  p.beliefs[fruit.targetId]={kind:'fruit_tree',id:fruit.targetId,amount:9,x:41,y:40,seen:w.tick,src:'seen'} as Belief;
  ctx.options=[a,fruit];
  const row=comparisonOf(rankOptions(ctx))!.selected;
  expect(row.o).toBe(fruit);
  expect(row.o.gravityReason).toBeTruthy();
  expect(row.pulls.map(x=>x.trait)).toEqual(['curiosity']);
  expect(without('personality')).toBe(fruit);
  expect(without('sociability')).toBe(fruit);
  p.payoff.forage={n:1,r:1,sources:[{target:fruit.targetId,kind:'fruit_tree',n:1,r:1,last:w.tick,events:[]}]};
  expect(comparisonOf(rankOptions(ctx))).toBeUndefined();
  expect(choose()).toBe(fruit);
});
it('a new gathering place can attract curiosity while its visible crowd puts a reserved person off',()=>{
  const {ctx,p,w,opt,a,choose,without}=scene();
  p.traits.curiosity=1;p.traits.sociability=0;
  const fruit=opt('gather','gather:90000',28,90000);
  p.beliefs[fruit.targetId]={kind:'fruit_tree',id:fruit.targetId,amount:9,x:41,y:40,seen:w.tick,src:'seen'} as Belief;
  ctx.seenPersons.push(...[200,201].map(id=>({...ctx.seenPersons[0],id})));
  ctx.options=[a,fruit];
  expect(comparisonOf(rankOptions(ctx))!.rows[1].pulls.map(x=>x.trait)).toEqual(['curiosity','sociability']);
  expect(without('sociability')).toBe(fruit);
  expect(without('curiosity')).toBe(a);
  expect(choose()).toBe(a);
});
it('a protected comparison and a failed proposal are never described as changed starts',()=>{
  const {w,p,ctx,a}=scene();
  p.traits.curiosity=1;
  ctx.drives.warmth=39;
  const c=comparisonOf(rankOptions(ctx))!;
  expect(c.protected).toBe(true);
  expect(launch(w,p,ctx,'fixture',true)).toBe(true);
  expect(p.activity!.kind).toBe(a.kind);
  expect(p.activity!.data.why).toContain('because of cold');
  expect(p.activity!.data.why).not.toContain('Chose');
});
it('keeps a protected change of place distinct even with identical action names',()=>{
  const {p,ctx,opt}=scene();
  p.traits.curiosity=1;
  const old=opt('gather','old',30,90001),fresh=opt('gather','fresh',29,90002);
  old.label=fresh.label='Picking berries';
  p.beliefs[fresh.targetId]={kind:'berry_bush',id:fresh.targetId,amount:6,x:42,y:40,seen:ctx.world.tick,src:'seen'} as Belief;
  ctx.options=[old,fresh];
  ctx.drives.thirst=40;
  const ranked=rankOptions(ctx);
  expect(ranked[0]).toBe(old);
  expect(comparisonOf(ranked)?.reason).toContain('different spot');
});
it('the combined removal restores the Stage 1 trajectory with only the version normalised',()=>{
  const run=(version:number)=>{
    const {w}=scene();
    w.settings.rulesVersion=version;
    for(let i=0;i<300;i++)stepWorld(w);
    w.settings.rulesVersion=378;
    expect(conservationReport(w).ok).toBe(true);
    return serializeWorld(w);
  };
  const prior=run(378);
  const restore=parseIntervention('rich-no-stage2-personality').install!();
  try{expect(run(379)).toBe(prior);}finally{restore();}
});
