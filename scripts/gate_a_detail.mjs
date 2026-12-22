import fs from 'node:fs';
const S=JSON.parse(fs.readFileSync(process.argv[2]+'/gate_a_summary.json'));
const win=process.argv[3]||'326_36';
const runs=Object.entries(S).filter(([k])=>k.startsWith(win+'_')).flatMap(([k,v])=>v.map((r,i)=>({seed:k.split('_')[2],b:i,...r})));
const sum=(f)=>{const t={};for(const r of runs)for(const[k,v]of Object.entries(f(r)||{}))t[k]=(t[k]||0)+v;return t};
const show=(title,t,norm,top=40)=>{const tot=norm??Object.values(t).reduce((a,b)=>a+b,0);console.log('\n## '+title);for(const[k,v]of Object.entries(t).sort((a,b)=>b[1]-a[1]).slice(0,top))console.log(k.padEnd(48),(100*v/tot).toFixed(2)+'%',Math.round(v/runs.length))};
const M=sum(r=>Object.fromEntries(Object.entries(r.moments).filter(([k])=>k.includes('|'))));
show('decision moments by class|sub (share of free decisions)',M);
show('decision class',sum(r=>r.classes));
const ch=sum(r=>Object.fromEntries(Object.entries(r.moments).filter(([k])=>k.startsWith('chosen opportunity'))));
show('kind chosen at opportunity moments',ch,undefined,25);
show('awake time by origin of current activity (pct points, averaged)',sum(r=>r.timeByOrigin),100*runs.length);
const g={};for(const r of runs)for(const[k,v]of Object.entries(r.gaps)){g[k]=(g[k]||0)+v}
show('sampled: smallest nudge putting best recreation on top, by class',g,undefined,40);
show('opportunity-born activity outcomes',sum(r=>r.oppEnds));
console.log('\n## validation',JSON.stringify(sum(r=>r.validation)));
console.log('\n## concentration >60% of opportunity starts on one kind (>=10 starts)');
for(const r of runs)console.log(r.seed,r.b,'people with >=10 opp starts',r.concCount,'over 60%:',JSON.stringify(r.concentration.map(c=>[c.id,c.kind,Math.round(c.share*100),c.tot])));
console.log('\n## mood sources per awake person-tick (raw before clipping, effect after), mean of runs');
const ms={};for(const r of runs)for(const[k,v]of Object.entries(r.moodSources)){ms[k]??={raw:0,effect:0};ms[k].raw+=v.raw/runs.length;ms[k].effect+=v.effect/runs.length}
for(const[k,v]of Object.entries(ms).sort((a,b)=>b[1].raw-a[1].raw))console.log(k.padEnd(14),'raw',v.raw.toFixed(3),'effect',v.effect.toFixed(3),'clipped',(v.raw?100*(1-v.effect/v.raw):0).toFixed(1)+'%');
console.log('\nbooster choice changes',runs.map(r=>r.boosterChanges+'/'+r.launches).join(' '));
console.log('deaths causes',JSON.stringify(sum(r=>r.deathCauses)));
// individuality baseline from existing fixed and learned state
const p=runs.filter(r=>r.prefs).flatMap(r=>r.prefs);
const goals={},likes={};for(const x of p){goals[x[2]]=(goals[x[2]]||0)+1;if(x[1])likes[x[1].like]=(likes[x[1].like]||0)+1}
console.log('\npeople',p.length,'goals',JSON.stringify(goals),'work-taste likes',JSON.stringify(likes),'routine entries mean',(p.reduce((a,x)=>a+x[3],0)/p.length).toFixed(2));
const pay={};for(const x of p)for(const[k,v]of x[4]){(pay[k]??=[]).push(Math.log(v))}
for(const[k,a]of Object.entries(pay)){const m=a.reduce((x,y)=>x+y,0)/a.length;console.log('payoff log-ratio',k,'n',a.length,'sd',Math.sqrt(a.reduce((x,y)=>x+(y-m)**2,0)/a.length).toFixed(3))}
