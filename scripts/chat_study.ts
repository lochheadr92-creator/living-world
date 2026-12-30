import {createWorld} from '../src/sim/factory';
import {currentWorldSettings} from '../src/sim/profiles';
import {stepWorld} from '../src/sim/world';
import {serializeWorld,deserializeWorld} from '../src/app/save';
import {conservationReport} from '../src/sim/economy';
import {stageOf} from '../src/sim/people';
import {DAY} from '../src/sim/constants';
import {configureChat} from '../src/sim/conversation_rules';
import {nudgeWorld} from './lab/nudge';
const i=Number(process.argv[2]), n=Number(process.argv[3]);
if(process.argv[4]==='off')configureChat([]);
// Extra closed cohorts keep the long horizon affordable and make introductions traceable.
const closed=i>11;
const settings=currentWorldSettings(i===11?'large':'normal','gen-'+i,{immigration:!closed});
const initialSettings=closed?{...settings,population:6}:settings;
const w=createWorld(process.argv[4]==='382'?{...initialSettings,rulesVersion:382}:initialSettings);
nudgeWorld(w,n);
const fire:unknown[]=[], concerns:unknown[]=[];
const events:unknown[]=[], days:unknown[]=[], work:Record<string,number>={};
const cost={topics:0,memory:0};
const actionIndex=new Map<number,unknown[]>(), actions:unknown[]=[], commitments=new Map<number,string>(), endings:Record<string,number>={};
const initial=w.persons.map(p=>[p.id,p.name,stageOf(w,p),p.traits]);
const sample=()=>w.persons.reduce((v,p)=>v+Object.values(p.relations).reduce((s,r)=>s+r.affinity,0),0);
const affinity=sample();
w.hooks={
  onActivityStart(p,a){
    const b=p.beliefs[a.targetId];
    if(b?.src==='told'){
      const row=[w.tick,p.id,a.kind,a.targetId,b.origin,b.from,b.seen,b.learned,a.id];
      actions.push(row);actionIndex.set(a.id,row);
    }
  },
  onActivityEnd(p,a,result){
    endings[result]=(endings[result]??0)+1;
    const action=actionIndex.get(a.id);
    if(action){action.push(result);actionIndex.delete(a.id);}
  },
  onChatCost(phase,start){const now=performance.now();if(start!==undefined)cost[phase]+=now-start;return now;},onChat(event,a,b,c,text){
  const p=w.byId.get(a);
  if(event.startsWith('fire') && p?.ent==='person')fire.push([w.tick,a,b,structuredClone(p.tales?.[0]),event]);
  if(event==='turn'&&c?.thread){
    const t=c.thread,s=t.subject,other=w.byId.get(b);
    if(p?.ent!=='person'||!p.alive||other?.ent!=='person'||!other.alive||p.indoors!==other.indoors||
      p.convId!==other.convId||Math.hypot(p.x-other.x,p.y-other.y)>3)concerns.push([w.tick,a,b,'contact']);
    if(p?.ent==='person'&&['raise','change'].includes(t.act)){
      if(s.owner!==a)concerns.push([w.tick,a,b,'owner']);
      if(s.place&&p.beliefs[s.place]?.seen!==s.seen)concerns.push([w.tick,a,b,'sighting']);
      if(s.goal){
        const prior=s.updateOf;
        if(prior===undefined){
          if(p.goal?.kind!==s.goal||p.goal.done)concerns.push([w.tick,a,b,'goal']);
        }else{
          const completed=[p.goal,...(p.goal?.previous??[])].find(g=>g&&g.kind===s.goal&&g.done>prior&&g.done<=w.tick);
          if(!completed)concerns.push([w.tick,a,b,'undated goal outcome']);
          else console.error('goal outcome',w.tick,a,b,s.goal,prior,completed.done,p.goal?.kind);
        }
      }
      if(s.tale&&s.tale.depth&&s.tale.via===0)concerns.push([w.tick,a,b,'missing source']);
    }
  }
  events.push([w.tick,event,a,b,c?.id,c?w.tick-c.start:null,text,
    event==='turn'?structuredClone(c!.thread):null,
    p?.ent==='person'?p.relations[b]?.affinity:null,p?.ent==='person'?stageOf(w,p):null]);
}};
const start=performance.now();
while(w.tick<DAY*(closed?300:i===11?2:i===1?45:30)){
  stepWorld(w);
  if(w.tick%24===0)for(const r of w.requests)if(r.commitmentId)commitments.set(r.id,r.status);
  if(w.tick%24===0)for(const p of w.persons)if(p.alive){
    const k=p.activity?.kind??'idle';work[k]=(work[k]??0)+1;
  }
  if(w.tick%DAY===0){
    const alive=w.persons.filter(p=>p.alive);
    days.push([alive.length,...(['hunger','thirst','energy'] as const).map(k=>alive.reduce((a,p)=>a+p.needs[k],0)),
      alive.reduce((a,p)=>a+(p.discussions?.length??0),0),w.sources.reduce((sum,s)=>sum+s.amount,0),alive.reduce((a,p)=>a+(p.tales?.length??0),0)]);
    console.error(w.tick/DAY,alive.length);
    if(closed&&!alive.length)break;
  }
}
const ms=performance.now()-start, heap=process.memoryUsage().heapUsed;
const save=serializeWorld(w);
const loaded=deserializeWorld(save);
console.log(JSON.stringify({i,n,roundtrip:serializeWorld(loaded)===save,cost,ms,heap,ticks:w.tick,bytes:Buffer.byteLength(serializeWorld(w)),ok:conservationReport(w).ok,
 initial,fire,concerns,actions,endings,commitments:[...commitments.values()],affinity,finalAffinity:sample(),deaths:w.deceased.map(d=>[d.id,d.name,d.tick,d.cause]),
 days,work,events,stats:w.stats,people:w.persons.map(p=>[p.id,p.name,p.birthTick,stageOf(w,p),p.traits,p.alive,p.discussions,p.tales,p.stats])}));
