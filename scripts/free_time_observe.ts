// Gate A observer (no simulation change): free time, discretionary opportunity and the matched rules 326 baseline.
// Usage: vite-node scripts/free_time_observe.ts -- <out> <seed> <rules> <days> <branch: control|nudge:N>
//
// Everything here reads the world. The only calls into the decision code are the inspector's own trace-free pair,
// generateOptions(world, p, true, true) and rankOptions(ctx) (src/sim/inspect.ts auditOpportunities). The control
// branch's daily hashes are compared with an observer-free run to prove nothing was perturbed.
//
// A free decision happens in world.ts stepPerson when a person has no activity and tick >= nextThink. Before each tick
// the observer predicts who will decide, re-ranks their options in observer mode, classifies the moment and runs a
// counterfactual flip test on the same legal candidates. After the tick it checks the prediction against the choice
// actually recorded (p.lastDecision), so the reconstruction's accuracy is measured, not assumed.
import {mkdirSync,writeFileSync,renameSync} from 'node:fs';
import {performance} from 'node:perf_hooks';
import {createWorld} from '../src/sim/factory';
import {currentWorldSettings} from '../src/sim/profiles';
import {stepWorld,hashWorld} from '../src/sim/world';
import {serializeWorld} from '../src/app/save';
import {DAY,CRITICAL} from '../src/sim/constants';
import {allocation,moodWeight,remaining} from '../src/sim/mood';
import {AREAS,areaOfActivity,areaOfOption,hasPreferences,pullOf,setPreferences} from '../src/sim/rules_327';
import {hasMemories,setMemories} from '../src/sim/rules_328';
import {hasAnticipation,setAnticipation} from '../src/sim/rules_329';
import {hasFulfilment,setFulfilment} from '../src/sim/rules_330';
import {deathsSince,emotionalTrace} from './lab/emotional_trace';
import {lifeTrace} from './lab/life_trace';
import {generateOptions,rankOptions} from '../src/sim/decision';
import {intentFor} from '../src/sim/intent';
import {hashUnit} from '../src/sim/rng';
import {stageOf} from '../src/sim/people';
import {personalWorkTaste} from '../src/sim/temperament';
import {gitProvenance} from './observers/provenance';
import type {Option} from '../src/sim/optutil';
import type {Activity, Person} from '../src/sim/types';
import {hasFireCheck} from '../src/sim/fire_check';

import {parseIntervention} from './lab/lab';
import {nudgeWorld} from './lab/nudge';
import {conservationReport} from '../src/sim/economy';
import {validateRulesVersion} from '../src/sim/rulesversion';
const args=process.argv.slice(2).filter(x=>x!=='--');
const traceMode=args.at(-1)==='trace', lifeMode=args.at(-1)==='life';
if(traceMode||lifeMode)args.pop();
const [out,seed,rules,daysArg='36',branch='control',removal]=args;
const version = validateRulesVersion(Number(rules));
if (!version.ok) throw new Error(version.reason);
if(removal) parseIntervention(removal).install!();
const DAYS=Number(daysArg);
mkdirSync(out,{recursive:true});
const w=createWorld({...currentWorldSettings('normal',seed,{immigration:true}),rulesVersion:Number(rules)});
// nudge:N as in scripts/lab/lab.ts with --fork 0: a new random stream before the first tick, nothing else
const nudge=branch.startsWith('nudge:')?Number(branch.split(':')[1]):0;
nudgeWorld(w,nudge);
const trace=traceMode?emotionalTrace(w):undefined;
const ordinary=lifeMode?lifeTrace(w):undefined;
writeFileSync(out+'/meta.json',JSON.stringify({settings:w.settings,days:DAYS,branch,removal,traceMode,lifeMode:lifeMode||undefined,git:gitProvenance()}));

// Direct relief of a bodily need. Provisioning (gathering food, fetching water, farming) is work a taste could steer.
const SURVIVAL=new Set(['eat','eat_store','drink','sleep','rest','warm','flee','defend']);
const OBLIGATION=new Set(['fulfill','care']);
const RECREATION=new Set(['wander','alone','play','sing','socialize','converse','visit','attend']);
const FLIP_B=6;                       // the existing bounded nudge size (learning.ts PAY_NUDGE_MAX, trade): what a preference could plausibly add
const GAP_STEPS=[1,2,4,6,10,20,40];   // smallest nudge that would put the best recreational candidate on top (sampled)
const isSurv=(o:Option)=>SURVIVAL.has(o.kind);
type Counts=Record<string,number>;
const inc=(c:Counts,k:string,n=1)=>{c[k]=(c[k]??0)+n};

const mw=(p:Person,o:Option)=>p.mood?moodWeight(p,o.kind):1;
function topAfter(ctx:ReturnType<typeof generateOptions>,target:Option,delta:number):string{
  // same legal candidates; only one option's score moves, by delta after mood weighting
  const opts=ctx.options.map(o=>o===target?{...o,util:o.util+delta/Math.max(0.05,mw(ctx.p,o))}:o);
  return rankOptions({...ctx,options:opts})[0]?.key??'';
}

interface Moment{cls:string;sub:string;top:string;topKind:string;sensitive:boolean;rec:boolean;recRank:number;recGap:number;nonSurv:number;rows?:unknown;prefFrom?:string;prefArea?:string|null;memFrom?:string;antFrom?:string;fulFrom?:string}
function classify(p:Person):Moment|null{
  const ctx=generateOptions(w,p,true,true);
  // The moment is classified as the situation stands without learned preferences (rules 327 switched off), so a stage
  // that adds preferences is measured on the same footing as the baseline. The prediction checked against the actual
  // choice is the ranking with preferences on.
  const prefs=hasPreferences(w)&&!!p.taste;
  const mems=hasMemories(w)&&!!p.memories?.length;
  const ants=hasAnticipation(w)&&!!p.looking?.length;
  const fulfilled=hasFulfilment(w)&&!!p.goal?.fulfilment;
  if(prefs)setPreferences(false);
  if(mems)setMemories(false);
  if(ants)setAnticipation(false);
  if(fulfilled)setFulfilment(false);
  try{return classifyWith(p,ctx,prefs,mems,ants,fulfilled)}finally{
    if(prefs)setPreferences(true);
    if(mems)setMemories(true);
    if(ants)setAnticipation(true);
    if(fulfilled)setFulfilment(true);
  }
}
function classifyWith(p:Person,ctx:ReturnType<typeof generateOptions>,prefs:boolean,mems:boolean,ants:boolean,fulfilled:boolean):Moment|null{
  const ranked=rankOptions(ctx);
  if(!ranked.length)return {cls:'no_options',sub:'',top:'',topKind:'',sensitive:false,rec:false,recRank:-1,recGap:-1,nonSurv:0};
  const offTop=ranked[0];
  // rules 327 counterfactual: the same legal candidates ranked with learned preferences on, against the ranking above (off)
  let prefFrom:string|undefined,prefArea:string|null|undefined,top=offTop;
  let memFrom:string|undefined;
  if(prefs){setPreferences(true);const onTop=rankOptions(ctx)[0];if(onTop&&onTop.key!==offTop.key){prefFrom=offTop.key;prefArea=areaOfOption(p,onTop);top=onTop}}
  if(mems){setMemories(true);const both=rankOptions(ctx)[0];if(both&&both.key!==top.key){memFrom=top.key;top=both}}
  let antFrom:string|undefined;
  if(ants){setAnticipation(true);const all=rankOptions(ctx)[0];if(all&&all.key!==top.key){antFrom=top.key;top=all}}
  let fulFrom:string|undefined;
  if(fulfilled){setFulfilment(true);const all=rankOptions(ctx)[0];if(all&&all.key!==top.key){fulFrom=top.key;top=all}setFulfilment(false)}
  if(ants)setAnticipation(false);
  if(mems)setMemories(false);
  if(prefs)setPreferences(false);
  const nonSurv=ranked.filter(o=>!isSurv(o));
  const recIdx=ranked.findIndex(o=>RECREATION.has(o.kind));
  const m:Moment={cls:'',sub:'',top:top.key,topKind:top.kind,sensitive:false,rec:recIdx>=0,recRank:recIdx,recGap:-1,nonSurv:nonSurv.length,prefFrom,prefArea,memFrom,antFrom,fulFrom};
  if(ctx.criticals.length||offTop.kind==='flee'||offTop.kind==='defend'){m.cls='survival_critical';m.sub=ctx.criticals.join('+')||offTop.kind;return m}
  if(OBLIGATION.has(offTop.kind)){m.cls='obligation';m.sub=offTop.kind;return m}
  if(nonSurv.length<2){m.cls='no_alternatives';m.sub=ctx.options.some(o=>RECREATION.has(o.kind))?'recreation_filtered':'no_recreation_offered';return m}
  // flip test: could a bounded taste of FLIP_B for a non-survival candidate, or against a non-survival offTop, change the offTop?
  const cands=nonSurv.filter(o=>o!==offTop).slice(0,6);
  let flip=cands.some(c=>topAfter(ctx,c,FLIP_B)===c.key);
  if(!flip&&!isSurv(offTop))flip=topAfter(ctx,offTop,-FLIP_B)!==offTop.key;
  m.sensitive=flip;
  const plan=intentFor(p,offTop)!==null;
  if(flip){m.cls='opportunity';m.sub=plan?'top_is_plan_step':isSurv(offTop)?'top_is_relief':RECREATION.has(offTop.kind)?'top_is_recreation':'top_is_work';}
  else{m.cls='dominated';m.sub=plan?'plan_step':isSurv(offTop)?'relief_noncritical':RECREATION.has(offTop.kind)?'recreation':'work';}
  // sampled: how far behind is the best recreational candidate? (smallest tested nudge that puts it on top)
  if(recIdx>0&&hashUnit(p.id,w.tick,0x9a7)<0.25){
    const r=ranked[recIdx];
    m.recGap=GAP_STEPS.find(b=>topAfter(ctx,r,b)===r.key)??999;
    m.rows=ranked.slice(0,5).map(o=>[o.kind,o.label.slice(0,40),Math.round(o.util*10)/10,Math.round(mw(p,o)*100)/100,intentFor(p,o)?1:0]);
  }
  return m;
}

const origin=new Map<number,string>();    // activity id -> class of the free decision that started it
const prev=new Map<number,unknown>();
const lastSeq=new Map<number,number>();
const anticipated=new Set<string>(),settledOcc=new Set<number>();
const changedStarts = new Map<number, string>();
let stepMs=0;
for(let day=1;day<=DAYS;day++){
  const people:Record<number,Counts>={},hist:Counts={},causes:Counts={},choices:Counts={};
  const moments:Counts={},time:Counts={},ends:Counts={},starts:Record<number,Counts>={},areaStarts:Record<number,Counts>={},valid:Counts={},samples:unknown[]=[],gaps:Counts={},prefSamples:unknown[]=[],apps:Counts={},prefTo:Record<number,Counts>={},fails:Record<number,Counts>={};
  const deathCursor = w.deceased.length;
  const displaced:Counts={}, adaptation:Counts={};
  const journeys: Counts | undefined = trace ? {} : undefined;
  const gatherings: { person: number; id: number; attended: boolean }[] = [];
  // Pair checks with ordinary warming even across a day boundary. Read the actor's
  // belief and actual work progress at each boundary, never infer arrival from a start.
  const fireTrips: unknown[] = [];
  function fireEvent(p: Person, a: Activity, event: string, detail?: string): void {
    if (a.kind !== 'warm') return;
    const b = p.beliefs[a.targetId];
    fireTrips.push({ tick: w.tick, person: p.id, name: p.name, activity: a.id, key: a.data.optKey,
      target: a.targetId, event, detail, phase: a.phase, progress: a.progress, warmth: p.needs.warmth,
      seen: b?.seen, src: b?.src, fuel: b?.fuel, distance: b && Math.hypot(p.x - b.x, p.y - b.y) });
  }
  w.hooks={...w.hooks,...trace?.hooks,...ordinary?.hooks,
    onActivityStart(p, a) {
      trace?.hooks.onActivityStart?.(p, a);
      ordinary?.hooks.onActivityStart?.(p, a);
      fireEvent(p, a, 'start');
    },
    onAppraisal(p, app, why, previous) {
      trace?.hooks.onAppraisal?.(p, app, why, previous);
      ordinary?.hooks.onAppraisal?.(p, app, why, previous);
      // Count at admission only. A second pass over the day-end goal would duplicate the same event.
      if (p.goal?.fulfilment?.app === app.id) inc(apps, 'fulfilment ' + app.cause);
      const m = p.memories?.find(x => x.app === app.id);
      if (m) inc(apps, m.n === 1 ? 'memory_created' : 'memory_reinforced');
    },
    onAdaptation(p, source, app, response, admitted) {
      trace?.hooks.onAdaptation?.(p, source, app, response, admitted);
      inc(adaptation, source + ' ' + response + (admitted ? ' admitted' : ' withheld'));
    },
    onMoodChoice(p,a,n,b){inc(choices,'launch');if(a!==b)inc(choices,'boosters')},
    onThoughtChange(p,t,removed){
      trace?.hooks.onThoughtChange?.(p,t,removed);
      if(t.kind==='missed_gathering')inc(apps,'missed_gathering');
      if(t.kind==='lift:fun:anticipation')inc(apps,'anticipation_lift');
      // Record admitted recollections even when the underlying memory is evicted later.
      if(t.kind==='lift:fun:memory'||t.kind==='lift:bond:memory'||t.kind==='memory:sore')inc(apps,'recall '+t.kind);
    },
    onActivityEnd(p,a,outcome,detail){trace?.end(p,a,outcome,detail);inc(ends,(origin.get(a.id)??'other')+' '+a.kind+' '+outcome);origin.delete(a.id);
      ordinary?.end(p,a,outcome,detail);
      fireEvent(p, a, outcome, detail);
      const stage = changedStarts.get(a.id);
      if (stage) inc(ends,stage+' '+outcome);
      changedStarts.delete(a.id);
      const ar=areaOfOption(p,{kind:a.kind,targetId:a.targetId,key:String(a.data.optKey??'')} as never)??(a.data.stype?'gather':'none');const f=fails[p.id]??={};inc(f,ar+' '+outcome)},
  };
  for(let i=0;i<DAY;i++){
    const t0=w.tick;
    // predict this tick's free decisions (world.ts stepPerson) from the state before the tick
    const predicted=new Map<number,Moment|null>();
    for(const p of w.persons){
      if(!p.alive||p.activity||t0<p.nextThink||(p.cooldowns.pause??0)>t0||p.suspended)continue;
      predicted.set(p.id,classify(p));
    }
    const s=performance.now();stepWorld(w);stepMs+=performance.now()-s;
    trace?.afterTick();
    ordinary?.afterTick();
    for(const [id,m] of predicted){
      const p=w.byId.get(id) as Person|undefined;
      const d=p?.lastDecision;
      if(!p||!d||d.tick!==t0||d.trigger!=='free'){inc(valid,'no_free_decision');continue}
      if(!m)continue;
      inc(moments,m.cls+'|'+m.sub);inc(moments,'all');
      if(m.rec)inc(moments,'rec_present');
      const got=(p.activity?.data.optKey as string|undefined)??'';
      inc(valid,got===m.top?'match':d.chosen?'differ':'none_started');
      if(m.fulFrom!==undefined){inc(moments,'ful_changed');if(got===m.top){inc(moments,'ful_changed_executed');if(prefSamples.length<40)prefSamples.push([t0,p.name,p.id,'fulfilment',m.fulFrom,m.top,p.goal?.fulfilment?.app,p.lastDecision?.because?.slice(0,140)])}}
      if(m.antFrom!==undefined){inc(moments,'ant_changed');if(got===m.top){inc(moments,'ant_changed_executed');if(prefSamples.length<40)prefSamples.push([t0,p.name,p.id,'anticipation',m.antFrom,m.top,null,p.lastDecision?.because?.slice(0,140)])}}
      if(m.memFrom!==undefined){inc(moments,'mem_changed');if(got===m.top){inc(moments,'mem_changed_executed');if(prefSamples.length<40)prefSamples.push([t0,p.name,p.id,'memory',m.memFrom,m.top,null,p.lastDecision?.because?.slice(0,140)])}}
      if(m.prefFrom!==undefined){inc(moments,'pref_changed');inc(moments,'pref_changed '+m.cls);if(got===m.top){inc(moments,'pref_changed_executed');{const t=prefTo[p.id]??={};inc(t,String(m.prefArea))}if(prefSamples.length<40)prefSamples.push([t0,p.name,p.id,m.cls,m.prefFrom,m.top,m.prefArea,p.lastDecision?.because?.slice(0,120)])}}
      if(p.activity&&d.chosen){
        origin.set(p.activity.id,m.cls);
        if (got === m.top && (m.prefFrom || m.memFrom || m.antFrom || m.fulFrom)) {
          // Attribute to the last actual flip. Earlier sequential tilts may have been superseded.
          changedStarts.set(p.activity.id, m.fulFrom ? 'fulfilment' : m.antFrom ? 'anticipation' : m.memFrom ? 'memory' : 'preference');
        }
        if(m.cls==='opportunity'){const c=starts[p.id]??={};inc(c,p.activity.kind);const ar=areaOfActivity(w,p,p.activity);const ca=areaStarts[p.id]??={};inc(ca,ar??'none')}
        inc(moments,'chosen '+m.cls+' '+p.activity.kind);
      }
      if(m.recGap>=0){inc(gaps,m.cls+' '+m.recGap);if(samples.length<60)samples.push([t0,p.name,p.id,m.cls,m.recGap,m.rows])}
    }
    for(const p of w.persons){
      if(!p.alive)continue;
      const c=people[p.id]??={};
      if(p.looking)for(const l of p.looking)if(l.key.startsWith('g:'))anticipated.add(p.id+':'+l.key.slice(2));
      const a=p.activity,k=a?.kind??'idle';
      if(prev.get(p.id)!==a)prev.set(p.id,a);
      const sleeping=p.pose==='sleep',travel=p.pose==='walk'||p.pose==='run';
      const act=sleeping?'sleep':travel?'travel':k;
      inc(c,'time '+act);
      if(sleeping)continue;
      const cls=a?(origin.get(a.id)??'other_start'):'no_activity';
      inc(time,cls+(travel?' travel':' act'));inc(time,'awake');
      if (journeys && travel) {
        inc(journeys, k);
        if (a && trace?.changed(a.id)) inc(journeys, 'changed ' + k);
      }
      const m=p.mood?.level??0,ts=p.mood?.thoughts??[];
      inc(c,'awake');inc(c,'sum',m);inc(c,'sumsq',m*m);inc(hist,String(Math.round(m)));
      for(const key of ['hunger','thirst','safety','energy','warmth'] as const)if(p.needs[key]<CRITICAL[key])inc(c,'critical '+key);
      const pts=(w.settings.rulesVersion??0)>=326?allocation(w,ts):undefined;
      // A simultaneous cap effect, holding the person's other thoughts and their order fixed.
      // This cannot see an earlier thought refused admission or a displaced future outcome.
      if (pts && ts.some(t => t.until > w.tick && addedLift(t.kind))) {
        const baseline = allocation(w,ts.filter(t => !addedLift(t.kind)));
        let index = 0;
        for (let j=0;j<ts.length;j++) if (!addedLift(ts[j].kind)) {
          const lost = baseline[index++] - pts[j];
          if (lost > 1e-9) inc(displaced,ts[j].kind,lost);
        }
      }
      for(let j=0;j<ts.length;j++){const t=ts[j];if(t.until<=w.tick)continue;
        const raw=remaining(w,t);
        inc(causes,'raw '+t.kind,raw);inc(causes,'effect '+t.kind,pts?pts[j]:raw)}
    }
  }
  const alive=w.persons.filter(p=>p.alive);
  const life = deathsSince(w, deathCursor);
  life.alive=alive.length;life.adults=alive.filter(p=>stageOf(w,p)==='adult').length;
  if (!conservationReport(w).ok) throw new Error('Resource imbalance on day '+day);
  const save=serializeWorld(w);
  for(const p of alive)for(const l of p.looking??[])inc(apps,'looking_entries');
  for(const o of w.occasions??[])if(o.status==='done'&&!settledOcc.has(o.id)){settledOcc.add(o.id);for(const k of anticipated){const [pid,oid]=k.split(':').map(Number);if(oid!==o.id)continue;
    const attended=o.attended.includes(pid);
    inc(apps,attended?'anticipated_attended':'anticipated_not_attended');
    gatherings.push({person:pid,id:oid,attended});
    anticipated.delete(k)}}
  for(const p of alive){if(p.memories){inc(apps,'memories',p.memories.length);inc(apps,'memory_people');inc(apps,'recalls_total',p.memories.reduce((a,m)=>a+m.recalls,0))}}
  for(const p of alive){for(const a of p.taste?.apps??[])if(a.tick>=w.tick-DAY)inc(apps,a.area+' '+a.cat);const sq=p.taste?.seq??0;inc(apps,'total',sq-(lastSeq.get(p.id)??0));lastSeq.set(p.id,sq)}
  const tastes=day===DAYS||day===12?alive.map(p=>[p.id,Object.fromEntries(AREAS.map(ar=>[ar,pullOf(w,p,ar)]).filter(([,x])=>x).map(([ar,x])=>[ar,[(x as {v:number}).v,(x as {n:number}).n,(x as {fatigue:number}).fatigue]]))]):undefined;
  const prefs=day===DAYS||day===12?alive.map(p=>[p.id,personalWorkTaste(w,p),p.goal?.kind??null,p.dailyRoutines?.entries.length??0,Object.entries(p.payoff??{}).map(([k,v])=>[k,(v as {r:number}).r])]):undefined;
  const file=out+'/'+day;
  writeFileSync(file+'.tmp',JSON.stringify({people,hist,causes,displaced,gatherings,choices,moments,time,journeys,adaptation,ends,starts,areaStarts,prefTo,fails,valid,gaps,samples,prefSamples,apps,tastes,life,prefs,
    fireTrips:hasFireCheck(w)?fireTrips:undefined,
    trace:trace?.day(),ordinary:ordinary?.day(),hash:hashWorld(w),saveBytes:Buffer.byteLength(save),stepMs:Math.round(stepMs)}));
  renameSync(file+'.tmp',file+'.json');
  if(day===12||day===DAYS)writeFileSync(out+`/day${day}.save.json`,save);
  stepMs=0;
  console.log(day,w.tick,new Date().toISOString());
}

function addedLift(kind: string): boolean {
  return kind === 'lift:fun:anticipation' || kind === 'lift:bond:memory' || kind === 'lift:fun:memory';
}
