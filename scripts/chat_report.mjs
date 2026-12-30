// Offline analysis of chat_study. IDs and ticks are local to a seed.
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
const [dir,enabled='contact',control='paired']=process.argv.slice(2);
const read=(a,i,n=0)=>JSON.parse(readFileSync(join(dir,a+'-'+i+'-'+n+'.json'),'utf8'));
const normal=(a,n=0)=>Array.from({length:10},(_,i)=>read(a,i+1,n));
const sum=xs=>xs.reduce((a,b)=>a+b,0);
const mean=xs=>sum(xs)/xs.length;
const fmt=n=>Number.isFinite(n)?Number(n.toFixed(2)):'–';
const by=(xs,f)=>Object.groupBy(xs,f);
const counts=(xs,f)=>Object.fromEntries(Object.entries(by(xs,f)).map(([k,v])=>[k,v.length]).sort((a,b)=>b[1]-a[1]));
const emit=console.log;
const dataset=normal(enabled),off=normal(control),nudges=normal('base',1);
const events=rs=>rs.flatMap(r=>r.events);
const isTurn=e=>e[1]==='turn';
const opening=e=>isTurn(e)&&['raise','return','change'].includes(e[7].act);
const isStory=e=>opening(e)&&e[7].subject.tale;
const isReport=e=>opening(e)&&e[7].subject.topic==='news';
const dist=arr=>[0,.5,.9,1].map(x=>arr.toSorted((a,b)=>a-b)[Math.floor(x*(arr.length-1))]).join(' / ');
function summary(rs){
  const ev=events(rs), n=counts(ev,e=>e[1]);
  const samples=rs.flatMap(r=>r.days),life=sum(samples.map(s=>s[0]));
  const work=keys=>100*sum(rs.map(r=>sum(keys.map(k=>r.work[k]??0))))/sum(rs.flatMap(r=>Object.values(r.work)));
  const ends=ev.filter(e=>['success','interrupted'].includes(e[1]));
  const spoken=ev.filter(e=>e[1]==='turn'||e[1]==='line');
  const commitments=rs.flatMap(r=>r.commitments??[]);
  return {
    'Approaches reaching check':(n.accepted??0)+(n.declined??0)+(n.unavailable??0),'Unavailable before acceptance':n.unavailable??0,Accepted:n.accepted??0,Declined:n.declined??0,Completed:n.success??0,Interrupted:n.interrupted??0,
    'Emitted chat lines':spoken.length,'Distinct wordings':new Set(spoken.map(e=>e[6])).size,
    'Mean elapsed ticks at end':mean(ends.map(e=>e[5])),
    'Living at end, total':sum(rs.map(r=>r.days.at(-1)[0])),
    'Deaths recorded':sum(rs.map(r=>r.deaths?.length)),
    'Hunger reserve':sum(samples.map(d=>d[1]))/life,'Thirst reserve':sum(samples.map(d=>d[2]))/life,
    'Energy':sum(samples.map(d=>d[3]))/life,'Mean source stock':mean(samples.map(d=>d[5])),
    'Sleep %':work(['sleep']),'Conversation %':work(['converse']),'Approach %':work(['socialize']),
    'Work sample %':work(['gather','build','craft','haul','till','plant','harvest','tree_work','fetch_water','operate','repair','animal_work']),
    'Interrupted activities':sum(rs.map(r=>r.endings?.interrupted)),
    'Affinity sum change':sum(rs.map(r=>r.finalAffinity-r.affinity)),
    'Linked requests sampled':commitments.length||NaN,'Fulfilled %':100*commitments.filter(k=>k==='fulfilled').length/commitments.length,
    'Ticks per second':1000*sum(rs.map(r=>r.ticks))/sum(rs.map(r=>r.ms)),
    'Mean end heap MiB':mean(rs.map(r=>r.heap/1048576)),'Mean save MiB':mean(rs.map(r=>r.bytes/1048576)),
    'Topic ms per world':mean(rs.map(r=>r.cost?.topics)),'Language, delivery and memory ms per world':mean(rs.map(r=>r.cost?.memory))
  };
}
function compare(a,b,c){
  const x=summary(a),y=summary(b),z=summary(c);
  emit('| Measure | Off | Nudge | Mean baseline | On |\n|---|---:|---:|---:|---:|');
  for(const k of Object.keys(x))emit('| '+[k,...[x[k],y[k],(x[k]+y[k])/2,z[k]].map(fmt)].join(' | ')+' |');
}
emit('# Rules 382 measurements\n\n## Normal worlds\n');
compare(off,nudges,dataset);
emit('\n## Per seed\n\n|Seed|Days|Living off → on|Accepted off → on|Threads|Returns|Retellings|Ticks/s off → on|\n|---|---|---|---|---|---|---|---|');
for(const r of dataset){
  const b=off[r.i-1],pair=f=>[b,r].map(f).join(' → ');
  emit('| '+[r.i,r.days.length,pair(x=>x.days.at(-1)[0]),pair(x=>summary([x]).Accepted),r.events.filter(e=>isTurn(e)&&e[7].turn===1).length,
  r.events.filter(e=>e[7]?.act==='return').length,r.events.filter(e=>isStory(e)&&e[7].subject.tale.depth).length,pair(x=>fmt(x.ticks*1000/x.ms))].join(' | ')+' |');
}
emit('\n## Large, two days\n');
compare([read(control,11)],[read('base',11,1)],[read(enabled,11)]);
emit('\n## Conversation observations\n');
const turns=events(dataset).filter(isTurn), topics=turns.filter(opening), stories=topics.filter(isStory), reports=topics.filter(isReport);
const threads=dataset.flatMap(r=>Object.values(by(r.events.filter(isTurn),e=>e[4])));
const show=(label,v)=>emit('- '+label+' — '+(typeof v==='object'?Object.entries(v).map(([k,n])=>k+' '+n).join(', ')||'none':v));
show('Lengths in lines',counts(threads,t=>t.length));
show('End durations, min / median / p90 / max',dist(events(dataset).filter(e=>e[1]==='success'||e[1]==='interrupted').map(e=>e[5])));
show('Topics including changes',counts(topics,e=>e[7].subject.topic));
show('Acts',counts(turns,e=>e[7].act));
show('Mean turns per thread',fmt(turns.length/threads.length));
show('Distinct subject keys within worlds, summed',sum(dataset.map(r=>new Set(r.events.filter(opening).map(e=>e[7].subject.key)).size)));
show('Different exact lines',new Set(turns.map(e=>e[6])).size+' of '+turns.length);
show('Most repeated lines',Object.fromEntries(Object.entries(counts(turns,e=>e[6])).slice(0,8)));
show('No recorded news or story effect',threads.filter(t=>!t.some(e=>e[7].heard)).length);
show('News',counts(reports,e=>e[7].heard));
show('News by previous hops',counts(reports,e=>e[7].subject.depth));
const bursts=dataset.map(r=>{
  const last=new Map();
  return r.events.filter(e=>e[1]==='interrupted').filter(e=>{
    const key=e[2]+'/'+e[3],prev=last.get(key);
    last.set(key,e[0]);
    return prev!==undefined&&e[0]-prev<8;
  }).length;
});
show('Same pair interrupted again within eight ticks',sum(bursts));
show('Potential provenance or contact violations in monitored turns',sum(dataset.map(r=>r.concerns?.length??NaN)));
show('News older than half a day',reports.filter(e=>e[0]-e[7].subject.seen>1200).length);
show('Topic replies at turn two',threads.filter(t=>t.length>=2&&t[1][7].subject.key===t[0][7].subject.key).length);
show('Stories by previous hops',counts(stories,e=>e[7].subject.tale.depth));
show('Stories by form',counts(stories,e=>e[7].subject.tale.form));
show('Retold forms',counts(stories.filter(e=>e[7].subject.tale.depth),e=>e[7].subject.tale.form));
show('Story receipt',counts(stories,e=>e[7].heard));
show('Fire listeners',counts(events(dataset).filter(e=>e[1].startsWith('fire')),e=>e[1]));
show('Speaking ages',counts(turns,e=>e[9]));
const persons=[],links=[],mismatches=[],after=[],children=[],lost=[],returns=[];
let repeats=0,duplicate=0;
for(const r of dataset){
  const t=r.events.filter(isTurn);
  const storyteller=new Set();
  for(const e of t.filter(opening)){
    const u=e[7].subject;
    if(isStory(e)){
      storyteller.add(e[2]);
      if(r.deaths.some(d=>d[0]===u.tale.origin&&d[2]<e[0]))after.push(e);
      if(r.initial.find(x=>x[0]===e[3])?.[2]==='child')children.push(e);
    }
    if(isReport(e))for(const a of r.actions)if(a[1]===e[3]&&a[3]===u.place&&a[5]===e[2]&&a[6]===u.seen&&a[7]===e[0])links.push([r.i,e[4],a[2],a[9]]);
    if(e[7].act==='return'){
      returns.push(e);
      if(!t.some(x=>x[0]===e[7].prior&&x[7].subject.key===u.key&&x[7].subject.owner===e[3]&&[x[2],x[3]].includes(e[2])))mismatches.push(e);
    }
  }
  const roots=new Set([...t.filter(isStory).map(e=>e[7].subject.tale.root),...(r.fire??[]).map(e=>e[3].root)]);
  for(const p of r.people.filter(p=>p[5]))for(const b of p[7]??[])if(r.ticks-b.kept<2400*(b.form==='account'?60:24))roots.delete(b.root);
  lost.push(roots.size);
  for(const p of r.initial){
    const own=t.filter(e=>e[2]===p[0]),raised=own.filter(opening);
    const attempts=r.events.filter(e=>e[2]===p[0]&&['accepted','declined'].includes(e[1])).length;
    persons.push({attempts,social:p[3].sociability,curious:p[3].curiosity,asked:own.filter(e=>e[7].act==='ask').length,
      lines:own.length,topics:new Set(raised.map(e=>e[7].subject.topic)).size,told:storyteller.has(p[0])});
  }
  for(const group of Object.values(by(t,e=>e[2]+'/'+e[3]))){
    duplicate+=group.length-new Set(group.map(e=>e[6])).size;
    const first=group.filter(opening);
    repeats+=first.filter((e,i)=>i&&e[7].subject.key===first[i-1][7].subject.key).length;
  }
}
show('Repeated exact lines in directed pairs',duplicate);
show('Consecutive same keys in directed pairs',repeats);
show('Founders, unique topic families per speaker including silent',dist(persons.map(p=>p.topics)));
show('Founders telling stories',persons.filter(p=>p.told).length);
show('Story audiences who started as children',children.length);
show('Tellings after origin death',after.length);
show('Spoken roots absent from active living tale memory at end',sum(lost));
show('Return references missing prior turn',mismatches.length+' of '+returns.length);
show('Targeted activities linked by listener, source, object, observation and delivery tick',JSON.stringify(links));
for(const [k,v] of Object.entries(by(persons,p=>p.social>=.5?'higher':'lower')))show(k+' sociability, attempts per founder',fmt(mean(v.map(p=>p.attempts))));
for(const [k,v] of Object.entries(by(persons,p=>p.curious>=.5?'higher':'lower')))show(k+' curiosity, questions per 100 lines',fmt(100*sum(v.map(p=>p.asked))/sum(v.map(p=>p.lines))));
for(const [k,v] of Object.entries(by(topics,e=>e[8]>18?'closer':'other')))show(k+' openings by subject',counts(v,e=>e[7].subject.topic));
for(const day of [1,10,20,30]){
  const samples=dataset.map(r=>r.days[day-1]);
  show('Day '+day+' stored discussions and tales per resident',[4,6].map(i=>fmt(sum(samples.map(d=>d[i]))/sum(samples.map(d=>d[0])))).join(' / '));
}
for(const a of [enabled,control]){
  const rows=[...normal(a),read(a,11)];
  show(a+' conservation and byte roundtrips',[rows.filter(r=>r.ok).length,rows.filter(r=>r.roundtrip).length].join(' / '));
}


function oral(rows,label){
  emit('\n## '+label+'\n');
  emit('|Seed|Days|End population|Deaths|Tellers|Tellings|Retold|Deepest sent|Later born|After death|Repeats|Checks|\n|---|---|---|---|---|---|---|---|---|---|---|---|');
  for(const r of rows){
    const paths=[...r.events.filter(isStory).map(e=>[e[0],e[2],e[3],e[7].subject.tale]),...r.fire];
    const unique=new Map(paths.map(x=>[x[0]+'/'+x[1]+'/'+x[3].root,x]));
    const all=[...unique.values()];
    const later=paths.filter(([tick,s,l,t])=>r.people.some(p=>p[0]===l&&p[2]>t.at&&p[2]<=tick));
    const post=all.filter(([tick,s,l,t])=>r.deaths.some(d=>d[0]===t.origin&&d[2]<tick));
    emit('| '+[r.i,r.days.length,r.days.at(-1)[0],r.deaths.length,new Set(all.map(x=>x[1])).size,all.length,
      all.filter(x=>x[3].depth>0).length,Math.max(0,...all.map(x=>x[3].depth)),later.length,post.length,
      all.length-new Set(all.map(x=>x[1]+'/'+x[3].root)).size,r.ok&&r.roundtrip&&!r.concerns.length?'pass':'inspect'].join(' | ')+' |');
  }
}
oral([...dataset,read(enabled,11)],'Tales in chat and at fires');
oral([12,13,14].map(i=>read(enabled,i)),'Closed cohorts');

emit('\n## Additional checks on ordinary worlds\n');
const receipts=[], relays=[], remembered=[], forgotten=[];
let open=0, stored=0, pairCount=0, secondary=0;
for(const r of dataset){
  const paths=[...r.events.filter(isStory).map(e=>[e[0],e[2],e[3],e[7].subject.tale,e[7].heard]),...r.fire];
  const seen=new Set();
  for(const [tick,s,l,t,status] of paths){
    if(status.endsWith('remembered'))receipts.push(t.form);
    const key=[tick,s,t.root].join('/');
    if(!seen.has(key)&&t.depth)relays.push(t.form);
    seen.add(key);
  }
  const threads=r.events.filter(isTurn);
  const updates=new Set();
  for(const e of threads){
    const u=e[7].subject;
    if(u.tale||u.topic==='news')continue;
    for(const [p,q] of [[e[2],e[3]],[e[3],e[2]]]){
      updates.add([p,q,u.owner,u.key].join('/'));
    }
  }
  for(const p of r.people.filter(p=>p[5])){
    for(const d of p[6]??[]){
      stored++;
      if(r.ticks-d.at<2400*(2+d.importance*4)){
        if(d.open)open++;
        updates.delete([p[0],d.partner,d.subject.owner,d.subject.key].join('/'));
        remembered.push(d.subject.topic);
      }
    }
  }
  forgotten.push(updates.size);
  for(const t of Object.values(by(threads,e=>e[4]))){
    if(t.length>1)pairCount++;
    if(t.some(e=>e[7].act==='change'&&e[2]!==t[0][2]))secondary++;
  }
}
show('Tales kept, including fires',counts(receipts,x=>x));
show('Retold, including fires',counts(relays,x=>x));
show('Stored discussion records on living people at end',stored);
show('Active records, open records',remembered.length+' / '+open);
show('Distinct person, partner, owner and subject combinations no longer active, including death and eviction',sum(forgotten));
show('Threads with replies',pairCount);
show('Threads where the second speaker changed subject',secondary);
show('Responses to reports',counts(turns.filter(e=>e[7].subject.topic==='news'&&!opening(e)),e=>e[7].act));
show('Correction results',counts(turns.filter(e=>e[7].act==='correct'),e=>e[7].heard));
