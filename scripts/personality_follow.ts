// Observers only. One process per seed. Never evaluate a second decision or invoke make().
import {writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {serializeWorld} from '../src/app/save';
import {quietInProgress} from '../src/sim/temperament';
import {nodded} from '../src/sim/call_across';
import {personalDriveMax} from '../src/sim/social';
import {SWITCH_MARGIN,DAY} from '../src/sim/constants';
import {createWorld} from '../src/sim/factory';
import {currentWorldSettings} from '../src/sim/profiles';
import {stepWorld} from '../src/sim/world';
import {conservationReport} from '../src/sim/economy';
import {comparisonOf} from '../src/sim/personality';
import {ageYears} from '../src/sim/people';
import type {Person} from '../src/sim/types';
import type {Option} from '../src/sim/optutil';

const [id,out,daysArg]=process.argv.slice(-3);
const days=Number(daysArg);
if(!/^0[123]$/.test(id)||![5,30].includes(days))throw Error('Expected seed 01..03, evidence directory and 5 or 30 days');
const w=createWorld(currentWorldSettings('large','personality-stage2-'+id,{immigration:true,harsh:false}));
const write=(name:string,data:unknown)=>writeFileSync(join(out,id+'-'+name+'.json'),JSON.stringify(data),{flag:'wx'});
const initial=createHash('sha256').update(serializeWorld(w,6)).digest('hex');
const captured=new Set<string>();
function moment(type:string,p:Person,activity:number) {
 if(days!==5 || captured.has(type))return;
 captured.add(type);
 const file=id+'-on-'+type+'-'+p.id+'-'+activity+'.save.json';
 writeFileSync(join(out,file),serializeWorld(w,6),{flag:'wx'});
 events.push({tick:w.tick,id:p.id,name:p.name,age:ageYears(w,p),traits:p.traits,file});
}
const cohort=w.persons.filter(p=>ageYears(w,p)>=18 && ageYears(w,p)<60).sort((a,b)=>a.id-b.id).slice(0,3);
const followed=new Set(cohort.map(p=>p.id));
write('initial',{initial,settings:w.settings,cohort:cohort.map(p=>({id:p.id,name:p.name,age:ageYears(w,p),traits:p.traits}))});
const history=new Map<string,unknown[]>(),last=new Map<string,string>();
const key=(p:Person,id:number)=>p.id+':'+id;
const promises=(p:Person)=>p.commitments.filter(c=>c.status==='active').map(c=>key(p,c.id));
const events:unknown[]=[];
const describe=(o:Option)=>({key:o.key,kind:o.kind,target:o.targetId,tag:o.tag,yields:o.yields,label:o.label,eta:o.eta,goal:o.goal,blocked:o.blocked});
const active=new Set<number>();
const observed=(p:Person)=>followed.has(p.id)&&w.tick<5*DAY;
const social=(k:string)=>k.endsWith(':chat')||k.includes(':offer')||k==='alone';
let pending:number|undefined;
const quiet=new Set<number>();
w.hooks={
 onReviewRanking(ctx,ranked){
  const {p}=ctx, a=p.activity, best=ranked[0];
  if(a?.kind!=='alone'||!best)return;
  const absent=!ctx.options.some(o=>o.key===a.data.optKey);
  const held=absent && w.tick>=a.minCommit && best.util>3 && best.util<=quietInProgress(ctx,a,best)*SWITCH_MARGIN+3;
  if(held)quiet.add(a.id);
  events.push({tick:w.tick,id:p.id,review:a.id,absent,held,phase:a.phase,progress:a.progress,best:best.key,tag:best.tag,util:best.util});
 },
 onLegalRanking(ctx,ranked,trigger){
  pending=undefined;
  const p=ctx.p, ids=promises(p),c=comparisonOf(ranked),top=ranked[0];
  const changed=c && !c.protected && c.selected!==c.rows[0];
  if(!ids.length&&!observed(p)&&!changed&&!social(top?.key??''))return;
  pending=p.id;
  events.push({tick:w.tick,id:p.id,ids,trigger,base:c?.rows[0].o.key,first:top?.key,changed:!!changed,reason:c?.reason,
    available:ranked.filter((o,i)=>ids.length||i<3||social(o.key)).map(describe),
    seen:ctx.seenPersons.filter(s=>s.id===top?.targetId).map(s=>({id:s.id,act:s.act,asleep:s.asleep,talking:s.busyTalking,hungry:s.hungry,thirsty:s.thirsty})),
    needs:{...p.needs},danger:ctx.dangers.length});
 },
 onActivityStart(p,a){
  if(pending!==p.id&&!observed(p)&&!promises(p).length&&!social(a.data.optKey??'')&&a.kind!=='alone')return;
  pending=undefined;
  active.add(a.id);
  events.push({tick:w.tick,id:p.id,ids:promises(p),start:a.id,kind:a.kind,key:a.data.optKey,label:a.label,target:a.targetId,goal:a.goal});
 },
 onActivityEnd(p,a,result,detail){
  quiet.delete(a.id);
  if(active.delete(a.id))events.push({tick:w.tick,id:p.id,end:a.id,result,detail,cycles:a.cycle});
 },
 onTransfer(e){if(e.reason==='offered gift')events.push({tick:w.tick,transfer:e});},
};
const start=performance.now();
for(let day=1;day<=days;day++){
 while(w.tick<day*DAY){
  stepWorld(w);
  if(days===5)for(const p of w.persons){
   const a=p.activity;
   if(!a)continue;
   if(a.kind==='alone' && a.phase==='work' && a.progress===1)moment('break',p,a.id);
   if(quiet.has(a.id))moment('quiet',p,a.id);
   if(a.start===w.tick-1 && a.kind==='socialize' && a.data.why?.includes('a friend taking a break')){
    events.push({tick:w.tick,id:p.id,friend:a.id,why:a.data.why,target:a.targetId});
    moment('company',p,a.id);
   }
   if(a.data.called!==w.tick-1 || !a.data.conv?.spareOnly)continue;
   const q=w.byId.get(a.targetId);
   if(q?.ent!=='person'||!nodded(w,p,q))continue;
   const gap=Math.hypot(p.x-q.x,p.y-q.y),pressure=personalDriveMax(w,q);
   events.push({tick:w.tick,id:p.id,heard:a.id,gap,pressure,target:q.id,name:p.name,recipient:q.name,items:a.data.conv.items});
   if(gap>3 && pressure>62)moment('sharing',p,a.id);
  }
  for(const p of w.persons)for(const c of p.commitments){
   const k=key(p,c.id);
   const state=[c.status,c.blocked,c.contrib,c.delivered,c.attempt?.activityId,c.deadline,c.setAside!==undefined,c.reason].join('|');
   if(last.get(k)===state)continue;
   last.set(k,state);
   const first=!history.has(k);
   if(first)history.set(k,[]);
   const target=c.siteId||c.destId||c.to;
   const b=p.beliefs[target];
   history.get(k)!.push(structuredClone({tick:w.tick,person:p.name,id:p.id,c,at:[p.x,p.y],inv:p.inv,needs:p.needs,
    known:b&&{x:b.x,y:b.y,seen:b.seen,src:b.src},activity:p.activity?.label,
    request:first?w.requests.find(r=>r.id===c.requestId):undefined}));
  }
 }
 const balance=conservationReport(w);
 write('day'+day,{balance,events,people:w.persons.length});
 events.length=0;
 console.log(day,w.tick,w.persons.length,history.size,balance.ok,Math.round((performance.now()-start)/1000));
}
write('promises',Object.fromEntries(history));
write('final',{tick:w.tick,balance:conservationReport(w),hash:createHash('sha256').update(serializeWorld(w,6)).digest('hex')});

