import {DAY} from './constants';
import {hashUnit} from './rng';
import type {Person,World} from './types';
import {depthEnabled,talks} from './conversation_rules';

// A motif is an interpretation, never a fact or a reputation entry.
export interface Tale {
  root:string; origin:number; via:number; depth:number; at:number; kept:number;
  subject:string; form:'account'|'fancy'|'saying'|'name'; version:number;
  confidence:number; uses:number; last?:number; about?:number; name?:string; teller?:string; detail?:string;
}
export function livingTales(w:World,p:Person) {
  return (p.tales??[]).filter(t=>w.tick-t.kept<DAY*(t.form==='account'?60:24) && t.depth<16);
}
export function stories(w:World,p:Person) {
  const list=livingTales(w,p);
  const add=(subject:string,at:number,form:Tale['form'],about?:number,detail?:string)=>{
    const root=[p.id,at,subject].join('/');
    if(!list.some(t=>t.root===root)) list.push({root,origin:p.id,via:0,depth:0,at,kept:at,subject,
      form,version:0,confidence:form==='account'?1:0,uses:0,...(about?{about}:{}),...(detail?{detail}:{})});
  };
  for(const m of p.memories??[]){
    if(w.tick-m.at>24*DAY)continue;
    if(m.cause==='lift:relief:danger')add('a narrow escape',m.at,'account');
    if(m.cause==='lift:bond:wedding')add('a wedding',m.at,'account');
    if(m.cause==='rescued')add('a rescue',m.at,'account');
    if(m.area && m.w>0 && m.sig>=35)add('a good day of '+activityWords[m.area],m.at,'account');
  }
  for(const r of p.heard??[]){
    if(r.hops || w.tick-r.tick>12*DAY)continue;
    if(r.death)add('the death of '+r.death.name,r.tick,'account',r.death.id);
    else if(r.birth)add('the birth of '+r.birth.name,r.tick,'account',r.birth.id);
    else if(r.kind==='generous'||r.kind==='brave')add(r.kind==='brave'?'an act of courage':'a kindness',r.tick,'account',r.about,r.text);
  }
  return list;
}
export const activityWords = {forage:'gathering food',fish:'fishing',wood:'cutting timber',stone:'working stone',build:'building',
  farm:'tending crops',craft:'making tools',carpentry:'carpentry',kiln:'firing clay',smith:'smithing',bake:'baking',
  socialising:'company',solitude:'time alone',playing:'playing',music:'music',storytelling:'telling stories',caring:'looking after people',exploring:'exploring',hunting:'hunting'};

export function invent(w:World,p:Person,form:Tale['form'],subject:string):Tale {
  return {root:[p.id,w.tick,subject].join('/'),origin:p.id,via:0,depth:0,at:w.tick,kept:w.tick,
    form,subject,confidence:0,version:0,uses:0,...(form==='name'?{about:p.id,name:p.name}:{})};
}
function keep(w:World,p:Person,t:Tale) {
  const items=livingTales(w,p).filter(x=>x.root!==t.root);
  items.unshift(t);
  p.tales=items.slice(0,8);
}
// Hearing the same root again cannot add authority or reset its lifetime.
// Retention is a choice. Only using a story renews the teller's memory.
export function passTale(w:World,s:Person,l:Person,t:Tale) {
  const voice=talks(w,'voice'), trust=l.relations[s.id]?.trust??10;
  const interest=voice?l.traits.curiosity*0.44+l.traits.sociability*0.12:0.25;
  keep(w,s,{...t,last:w.tick,kept:w.tick,uses:t.uses+1});
  if(livingTales(w,l).some(x=>x.root===t.root))return 'recognised';
  if(t.origin===l.id)return 'let go';
  if(t.depth>=15 || trust<0 || hashUnit(l.id,s.id,w.tick)>0.33+interest+Math.min(0.15,trust/200))return 'let go';
  const depth=t.depth+1;
  // Longer chains lose detail. Each teller can supply a different explicitly imagined ending.
  const version=depth>=2 && voice && l.traits.curiosity>0.5?1+Math.floor(hashUnit(l.id,t.at,depth)*3):t.version;
  const confidence=Math.round(t.confidence*Math.min(0.88,0.55+trust/160)*100)/100;
  const copy={...t,via:s.id,depth,version,confidence,kept:w.tick,uses:0};
  if(depthEnabled(w))copy.teller=s.name;
  delete copy.last;
  if(depth>=3 && confidence<0.4)delete copy.detail;
  keep(w,l,copy);
  return 'remembered';
}
