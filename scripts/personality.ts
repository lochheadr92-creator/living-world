// One process per arm. The only additional draws are the lab's nudge, before stepping.
import {writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {serializeWorld} from '../src/app/save';
import {DAY} from '../src/sim/constants';
import {createWorld} from '../src/sim/factory';
import {currentWorldSettings} from '../src/sim/profiles';
import {stepWorld} from '../src/sim/world';
import {probe,probeSnapshot} from '../src/sim/probe';
import {conservationReport} from '../src/sim/economy';
import {attribution,comparisonOf} from '../src/sim/personality';
import {ageYears} from '../src/sim/people';
import {clockText,dayNumber} from '../src/sim/environment';
import {traceChoices} from './lab/choice_trace';
import {parseIntervention} from './lab/lab';
import {nudgeWorld} from './lab/nudge';

const [id,arm,out]=process.argv.slice(-3);
if (!['01','02','03'].includes(id) || !['on','off','nudge'].includes(arm)) throw Error('Expected seed number, arm, output directory');
const seed='personality-stage2-'+id;
const write=(file:string,data:string)=>writeFileSync(join(out,id+'-'+arm+'-'+file),data,{flag:'wx'});
write('seed.txt',seed);
const w=createWorld(currentWorldSettings('large',seed,{immigration:true,harsh:false}));
const digest=()=>createHash('sha256').update(serializeWorld(w,6)).digest('hex');
const initial=digest(), founders=w.persons.length;
const restore=arm==='off'?parseIntervention('rich-no-stage2-personality').install!():undefined;
if(arm==='nudge') nudgeWorld(w,1);
const fork=digest();
write('initial.json',JSON.stringify({initial,founders,settings:w.settings,fork}));
console.log(seed,arm,initial,founders,fork);
const capture=(f:string)=>write(f,serializeWorld(w,6));
const stage1=traceChoices(w,f=>{if(arm==='on' && f.startsWith('protected-')) capture(f);});
const original=w.hooks!;
const starts:Record<string,number>={},ends:Record<string,number>={},injuries:Record<string,number>={};
const inc=(counts:Record<string,number>,k:string)=>counts[k]=(counts[k]??0)+1;
const events:Record<string,unknown>[]=[];
const active=new Map<number,Record<string,unknown>>();
const moments=new Map<string,Set<number>>();
const pending:{person:number; activity:number; row:Record<string,unknown>; category:string}[]=[];
let next:{row:Record<string,unknown>; key:string; person:number; tick:number; category:string}|undefined;
let travel=0,bites=0,gifts=0;
const transfers:unknown[]=[];
w.hooks={
  ...original,
  onLegalRanking(ctx,ranked,trigger){
    next=undefined;
    const c=comparisonOf(ranked);
    if(!c) return;
    const {p}=ctx;
    const effects=attribution(c);
    const row:Record<string,unknown>={
      tick:w.tick,day:dayNumber(w.tick),time:clockText(w.tick),id:p.id,name:p.name,age:Math.floor(ageYears(w,p)),
      traits:{...p.traits},needs:{...p.needs},trigger,protected:c.protected,reason:c.reason,effects,
      dangers:ctx.dangers.length,health:p.health,ill:!!p.illness,drives:ctx.drives,
      baseline:c.rows[0].o.key,selected:c.selected.o.key,final:ranked[0].key,
      rows:c.rows.map(({f,o,pulls})=>{
        const b=p.beliefs[o.targetId];
        return {...f,kind:o.kind,target:o.targetId,goal:o.goal,pulls,
          belief:b&&{x:b.x,y:b.y,seen:b.seen,src:b.src,amount:b.amount},
          nearby:b&&ctx.seenPersons.filter(s=>Math.hypot(s.x-b.x,s.y-b.y)<3).map(s=>s.id)};
      }),
    };
    events.push(row);
    const category=c.protected?'guard':effects.find(e=>e.changed)?.trait??'combined';
    next={row,key:ranked[0].key,person:p.id,tick:w.tick,category};
  },
  onOptionSetup(p,o,a){
    if(next && next.person===p.id && next.tick===w.tick && o.key===next.key){
      if(!a){next.row.rejected=true;next=undefined;}
      else next.row.setup=a.id;
    }
  },
  onActivityStart(p,a){
    inc(starts,a.kind);
    if(!next || next.person!==p.id || next.row.setup!==a.id || p.activity!==a || a.data.optKey!==next.key) return;
    const {row,category}=next;
    next=undefined;
    row.activity=a.id;row.kind=a.kind;row.label=a.label;row.plan=a.data.forPlan;
    active.set(a.id,row);
    if(arm==='on' && row.reason)
      pending.push({row,category,person:p.id,activity:a.id});
  },
  onActivityEnd(p,a,outcome,detail){
    original.onActivityEnd?.(p,a,outcome,detail);
    inc(ends,a.kind+':'+outcome);
    const row=active.get(a.id);
    if(row){Object.assign(row,{outcome,detail,end:w.tick,cycles:a.cycle});active.delete(a.id);}
  },
  onWolfBite(){bites++;},
  onTransfer(e){if(e.reason==='offered gift'){gifts+=e.n;transfers.push({...e,tick:w.tick});}},
};
const days:unknown[]=[];
probe.on=true;
const start=performance.now(),cpu=process.cpuUsage();
let snapshotMs=0;
while(w.tick<30*DAY){
  stepWorld(w);
  stage1.sample();
  for(const p of w.persons){
    if(p.activity?.phase==='travel') travel++;
    if(p.injury && p.injury.since===w.tick-1) inc(injuries,p.injury.kind);
  }
  for(const {row,category,person,activity} of pending){
    const seen=moments.get(category)??new Set<number>();
    if(seen.size>=5 || seen.has(person) || !w.persons.some(p=>p.id===person && p.activity?.id===activity)) continue;
    const file=category+'-'+person+'-'+activity+'.save.json';
    const t=performance.now();
    capture(file);snapshotMs+=performance.now()-t;
    row.file=id+'-'+arm+'-'+file;
    seen.add(person);moments.set(category,seen);
  }
  pending.length=0;
  if(w.tick%DAY===0){
    const t=performance.now();
    const size=w.tick%(10*DAY)===0 ? Buffer.byteLength(serializeWorld(w,6)) : undefined;
    const balanced=conservationReport(w);
    const sample={day:w.tick/DAY,living:w.persons.length,balanced,size,rss:process.memoryUsage().rss,
      elapsed:(t-start)/1000,decisions:probe.decisions};
    days.push(sample);console.log(JSON.stringify(sample));snapshotMs+=performance.now()-t;
  }
}
const elapsed=(performance.now()-start)/1000,used=process.cpuUsage(cpu);
const {examples,files,...summary}=stage1.result();
write('decisions.json',JSON.stringify(events));
write('stage1.json',JSON.stringify(examples));
write('report.json',JSON.stringify({seed,arm,initial,fork,founders,tick:w.tick,elapsed,cpu:(used.user+used.system)/1e6,
  snapshotMs,days,probe:probeSnapshot(),starts,ends,travel,bites,injuries,transfers,gifts,births:w.birthCount??0,
  created:w.ledger.created,balanced:conservationReport(w),...summary},null,2));
restore?.();
