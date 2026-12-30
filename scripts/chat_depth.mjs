// Compare the same normal and Large seeds in chat_study. Use the old rule
// number for both controls. No world has access to these diagnostics.
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
const [dir,enabled='family383',control='contact',nudge='oldchat']=process.argv.slice(2);
const load=(arm,n,i)=>JSON.parse(readFileSync(join(dir,arm+'-'+i+'-'+n+'.json'),'utf8'));
const sum=xs=>xs.reduce((a,b)=>a+b,0);
const percent=(x,y)=>100*x/y;
const fmt=x=>Number.isFinite(x)?Number(x.toFixed(2)):'–';
const count=(xs,pred)=>xs.filter(pred).length;
const common=(xs,n)=>Object.entries(Object.groupBy(xs,x=>x)).map(([k,v])=>[k,v.length]).sort((a,b)=>b[1]-a[1]).slice(0,n);
const print=console.log;
function study(rows){
  const threads=[],returns=[],updates=[],missing=[],answered=[],moves=[],sources=[];
  let repeated=0,same=0,reminders=0,delayed=0,independent=0;
  for(const r of rows){
    const turns=r.events.filter(e=>e[1]==='turn');
    const groups=Object.values(Object.groupBy(turns,e=>e[4]));
    threads.push(...groups);
    for(const pair of Object.values(Object.groupBy(turns,e=>e[2]+'/'+e[3]))){
      repeated+=pair.length-new Set(pair.map(e=>e[6])).size;
      const topics=pair.filter(e=>['raise','change','return'].includes(e[7].act));
      same+=count(topics,(e,i)=>i&&e[7].subject.key===topics[i-1][7].subject.key);
    }
    for(const lines of groups){
      for(const [i,e] of lines.entries()){
        const t=e[7],u=t.subject,act=t.act,reply=lines[i+1];
        if(act==='ask'&&reply?.[7].act==='answer'&&reply[7].subject.key===u.key)moves.push(e);
        if(act==='answer'&&u.tale?.depth&&u.tale.teller&&e[6].includes(u.tale.teller))sources.push(e);
        const update=['raise','change'].includes(act)&&u.updateOf!==undefined;
        if(!update&&act!=='return')continue;
        const at=update?u.updateOf:t.prior,owner=update?e[2]:e[3];
        const old=turns.find(x=>x[0]===at&&x[4]!==e[4]&&at<e[0]&&x[7].subject.key===u.key&&x[7].subject.owner===owner&&
          x[2]+x[3]===e[2]+e[3]&&[x[2],x[3]].includes(e[2]));
        if(!old||u.owner!==owner)missing.push([r.i,e[4],at]);
        if(update)updates.push(e);
        else {
          returns.push(e);
          if(reply&&['answer','joke'].includes(reply[7].act)&&reply[7].subject.key===u.key&&reply[2]===owner)answered.push(e);
          if(e[2]!==lines[0][2])independent++;
        }
        if(e[0]-at>=2400)delayed++;
        if(old)reminders++;
      }
    }
  }
  const all=threads.flat(),lines=all.map(e=>e[6]),body=all.filter(e=>e[7].act!=='close');
  const top=common(lines,10);
  const responses=body.filter(e=>!['raise','change','return'].includes(e[7].act));
  const shapes=threads.map(es=>es.map(e=>e[7].act).join(' '));
  const replies=responses.map(e=>e[6]);
  // Simple wording proxy. Replacing the work noun detects stock responses
  // that vary by a single area. This diagnostic never feeds the simulation.
  const workTerms=/gathering food|fishing|cutting timber|working stone|building|tending crops|making tools|carpentry|firing clay|smithing|baking|company|time alone|playing|music|telling stories|looking after people|exploring|hunting/gi;
  const patterns=responses.map(e=>e[7].subject.area?e[6].replace(workTerms,'<work>'):e[6]);
  const share=xs=>percent(sum(common(xs,10).map(x=>x[1])),xs.length);
  const events=rows.flatMap(r=>r.events),days=rows.flatMap(r=>r.days),life=sum(days.map(d=>d[0]));
  const work=keys=>percent(sum(rows.map(r=>sum(keys.map(k=>r.work[k]??0)))),sum(rows.flatMap(r=>Object.values(r.work))));
  // Include every observed chat bubble as well as the structured subset.
  // Pair by world first. Person and conversation IDs repeat across seeds.
  const bubbleTexts=[],lengths=[];
  let pairRepeats=0;
  for(const r of rows){
    const bubbles=r.events.filter(e=>e[1]==='turn'||e[1]==='line');
    bubbleTexts.push(...bubbles.map(e=>e[6]));
    for(const es of Object.values(Object.groupBy(bubbles,e=>e[4])))lengths.push(es.length);
    for(const es of Object.values(Object.groupBy(bubbles,e=>e[2]+'/'+e[3])))
      pairRepeats+=es.length-new Set(es.map(e=>e[6])).size;
  }
  const metrics={
    'All spoken chats with a bubble':lengths.length,
    'All chat bubbles':bubbleTexts.length,
    'Mean bubbles per spoken chat':bubbleTexts.length/lengths.length,
    'All spoken chats with 4+ bubbles %':percent(count(lengths,x=>x>=4),lengths.length),
    'All bubbles top ten %':share(bubbleTexts),
    'All bubbles verbatim repeats per 100 in directed pair':percent(pairRepeats,bubbleTexts.length),
    'All bubbles most frequent line count':common(bubbleTexts,1)[0]?.[1]??0,
    'Accepted chats':count(events,e=>e[1]==='accepted'),'Interrupted chats':count(events,e=>e[1]==='interrupted'),
    'Threads':threads.length,'Lines per thread':all.length/threads.length,'Non-closing lines per thread':body.length/threads.length,
    'Threads with 4+ lines %':percent(count(threads,t=>t.length>=4),threads.length),
    'Threads with 4+ non-closing lines on one key %':percent(count(threads,t=>Object.values(Object.groupBy(t.filter(e=>e[7].act!=='close'),e=>e[7].subject.key)).some(g=>g.length>=4)),threads.length),
    'One-line threads %':percent(count(threads,t=>t.length===1),threads.length),
    'Question and answer pairs':moves.length,'Questions answered per 100 threads':percent(moves.length,threads.length),
    'Ten most common exchange act sequences %':share(shapes),
    'Non-closing replies':responses.length,'Top ten replies %':share(replies),'Top ten replies with work terms masked %':share(patterns),
    'Named source replies':sources.length,'Returns':returns.length,'Returns answered':answered.length,'Returns raised by second speaker':independent,
    'Work returns answered':count(answered,e=>e[7].subject.topic==='work'),
    'Personal hopes checked and answered':count(answered,e=>e[7].subject.topic==='ambition'),
    'Updates with a later personal appraisal':count(updates,e=>e[7].subject.experienceAt>e[7].subject.updateOf),
    'Volunteered updates':updates.length,'Verified earlier exchanges':reminders,'Missing references':missing.length,'At least one day later':delayed,
    'Threads with at least one return or update':count(threads,t=>t.some(e=>e[7].act==='return'||e[7].subject.updateOf!==undefined)),
    'Answers to requests for examples':count(body,e=>e[7].act==='answer'&&e[7].response==='example'),
    'Of those, I’d happily do more of it.':count(body,e=>e[7].act==='answer'&&e[7].response==='example'&&e[6]==='I’d happily do more of it.'),
    'Distinct exact wordings':new Set(lines).size,'Spoken lines':all.length,'Top ten share %':percent(sum(top.map(x=>x[1])),all.length),
    'Top ten non-closing share %':percent(sum(common(body.map(e=>e[6]),10).map(x=>x[1])),body.length),
    'Repeated verbatim in same direction':repeated,'Same directed pair repeats per 100 lines':percent(repeated,all.length),'Consecutive subject keys in directed pair':same,
    'Contact and provenance alerts':sum(rows.map(r=>r.concerns.length)),
    'Living at end':sum(rows.map(r=>r.days.at(-1)[0])),'Deaths':sum(rows.map(r=>r.deaths.length)),
    'Hunger reserve':sum(days.map(d=>d[1]))/life,'Thirst reserve':sum(days.map(d=>d[2]))/life,'Energy':sum(days.map(d=>d[3]))/life,
    'Converse %':work(['converse']),'Sleep %':work(['sleep']),
    'Work sample %':work(['gather','build','craft','haul','till','plant','harvest','tree_work','fetch_water','operate','repair','animal_work']),
    'Ticks per worker second under concurrent load':1000*sum(rows.map(r=>r.ticks))/sum(rows.map(r=>r.ms)),
    'Topic processing ms total':sum(rows.map(r=>r.cost.topics)),
    'Memory processing ms total':sum(rows.map(r=>r.cost.memory)),
    'Mean final worker heap MiB':sum(rows.map(r=>r.heap))/rows.length/1048576,
    'Save MiB':sum(rows.map(r=>r.bytes))/rows.length/1048576,'Conservation and load checks passed':count(rows,r=>r.ok&&r.roundtrip)
  };
  return {metrics,top,bubbles:common(bubbleTexts,10),missing};
}
function compare(indices){
  const arms=[[control,0],[nudge,1],[enabled,0]].map(([arm,n])=>indices.map(i=>load(arm,n,i)));
  for(const rows of arms)for(const [j,r] of rows.entries()){
    if(r.i!==indices[j]||r.ticks!==arms[0][j].ticks||JSON.stringify(r.initial)!==JSON.stringify(arms[0][j].initial))throw Error('unmatched seed '+r.i);
  }
  const [a,b,c]=arms.map(study);
  print('|Measure|382|382 nudge|Mean baseline|383|\n|---|---:|---:|---:|---:|');
  for(const [k,x] of Object.entries(a.metrics)){
    const y=b.metrics[k];
    print('|'+k+'|'+[x,y,(x+y)/2,c.metrics[k]].map(fmt).join('|')+'|');
  }
  if(c.missing.length)print(JSON.stringify(c.missing));
  if(indices.length===1)return;
  print('\n## By seed\n\nValues show 382, nudge and 383 in that order.\n');
  print('|Seed|Mean lines|Non-closing lines per thread|Top ten share %|Returns answered|Updates|\n|---|---|---|---|---|---|');
  for(const [j,i] of indices.entries()){
    const data=arms.map(rs=>study([rs[j]]).metrics);
    print('|'+i+'|'+['Lines per thread','Non-closing lines per thread','Top ten share %','Returns answered','Volunteered updates'].map(k=>data.map(r=>fmt(r[k])).join(' / ')).join('|')+'|');
  }
  print('\n## All chat bubbles by seed\n');
  print('|Seed|Top ten share %|Verbatim repeats per 100 between the same speaker and listener|Mean bubbles|\n|---|---|---|---|');
  for(const [j,i] of indices.entries()){
    const data=arms.map(rs=>study([rs[j]]).metrics);
    print('|'+i+'|'+['All bubbles top ten %','All bubbles verbatim repeats per 100 in directed pair','Mean bubbles per spoken chat'].map(k=>data.map(r=>fmt(r[k])).join(' / ')).join('|')+'|');
  }
  print('\n## Frequent wording across all chat bubbles\n');
  for(const [label,s] of [['382',a],['383',c]])print(label+' — '+s.bubbles.map(([line,n])=>'“'+line+'” × '+n).join(', ')+'\n');
  print('\n## Frequent wording in semantic threads\n');
  for(const [label,s] of [['382',a],['383',c]])print(label+' — '+s.top.map(([line,n])=>'“'+line+'” × '+n).join(', ')+'\n');
}
print('# Conversation depth measurements\n\n## Normal worlds\n');
compare(Array.from({length:10},(_,i)=>i+1));
print('\n## Large, two days\n');
compare([11]);
