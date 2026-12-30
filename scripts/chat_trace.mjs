// One resident's observed social contacts. Pass lab directory, arm, seed and optional person IDs.
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
const [dir,arm,seed,...ids]=process.argv.slice(2);
const r=JSON.parse(readFileSync(join(dir,arm+'-'+seed+'-0.json'),'utf8'));
const name=id=>r.people.find(p=>p[0]===id)?.[1]??r.deaths.find(p=>p[0]===id)?.[1]??'#'+id;
const day=t=>1+Math.floor(t/2400);
const frequency=xs=>Object.entries(Object.groupBy(xs,x=>x)).map(([k,v])=>[k,v.length]).sort((a,b)=>b[1]-a[1]).map(([k,n])=>k+'×'+n).join(' ');
for(const [id,n,stage,traits] of r.initial){
  if(ids.length&&!ids.includes(String(id)))continue;
  const contact=r.events.filter(e=>e[2]===id||e[3]===id);
  const turns=contact.filter(e=>e[1]==='turn'),own=turns.filter(e=>e[2]===id);
  const partner=e=>e[2]===id?e[3]:e[2];
  const accepted=contact.filter(e=>e[1]==='accepted');
  const raised=own.filter(e=>['raise','change','return'].includes(e[7].act));
  const person=r.people.find(p=>p[0]===id);
  console.log(id,n,stage,'social',traits.sociability.toFixed(2),'curious',traits.curiosity.toFixed(2),
    'attempts',contact.filter(e=>['accepted','declined'].includes(e[1])&&e[2]===id).length,
    'accepted either way',accepted.length,'spoken',own.length,'returns either way',turns.filter(e=>e[7].act==='return').length,
    'subjects',frequency(raised.map(e=>e[7].subject.topic)));
  if(!ids.length)continue;
  console.log('partners',frequency(accepted.map(e=>name(partner(e)))));
  console.log('retained discussions',person?.[6]?.filter(d=>r.ticks-d.at<(2+d.importance*4)*2400).map(d=>[name(d.partner),d.subject.key,d.open,day(d.at)]));
  console.log('living tales',person?.[7]?.filter(t=>r.ticks-t.kept<(t.form==='account'?60:24)*2400).map(t=>[t.subject,name(t.origin),t.depth,t.uses]));
  for(const [tick,event,s,l,c,,line,t,aff] of contact){
    if(!['turn','interrupted'].includes(event)&&!event.startsWith('fire'))continue;
    console.log('D'+day(tick),tick,c,name(s)+' → '+name(l),Math.round(aff),line??event,t?.act??event,t?.subject.why??'',t?.heard??'');
  }
  console.log('activities using a told target',r.actions.filter(a=>a[1]===id));
}
