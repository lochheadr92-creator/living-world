// Compare the same normal worlds for 45 days. Flag higher work, critical exposure or lost rest/leisure.
import {mkdirSync,writeFileSync,renameSync} from 'node:fs';
import {createWorld} from '../src/sim/factory';
import {currentWorldSettings} from '../src/sim/profiles';
import {stepWorld,hashWorld} from '../src/sim/world';
import {serializeWorld} from '../src/app/save';
import {DAY,CRITICAL} from '../src/sim/constants';
import {ageYears,stageOf} from '../src/sim/people';
import {nearestHub} from '../src/sim/settlements';
import {allocation} from '../src/sim/mood';
import {moodOf} from '../src/sim/needs';
import {winterDepth} from '../src/sim/hardship';
import {gitProvenance} from './observers/provenance';
const [out,seed,rules,days='45']=process.argv.slice(2);
mkdirSync(out);
const w=createWorld({...currentWorldSettings('normal',seed,{immigration:true}),rulesVersion:Number(rules)});
writeFileSync(out+'/meta.json',JSON.stringify({settings:w.settings,days,git:gitProvenance()}));
type Counts=Record<string,number>;
const inc=(c:Counts,k:string,n=1)=>{c[k]=(c[k]??0)+n};
const prev=new Map<number,unknown>(), free=new Map<number,number>();
for(let day=1;day<=Number(days);day++){
 const people:Record<number,Counts>={}, hist:Counts={}, causes:Counts={}, events:unknown[]=[], choices:Counts={};
 w.hooks={...w.hooks,
 onMoodChoice(p,a,n,b,score){
  inc(choices,'launch');if(score)inc(choices,'score');
  if(a!==n)inc(choices,'all '+n.split(':')[0]+'>'+a.split(':')[0]);
  if(a!==b){inc(choices,Number(rules)>=326?'boosters':'pride');events.push([w.tick,p.name,p.id,'choice',b,a])}
 },
 onThoughtChange(p,t,r){
  inc(causes,'added '+t.kind);
  if(r){inc(causes,(r.kind===t.kind?'renew ':'evict ')+r.kind);inc(causes,'duration '+r.kind,Math.min(r.until,w.tick)-r.since);
   if(r.kind!==t.kind&&r.until>w.tick)inc(causes,'liveLoss '+r.kind)}
  if(t.kind.startsWith('pride')||t.kind.startsWith('lift:'))events.push([w.tick,p.name,p.id,t]);
 },
 onCraftEvidence(p,t,e){events.push([w.tick,p.name,p.id,e,t.id,t.kind,t.maker,t.holder])}};
 const groups:Record<number,unknown>={};
 for(let i=0;i<DAY;i++){
  stepWorld(w);
  for(const p of w.persons){
   if(!p.alive)continue;
   const c=people[p.id]??={};
   if(!groups[p.id])groups[p.id]=[p.name,p.hhId,nearestHub(w,p.x,p.y),Math.floor(ageYears(w,p)),stageOf(w,p),p.occupation?.title??'-',winterDepth(w)];
   const a=p.activity,k=a?.kind??'idle';
   if(prev.get(p.id)!==a){prev.set(p.id,a);if(k==='craft'||k==='operate')events.push([w.tick,p.name,p.id,k,a?.label])}
   const sleeping=p.pose==='sleep', travel=p.pose==='walk'||p.pose==='run';
   const act=sleeping?'sleep':travel?'travel':k;
   inc(c,'time '+act);
   const leisure=['wander','alone','play','socialize','converse','visit','attend','sing'].includes(act);
   const length=free.get(p.id)??0;
   if(!leisure&&length){inc(c,'breaks');inc(c,'breakTicks',length);c.longest=Math.max(c.longest??0,length)}
   free.set(p.id,leisure?length+1:0);
   if(sleeping)continue;
   const m=p.mood?.level??0, ts=p.mood?.thoughts??[];
   inc(c,'awake');inc(c,'sum',m);inc(c,'body',(moodOf(p)-70)*0.5);inc(hist,String(m));
   inc(c,'band '+[-100,-75,-55,-35,-20,-5,6,16,31,46,61,81].filter(x=>x<=m).pop());
   inc(c,'slots '+ts.length);
   for(const key of ['hunger','thirst','safety','energy','warmth'] as const){
    inc(c,key,p.needs[key]);if(p.needs[key]<CRITICAL[key])inc(c,'critical '+key)
   }
   const points=w.settings.rulesVersion===326?allocation(w,ts):undefined;
   for(const t of ts)if(t.until>w.tick){inc(causes,'time '+t.kind);inc(causes,'effect '+t.kind,w.settings.rulesVersion===326?points![ts.indexOf(t)]:t.value*(t.until-w.tick)/(t.until-t.since))}
  }
 }
 const file=out+'/'+day;
 writeFileSync(file+'.tmp',JSON.stringify({people,groups,hist,causes,choices,events,hash:hashWorld(w),tools:w.tools,ledger:w.ledger}));
 renameSync(file+'.tmp',file+'.json');
 writeFileSync(out+'/next.tmp',serializeWorld(w));renameSync(out+'/next.tmp',out+'/latest.save');
 console.log(day,w.tick,new Date().toISOString());
}
