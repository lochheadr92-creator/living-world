import type {World,Person,GoalKind,Conversation} from './types';
import type {Area} from './rules_327';
import {livingTales,type Tale} from './oral_history';
import {hashString} from './rng';
import {DAY} from './constants';
import {depthEnabled,talks} from './conversation_rules';

export type Topic='weather'|'winter'|'hungry'|'cold'|'tired'|'alone'|'hurt'|'ill'|'loss'|'parent'|'moved'|'kindness'|'friend'|'friction'|'company'|'wonder'|'play'|'work'|'ambition'|'news'|'story'|'priority'|'attempt'|'curious'|'concern'|'craft';
export type Act='raise'|'return'|'ask'|'answer'|'agree'|'challenge'|'comfort'|'decline'|'uncertain'|'tease'|'joke'|'correct'|'confirm'|'change'|'close'|'reflect'|'encourage'|'acknowledge';
export interface Subject {
  topic:Topic; key:string; owner:number; why:string;
  updateOf?:number; experienceAt?:number;
  area?:Area; stance?:'keen'|'weary'|'dislike'|'neutral'; goal?:GoalKind; tale?:Tale;
  place?:number; seen?:number; origin?:number; depth?:number; description?:string;
}
export interface Thread {
  subject:Subject; act:Act; turn:number; speaker:number; start:number; prior?:number;
  heard?:string; response?:string; change?:boolean; end?:boolean;
}
export interface Discussion {
  partner:number; at:number; subject:Subject; act:Act; open:boolean; importance:number; prior?:number;
  outcome?:string; interrupted?:boolean; phrasing?:number[];
}
export interface Exchange {
  at:number; partner:number; speaker:number; text:string; key:string; act:Act; why:string; effect:string; id:number;
}
export function recallTalk(w:World,p:Person) {
  return (p.discussions??[]).filter(d=>w.tick-d.at<DAY*(2+d.importance*4));
}
export function pending(w:World,p:Person,id:number) {
  if(!talks(w,'memory') || !talks(w,'topics'))return;
  if(depthEnabled(w))return recallTalk(w,p).find(d=>d.partner===id && d.open && d.subject.owner===id &&
    (d.prior===undefined||d.interrupted) && w.tick-d.at>DAY/3 &&
    ['work','ambition','play','friction','alone','hurt','ill','loss','cold','hungry','tired'].includes(d.subject.topic));
  return recallTalk(w,p).find(d=>d.partner===id && d.open && w.tick-d.at>DAY/3 && d.subject.owner===id && (!d.prior || d.interrupted));
}
export function rememberTurn(w:World,c:Conversation,s:Person,l:Person,text:string,effect:string) {
  const t=c.thread!, sub=t.subject;
  for(const [p,q] of [[s,l],[l,s]]){
    const history=p.exchanges??=[];
    history.unshift({at:w.tick,partner:q.id,speaker:s.id,text,key:sub.key,act:t.act,why:sub.why,effect,id:c.id});
    if(history.length>10)history.length=10;
    if(!talks(w,'memory') || sub.tale || sub.topic==='news')continue;
    const records=recallTalk(w,p);
    const same=records.find(d=>d.partner===q.id&&d.subject.owner===sub.owner&&d.subject.key===sub.key);
    const concern=['ambition','loss','ill','hurt','cold','hungry','tired','friction','alone'].includes(sub.topic);
    // A stated opinion invites a later check-in. Only the listener may ask,
    // and a return closes even if a different subject follows immediately.
    const outlook=depthEnabled(w) && sub.topic==='work' && sub.stance && sub.stance!=='neutral' &&
      (sub.stance==='weary'||sub.stance==='dislike'||t.act==='challenge'||t.act==='ask'||t.act==='agree'||t.response==='example');
    const open=sub.updateOf===undefined && t.act!=='decline' && (t.act==='ask'||t.act==='return'||(t.prior===undefined &&
      (!!outlook||concern||t.act==='challenge'||t.act==='tease'||t.act==='joke'||!!same?.open&&same.at>=c.start&&t.act!=='answer')));
    const importance=Math.min(4,(concern||open||sub.topic==='kindness'?3:sub.area?2:0)+(same&&same.at<c.start?1:0));
    const entry:Discussion={partner:q.id,at:w.tick,subject:{...sub},act:t.act,open,importance,
      ...(t.prior!==undefined?{prior:t.prior}:{}),...(t.response?{outcome:t.response}:{})};
    // Only the speaker's own wording. A collision can at most suppress
    // a wording variant. No subject, outcome or belief reads these hashes.
    if(depthEnabled(w)){
      if(p===s)entry.phrasing=[hashString(text),...(same?.phrasing??[])].slice(0,4);
      else if(same?.phrasing)entry.phrasing=same.phrasing;
    }
    const rest=records.filter(d=>d!==same);
    rest.sort((a,b)=>b.importance-a.importance+(b.at-a.at)/(2*DAY));
    p.discussions=[entry,...rest.slice(0,11)];
  }
}
export function interruptTalk(c:Conversation,p:Person|null) {
  const d=p?.discussions?.[0];
  if(d && d.at>=c.start && d.subject.key===c.thread?.subject.key){
    d.interrupted=true;
    if(['raise','ask','return','change'].includes(d.act))d.open=true;
  }
}
export function describeTalk(w:World,p:Person) {
  const name=(id:number)=>{const person=w.byId.get(id);return person?.ent==='person'?person.name:'person #'+id;};
  // Newest encounter first, oldest line first within it. Show the evidence once per subject.
  const lines:string[]=[];
  const groups=new Map<number,Exchange[]>();
  for(const e of p.exchanges??[]){
    if(!groups.has(e.id))groups.set(e.id,[]);
    groups.get(e.id)!.unshift(e);
  }
  for(const group of groups.values()){
    let key='';
    for(const e of group){
      if(key!==e.key){
        const reason=e.why.replace(/at tick -(\d+)/,'$1 ticks before world start');
        lines.push('Day '+(1+Math.floor(e.at/DAY))+' · '+name(e.partner)+' · '+reason);
        key=e.key;
      }
      lines.push(name(e.speaker)+' “'+e.text+'”'+(e.effect?' · '+e.effect:''));
    }
  }
  for(const d of recallTalk(w,p))if(d.open)lines.push('Unfinished with '+name(d.partner)+' · '+d.subject.key+(d.interrupted?' (interrupted)':''));
  for(const t of livingTales(w,p))lines.push(t.subject+' · '+t.form+' · '+(t.depth?'from '+name(t.via)+', began with '+name(t.origin)+' · '+t.depth+' tellings':'own account')+' · version '+t.version+' · repeated '+t.uses);
  return lines;
}
