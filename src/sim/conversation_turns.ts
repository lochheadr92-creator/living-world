import type {World,Person,Conversation} from './types';
import {hashUnit} from './rng';
import {isThreat} from './wildlife';
import {depthEnabled,talks} from './conversation_rules';
import {chooseSubject,condition,placeReport,stance} from './conversation_topics';
import {words} from './conversation_lines';
import {pending,rememberTurn,type Thread,type Act} from './conversation_memory';
import {livingTales,passTale} from './oral_history';
import {tellBelief} from './news';
import {observeOffer} from './transmission';
import {completionContact} from './promise_knowledge';

export function available(w:World,p:Person) {
  const n=p.needs;
  return p.alive && p.pose!=='sleep' && Math.min(n.hunger,n.thirst,n.warmth,n.safety)>20 &&
    n.energy>15 && !p.seen.some(x=>isThreat(w,x)&&Math.hypot(x.x-p.x,x.y-p.y)<6);
}
export function inContact(w:World,a:Person,b:Person){
  return a.activity?.kind==='converse' && b.activity?.kind==='converse' &&
    available(w,a)&&available(w,b)&&completionContact(w,a,b);
}

function response(w:World,p:Person,q:Person,t:Thread):Act {
  const u=t.subject,k=u.topic, rel=p.relations[q.id], voice=talks(w,'voice');
  const roll=hashUnit(w.tick,p.id,t.turn);
  const wary=(rel?.trust??10)<0;
  const curious=voice && p.traits.curiosity>roll;
  if(t.act==='return'||t.act==='ask')return wary?'decline':'answer';
  if(t.act==='challenge')return k==='news'?'answer':'reflect';
  if(t.act==='tease')return wary||condition(w,p,'loss')?'decline':'joke';
  if(t.act==='correct'||t.act==='confirm')return 'acknowledge';
  if(t.act==='answer')return k==='news'&&wary?'uncertain':'close';
  if(!['raise','change'].includes(t.act))return 'close';
  if(k==='news'){
    if(t.heard==='contradiction')return 'correct';
    if(t.heard==='independent sight')return 'confirm';
    if(wary || voice && p.traits.caution>roll)return 'challenge';
    return curious?'ask':u.depth?'uncertain':'acknowledge';
  }
  if(wary)return 'decline';
  if(k==='story'){
    const other=t.heard==='recognised'?livingTales(w,p).find(b=>b.root===u.tale?.root):undefined;
    if(t.heard==='recognised' && other?.form==='account' && other.depth && other.version!==u.tale?.version)return 'challenge';
    if(t.heard==='recognised'&&u.tale?.form==='saying')return 'acknowledge';
    if(t.heard==='let go')return roll<0.5?'decline':'uncertain';
    if(u.tale?.subject.startsWith('the death'))return 'acknowledge';
    return curious?'ask':u.tale?.version?'reflect':'acknowledge';
  }
  if(k==='work'&&u.area){
    const own=stance(w,p,u.area);
    if(own!=='neutral'&&u.stance!=='neutral')return own===u.stance?'agree':'challenge';
    return curious?'ask':'acknowledge';
  }
  if(k==='priority'){
    const priority=p.needs.hunger<55?'food':p.needs.warmth<55?'shelter':'water';
    if(priority!==u.description){t.response=priority;return 'challenge';}
    return 'agree';
  }
  if(k==='loss'||k==='ill'||k==='hurt'||k==='tired'||k==='cold')return 'comfort';
  if(k==='play'){
    if(condition(w,p,'loss')||(p.mood?.level??0)<-25)return 'decline';
    return (rel?.affinity??0)>18 && roll<0.6?'tease':'joke';
  }
  if(k==='ambition')return curious?'ask':'encourage';
  if(k==='attempt')return 'encourage';
  if(['weather','wonder','craft','curious'].includes(k))return 'uncertain';
  return 'acknowledge';
}
function deliver(w:World,p:Person,q:Person,t:Thread) {
  const u=t.subject;
  if(t.act==='correct'&&u.place){
    const b=p.beliefs[u.place];
    if(b && b.src==='seen' && b.seen>u.seen!)return tellBelief(w,p,q,b)?'corrected':'correction heard';
  }
  if(t.act==='acknowledge' && t.heard==='recognised' && u.tale?.form==='saying'){
    const own=p.tales?.find(x=>x.root===u.tale?.root);
    if(own){own.uses++;own.kept=own.last=w.tick;return 'echoed';}
  }
  if(t.act!=='raise'&&t.act!=='change')return '';
  if(u.tale)return passTale(w,p,q,u.tale);
  if(u.place){
    const b=p.beliefs[u.place], old=q.beliefs[u.place];
    if(!b||b.seen!==u.seen)return 'outdated';
    if(old?.src==='seen' && old.kind===b.kind){
      if(old.seen>b.seen && ((old.amount>0)!==(b.amount>0)||old.waterSupply!==b.waterSupply))return 'contradiction';
      if(old.seen>=b.seen)return 'independent sight';
    }
    if((q.relations[p.id]?.trust??10)<0 || (b.hops??0)>=3 || b.origin===q.id)return 'discounted';
    return observeOffer(w,'news',p,q,b,()=>tellBelief(w,p,q,b))?'learned':'already held';
  }
  return '';
}
// Choose the next move from the words' semantic record. Only the speaker
// can consult their own appraisals or raise a remembered concern.
function continueSubject(w:World,p:Person,q:Person,t:Thread,interest:number,roll:number):Thread|undefined {
  const u=t.subject, k=u.topic, affinity=p.relations[q.id]?.affinity??0;
  if((p.relations[q.id]?.trust??10)<0 || t.act==='decline')return;
  const move=(act:Act,response:string):Thread=>({...t,act,response});
  const wants=roll<interest+(affinity>18?0.12:0);
  if(t.act==='ask'||t.act==='return'||t.act==='tease'||t.act==='challenge'&&k==='news')return;
  if(t.act==='answer'&&t.response==='when'&&wants)return move('reflect','age');
  if(t.act==='answer' && t.response!=='when' && t.turn<=5 && wants && !t.change && t.prior===undefined &&
    (k==='news'||k==='story' && u.tale?.form==='account' && !u.tale.depth))
    return move('ask','when');
  if(t.act==='answer'&&t.response==='example'&&wants && u.owner===p.id && u.area &&
    p.taste?.apps.some(a=>a.src==='did'&&a.area===u.area))return move('reflect','recall');
  if(t.act==='answer'&&t.response==='priority' && wants)return move('reflect','priority');
  if(t.act==='answer'&&t.response==='source' && wants && u.tale?.form==='account')return move('reflect','source');
  if(t.act==='answer'&&t.response==='hope' && wants)return move('encourage','hope');
  if(t.act==='answer'&&t.response==='craft' && wants)return move('reflect','craft');
  if(t.act==='reflect'&&t.response==='craft'&&k==='craft'&&wants&&t.turn<=5)
    return move('ask','try');
  if(t.act==='answer'&&t.response==='answered' && wants && k==='work' && u.area && stance(w,p,u.area)!=='neutral')return move('reflect','parallel');
  if(t.turn>=6 && t.act!=='raise' && t.act!=='change')return;
  if(t.act==='raise'||t.act==='change'){
    if(u.updateOf!==undefined && k!=='work')return move('acknowledge','update');
    if(k==='craft'||k==='curious')return move('answer','craft');
    if(t.turn>=6)return;
    if(k==='story'&&u.tale?.depth&&t.heard==='remembered'&&wants)return move('ask','source');
    if(k==='work' && u.area && u.experienceAt!==undefined)return move('reflect','craft');
    if(k==='work' && u.area && stance(w,p,u.area)==='neutral' && wants)return move('ask','example');
    if(k==='ambition'&&wants)return move('ask','hope');
    return;
  }
  if(t.act==='comfort'&&wants&&['cold','tired','ill','hurt'].includes(k))return move('answer','comfort');
  if(t.act==='challenge'&&k==='priority')return move('ask','priority');
  if(t.turn<=4 && wants && k==='work' && u.area && ['challenge','agree','acknowledge'].includes(t.act))
    return move('ask','example');

  // The listener may have a question for the initiator even when the
  // initiator did not start with that topic. Do not displace an owed reply.
  if(!t.change && t.turn>=3 && t.turn<=5 && t.prior===undefined && k!=='loss' && t.act!=='challenge'){
    const d=pending(w,p,q.id);
    if(d && d.subject.topic!==k && (!d.subject.area||talks(w,'voice')) && roll<interest+0.25)
      return {subject:{...d.subject,why:'return to tick '+d.at},speaker:p.id,turn:t.turn,act:'return',change:true,start:w.tick,prior:d.at};
  }
  return;
}
export function speakTurn(w:World,c:Conversation,p:Person,q:Person) {
  const prev=c.thread;
  const cost=w.hooks?.onChatCost;
  const now=cost?.('topics');
  let t:Thread;
  const voice=talks(w,'voice');
  const roll=hashUnit(c.id,w.tick,p.id);
  if(!prev){
    const chosen=chooseSubject(w,p,q,'',c.data.kidTopic==='story');
    if(!chosen){cost?.('topics',now);return;}
    t={...chosen,act:chosen.prior!==undefined?'return':'raise',turn:1,speaker:p.id,start:w.tick};
  }else{
    if(prev.end || prev.turn>=6 || !talks(w,'turns')){cost?.('topics',now);return;}
    t={...prev,turn:prev.turn+1,speaker:p.id};
    const interest=voice?0.24+p.traits.sociability*0.4+p.traits.curiosity*0.23+(p.mood?.level??0)/400:0.55;
    const extended=depthEnabled(w);
    const nextMove=extended?continueSubject(w,p,q,t,interest,roll):undefined;
    if(nextMove)t=nextMove;
    else if(prev.turn>=2 && !['return','ask','challenge','tease'].includes(prev.act) && roll>interest){
      if(roll>interest+0.18){cost?.('topics',now);return;}
      t.act='close';
    }else if(prev.turn>=2 && !prev.change && !['ask','return','challenge','tease'].includes(prev.act)
      && prev.subject.topic!=='loss' && roll<interest/2){
      const next=chooseSubject(w,p,q,prev.subject.topic);
      if(next)t={...next,act:next.prior!==undefined?'return':'change',turn:t.turn,speaker:p.id,start:w.tick,change:true};
      else t.act='close';
    }else t.act=response(w,p,q,t);
    if(extended && t.act==='close' && t.turn>=3 && (roll<0.26 || talks(w,'memory') && p.exchanges?.some(e=>e.act==='close'&&e.speaker===p.id&&e.partner===q.id))){
      cost?.('topics',now);return;
    }
    if(t.act==='correct'){
      const own=p.beliefs[t.subject.place!];
      if(own?.src==='seen' && own.seen>t.subject.seen!)t.response=placeReport(p,own)?.description;
      if(!t.response)t.act='uncertain';
    }
    if(extended && t.act==='ask' && t.turn===6){cost?.('topics',now);return;}
    if(t.act==='answer'&&t.prior!==undefined)t.response='answered';
    if(t.act==='decline')c.data.sour=true;
    if(t.act==='answer'&&t.prior!==undefined && t.subject.topic==='play')t.act='joke';
  }
  cost?.('topics',now);
  const start=cost?.('memory');
  c.thread=t;
  const line=words(w,p,q,t);
  const effect=deliver(w,p,q,t);
  if(effect)t.heard=effect;
  if(c.data.kidTopic==='story'||t.act==='close'||t.act==='decline'||t.turn===6||!talks(w,'turns')||
    (t.turn===1 && t.act!=='return' && roll<(voice?0.15*(1-p.traits.sociability):0.07)))t.end=true;
  rememberTurn(w,c,p,q,line,effect);
  cost?.('memory',start);
  return line;
}
