import {it,expect} from 'vitest';
import {createSite} from '../src/sim/buildings';
import {observe} from '../src/sim/knowledge';
import {addPerson,stage,done,building} from './helpers/kit';
import {makeCtx} from '../src/sim/optutil';
import {launch,reviewActivity,generateOptions} from '../src/sim/decision';
import {newActivity} from '../src/sim/activities';
import {parseIntervention} from '../scripts/lab/lab';
import {perceive} from '../src/sim/perception';
import {socialOptions} from '../src/sim/options_social';
import {callAcross} from '../src/sim/social';
import {nodded} from '../src/sim/call_across';
import {relOf} from '../src/sim/relations';
import {conservationReport} from '../src/sim/economy';
import {stepWorld} from '../src/sim/world';
import {serializeWorld,deserializeWorld} from '../src/app/save';
import {quietInProgress} from '../src/sim/temperament';

function scene(gap=1) {
  const s=stage('break');
  const p=addPerson(s,'Jo',40,40,{age:32,inv:{berries:6}});
  const q=addPerson(s,'May',40+gap,40,{age:29,traits:{sociability:1}});
  s.w.settings.rulesVersion=380;
  s.w.settings.dynamics='rich';
  const w=done(s);
  w.animals.length=0;
  w.tick=2400;
  for(const a of [p,q]) for(const k of Object.keys(a.needs) as (keyof typeof p.needs)[]) a.needs[k]=95;
  p.traits.sociability=p.traits.generosity=1;
  relOf(p,q.id).affinity=30;
  relOf(q,p.id).affinity=90;
  q.activity=newActivity(w,q,{kind:'wander',label:'break',goal:'rest',here:true,minCommit:600,maxTicks:800});
  q.activity.phase='work';
  const options=()=>{
    perceive(w,p,false);
    const ctx=makeCtx(w,p,true);
    socialOptions(ctx);
    return ctx;
  };
  return {p,q,w,options};
}

function without<T>(part:string,fn:()=>T) {
  const restore=parseIntervention('rich-no-stage2-'+part).install!();
  try{return fn();}finally{restore();}
}

it('can approach a visible friend at leisure before lonely, respecting a break alone and cooldowns',()=>{
  const {p,q,w,options}=scene();
  const chat=()=>options().options.find(o=>o.key.endsWith(':chat'));
  p.partnerId=q.id;
  const ctx=options();
  expect(chat()?.parts.flat().join(' ')).toContain('taking a break');
  for(const part of ['company','sociability','personality'])expect(without(part,chat)).toBeUndefined();
  expect(without('quiet',chat)).toBeDefined();
  w.settings.rulesVersion=379;
  expect(chat()).toBeUndefined();
  w.settings.rulesVersion=380;
  q.activity!.kind='alone';
  expect(chat()).toBeUndefined();
  q.activity!.kind='wander';
  p.cooldowns['talk'+q.id]=w.tick+120;
  expect(chat()).toBeUndefined();
  delete p.cooldowns['talk'+q.id];
  ctx.options=ctx.options.filter(o=>o.key.endsWith(':chat'));
  expect(launch(w,p,ctx,'free',true)).toBe(true);
  expect(p.activity?.targetId).toBe(q.id);
});

it('defers optional chat during a drink even when company has value',()=>{
  const {p,q,options}=scene();
  p.needs.social=52;
  q.activity!.kind='drink';
  const chat=()=>options().options.some(o=>o.key.endsWith(':chat'));
  expect(without('company',chat)).toBe(true);
  expect(chat()).toBe(false);
});

function offer(tick=2400){
  const {p,q,w,options}=scene(5);
  w.tick=tick;
  q.needs.hunger=14;
  const ctx=options();
  ctx.options=ctx.options.filter(o=>o.voluntaryOffer);
  expect(launch(w,p,ctx,'free',true)).toBe(true);
  callAcross(w,p);
  return {p,q,w,yes:nodded(w,p,q)};
}
it('a hungry listener can hear about spare food, no remote gift, continuation through real handover',()=>{
  for(const part of ['generosity','sharing','personality'])expect(without(part,offer).yes).toBe(false);
  expect(offer(1200).yes).toBe(false); // heard but unwilling
  const {p,q,w,yes}=offer();
  expect(yes).toBe(true);
  expect(q.inv.berries??0).toBe(0);
  const back=deserializeWorld(serializeWorld(w,6));
  for(let i=0;i<220&&!q.inv.berries;i++){stepWorld(w);stepWorld(back);}
  expect(q.inv.berries).toBeGreaterThan(0);
  expect(serializeWorld(back)===serializeWorld(w)).toBe(true);
  expect(p.inv.berries!+q.inv.berries!).toBe(6);
  expect(conservationReport(w).ok).toBe(true);
});

it('a seated quiet break still competes with idling after crowd pressure drains',()=>{
  const {p,w,options}=scene(8);
  p.traits.sociability=0;
  const a=p.activity=newActivity(w,p,{kind:'alone',label:'quiet',goal:'quiet',here:true,utility:18,data:{optKey:'alone'}});
  a.phase='work';a.progress=90;a.duration=220;a.minCommit=0;
  const ctx=options();
  const best={...ctx.options[0],tag:'idle',need:null};
  expect(quietInProgress(ctx,a,best)).toBe(18);
  for(const part of ['quiet','sociability','personality'])expect(without(part,()=>quietInProgress(ctx,a,best))).toBe(0);
  p.crowd=855;
  expect(quietInProgress(ctx,a,best)).toBe(0);
  w.settings.rulesVersion=381;
  expect(quietInProgress(ctx,a,best)).toBe(18);
  for(const part of ['quiet','seated','sociability','personality'])expect(without(part,()=>quietInProgress(ctx,a,best))).toBe(0);
  expect(without('directions',()=>quietInProgress(ctx,a,best))).toBe(18);
  expect(quietInProgress({...ctx,night:true},a,best)).toBe(0);
  expect(quietInProgress(ctx,a,{...best,tag:'promise'})).toBe(0);
  ctx.criticals=['thirst'];
  expect(quietInProgress(ctx,a,best)).toBe(0);
  p.needs.thirst=1;p.inv.water=1;
  reviewActivity(w,p);
  expect(p.activity?.kind).toBe('drink');
});

it('a neighbour knows they can bring stone but cannot fit a hearth or promise the installation',()=>{
  const s=stage('neighbour');
  s.w.settings.rulesVersion=380;s.w.settings.dynamics='rich';
  const owner=addPerson(s,'A',40.5,43.5,{age:30});
  const friend=addPerson(s,'B',41.5,43.5,{age:31,inv:{stone:2}});
  const b=building(s,'hut',40,40,owner.hhId);
  const w=done(s);w.tick=2400;
  const site=createSite(w,b.type,b.x,b.y,owner.hhId,owner.id,{upgradeOf:b.id,improvement:'hearth'});
  expect(friend.hhId).not.toBe(owner.hhId);
  for(const p of [owner,friend]){
    relOf(p,p===owner?friend.id:owner.id).affinity=55;
    observe(w,p,site);
    perceive(w,p,false);
  }
  const options=(p:typeof friend)=>generateOptions(w,p,true,true).options;
  const canBuild=()=>options(friend).some(o=>o.kind==='build'&&o.targetId===site.id);
  expect(without('hearth-help',canBuild)).toBe(true);
  expect(canBuild()).toBe(false);
  expect(options(friend).some(o=>o.kind==='haul'&&o.targetId===site.id)).toBe(true);
  expect(options(owner).some(o=>o.kind==='build'&&o.targetId===site.id)).toBe(true);
  const recruit=()=>options(owner).some(o=>o.key==='socialize:'+friend.id+':recruit');
  expect(without('hearth-help',recruit)).toBe(true);
  expect(recruit()).toBe(false);
  const copy=deserializeWorld(serializeWorld(w,6));
  expect(copy.persons.find(p=>p.id===friend.id)?.beliefs[site.id].hearthSite).toBe(true);
});
