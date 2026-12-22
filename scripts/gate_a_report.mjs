// Gate A analysis: reads free_time_observe.ts outputs, writes JSON + markdown tables. node gate_a_report.mjs <labRoot>
import fs from 'node:fs';
import { survival } from './lab/emotional.mjs';
const root=process.argv[2];
const SEEDS=['meadow','river','forest'],BR=['control','nudge1','nudge2'];
const WORK='build haul repair craft till plant tend harvest gather operate tool_work cart_haul plan_site explore hunt butcher gear_work animal_work fetch_water deposit withdraw tree_work hang_skin'.split(' ');
const SOCIAL='socialize converse visit host_meal attend_meal attend give care'.split(' ');
const LEIS='wander alone play sing'.split(' ');
const add=(t,o,f=1)=>{for(const[k,v]of Object.entries(o||{}))if(typeof v==='number')t[k]=(t[k]||0)+v*f};
const mean=a=>a.reduce((x,y)=>x+y,0)/a.length;
const sd=a=>{const m=mean(a);return Math.sqrt(a.reduce((x,y)=>x+(y-m)**2,0)/(a.length-1))};
const r=(x,n=3)=>Math.round(x*10**n)/10**n;

function run(dir,days){
  const P={},C={},M={},T={},E={},V={},G={},L={},H={},CH={};let step=0;const life=[],starts={};let save12=0,save=0,alive=0,personDays=0,prefs=null;
  for(let d=1;d<=days;d++){
    const f=`${dir}/${d}.json`;if(!fs.existsSync(f))return null;
    const j=JSON.parse(fs.readFileSync(f));
    for(const p of Object.values(j.people))add(P,p);
    add(C,j.causes);add(M,j.moments);add(T,j.time);add(E,j.ends);add(V,j.valid);add(G,j.gaps);add(H,j.hist);add(CH,j.choices);
    for(const[id,s]of Object.entries(j.starts)){starts[id]??={};add(starts[id],s)}
    life.push(j.life);
    personDays+=j.life.alive;alive=j.life.alive;step+=j.stepMs;save=j.saveBytes;if(d===12)save12=j.saveBytes;if(j.prefs)prefs=j.prefs;
  }
  const { deaths, causes: dc } = survival(dir, life);
  const n=P.awake,sh=ks=>100*ks.reduce((a,k)=>a+(P['time '+k]||0),0)/n;
  const mm=P.sum/n,msd=Math.sqrt(P.sumsq/n-mm*mm);
  // percentiles of mood over awake person-ticks
  const hs=Object.entries(H).map(([k,v])=>[Number(k),v]).sort((a,b)=>a[0]-b[0]);const tot=hs.reduce((a,b)=>a+b[1],0);
  const pct=q=>{let c=0;for(const[k,v]of hs){c+=v;if(c>=q*tot)return k}};
  const opp=Object.entries(M).filter(([k])=>k.startsWith('opportunity|')).reduce((a,[,v])=>a+v,0);
  const cls={};for(const[k,v]of Object.entries(M))if(k.includes('|')){const c=k.split('|')[0];cls[c]=(cls[c]||0)+v}
  const tAwake=T.awake,tBy={};for(const[k,v]of Object.entries(T))if(k!=='awake')tBy[k]=100*v/tAwake;
  const oppEnds={};for(const[k,v]of Object.entries(E))if(k.startsWith('opportunity ')){const o=k.split(' ')[2];oppEnds[o]=(oppEnds[o]||0)+v}
  const oe=Object.values(oppEnds).reduce((a,b)=>a+b,0);
  // concentration over opportunity starts (>=10 starts)
  const conc=[];for(const[id,s]of Object.entries(starts)){const tot=Object.values(s).reduce((a,b)=>a+b,0);if(tot<10)continue;const [k,v]=Object.entries(s).sort((a,b)=>b[1]-a[1])[0];conc.push({id,tot,kind:k,share:v/tot})}
  const src={};for(const[k,v]of Object.entries(C)){const[m,...kind]=k.split(' ');const kk=kind.join(' ');if(!kk.startsWith('lift:')&&!kk.startsWith('pride'))continue;const cat=kk.startsWith('pride')?'pride':kk.split(':')[1];src[cat]??={raw:0,effect:0};src[cat][m==='raw'?'raw':'effect']+=v/n}
  return {mood:mm,moodSd:msd,p10:pct(.1),p50:pct(.5),p90:pct(.9),travel:sh(['travel']),leisure:sh(LEIS),social:sh(SOCIAL),rest:sh(['rest']),work:sh(WORK),
    sleep:100*P['time sleep']/(n+P['time sleep']),critHunger:100*(P['critical hunger']||0)/n,critThirst:100*(P['critical thirst']||0)/n,
    critAny:100*['hunger','thirst','safety','energy','warmth'].reduce((a,k)=>a+(P['critical '+k]||0),0)/n,
    alive,deaths,deathCauses:dc,msPerDay:step/days,saveBytes:save,save12,
    decisions:M.all||0,classes:cls,moments:M,oppPerPersonDay:opp/personDays,oppTotal:opp,
    validation:V,matchRate:(V.match||0)/((V.match||0)+(V.differ||0)+(V.none_started||0)),
    timeByOrigin:tBy,discretionaryTime:(tBy['opportunity act']||0)+(tBy['opportunity travel']||0),discretionaryAct:tBy['opportunity act']||0,
    oppEnds,oppSuccess:oe?(oppEnds.success||0)/oe:0,gaps:G,recPresent:(M.rec_present||0)/(M.all||1),
    concentration:conc.filter(c=>c.share>0.6),concCount:conc.length,moodSources:src,boosterChanges:CH.boosters||0,launches:CH.launch||0,prefs};
}
const out={};
for(const[label,sub,days]of[['326_12','base',12],['326_36','base',36],['325_12','base325',12]])
  for(const s of SEEDS){out[label+'_'+s]=BR.map(b=>run(`${root}/${sub}/${s}-${b}`,days));}
fs.writeFileSync(`${root}/gate_a_summary.json`,JSON.stringify(out,null,1));
// compact markdown table: mean ± sd across branches
const keys=['mood','moodSd','p10','p50','p90','travel','leisure','discretionaryTime','discretionaryAct','oppPerPersonDay','matchRate','recPresent','oppSuccess','social','work','rest','sleep','critAny','critHunger','critThirst','alive','deaths','msPerDay','saveBytes'];
const lines=['| metric | '+Object.keys(out).join(' | ')+' |','|---|'+Object.keys(out).map(()=>'---:').join('|')+'|'];
for(const k of keys){lines.push('| '+k+' | '+Object.values(out).map(rs=>{if(rs.some(x=>!x))return 'n/a';const a=rs.map(x=>x[k]);return r(mean(a),k==='saveBytes'||k==='msPerDay'?0:3)+' ± '+r(sd(a),k==='saveBytes'||k==='msPerDay'?0:3)}).join(' | ')+' |')}
fs.writeFileSync(`${root}/gate_a_table.md`,lines.join('\n')+'\n');
console.log(lines.join('\n'));
