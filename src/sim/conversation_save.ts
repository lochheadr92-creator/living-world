import type {World} from './types';
import {runsRulesVersion,RULES_382_FROM,RULES_383_FROM} from './rulesversion';
import type {Tale} from './oral_history';
import type {Subject} from './conversation_memory';
import {AREAS} from './rules_327';

const topics=new Set('weather winter hungry cold tired alone hurt ill loss parent moved kindness friend friction company wonder play work ambition news story priority attempt curious concern craft'.split(' '));
const acts=new Set('raise return ask answer agree challenge comfort decline uncertain tease joke correct confirm change close reflect encourage acknowledge'.split(' '));
export function validateConversations(w:World) {
  const supported=w.settings.dynamics==='rich' && runsRulesVersion(w,RULES_382_FROM);
  const id=(i:number)=>Number.isSafeInteger(i)&&i>0&&i<w.nextId;
  const time=(t:number)=>Number.isSafeInteger(t)&&t>=0&&t<=w.tick;
  const text=(s:string)=>typeof s==='string'&&s.length>0&&s.length<=1024;
  const tale=(t:Tale)=>t&&text(t.subject)&&text(t.root)&&time(t.kept)&&time(t.at)&&t.kept>=t.at&&
    id(t.origin)&&Number.isInteger(t.depth)&&t.depth>=0&&t.depth<16&&(t.depth?id(t.via):t.via===0)&&
    Number.isFinite(t.confidence)&&t.confidence>=0&&t.confidence<=1&&
    ['account','saying','fancy','name'].includes(t.form)&&[0,1,2,3].includes(t.version)&&
    (t.teller===undefined||runsRulesVersion(w,RULES_383_FROM)&&t.depth>0&&text(t.teller))&&(t.form!=='name'||text(t.name!))&&(t.detail===undefined||text(t.detail))&&(t.last===undefined||time(t.last))&&Number.isSafeInteger(t.uses)&&t.uses>=0;
  const subject=(s:Subject)=>s&&topics.has(s.topic)&&id(s.owner)&&text(s.key)&&text(s.why)&&
    (s.updateOf===undefined||runsRulesVersion(w,RULES_383_FROM)&&time(s.updateOf)&&['work','ambition','cold','hungry','tired','alone','ill','hurt'].includes(s.topic))&&
    (s.experienceAt===undefined||s.topic==='work'&&time(s.experienceAt)&&s.updateOf!==undefined&&s.experienceAt>s.updateOf)&&
    (s.area===undefined||AREAS.includes(s.area))&&(s.description===undefined||text(s.description))&&
    (s.goal===undefined||['family','home','trade','stocked','respected'].includes(s.goal))&&
    (s.stance===undefined||['keen','weary','dislike','neutral'].includes(s.stance))&&
    (s.topic==='story'||s.tale===undefined)&&(s.topic!=='story'||tale(s.tale!))&&
    (s.topic!=='play'||['0','1','2','3'].includes(s.description!))&&
    (s.topic!=='news'||Number.isSafeInteger(s.seen)&&s.seen!<=w.tick&&id(s.origin!)&&Number.isSafeInteger(s.place));
  for(const p of w.persons){
    if(p.tales!==undefined && (!supported||!Array.isArray(p.tales)||p.tales.length>8||!p.tales.every(tale)))throw Error('Invalid oral history');
    if(p.exchanges!==undefined && (!supported||!Array.isArray(p.exchanges)||p.exchanges.length>10||
      !p.exchanges.every(e=>e&&id(e.partner)&&id(e.id)&&[e.partner,p.id].includes(e.speaker)&&time(e.at)&&text(e.text)&&text(e.key)&&text(e.why)&&typeof e.effect==='string'&&e.effect.length<128&&acts.has(e.act))))throw Error('Invalid exchanges');
    if(p.discussions!==undefined && (!supported||!Array.isArray(p.discussions)||p.discussions.length>12||
      !p.discussions.every(d=>d&&id(d.partner)&&time(d.at)&&subject(d.subject)&&[p.id,d.partner].includes(d.subject.owner)&&
        (d.prior===undefined||time(d.prior)&&d.prior<=d.at)&&(d.outcome===undefined||text(d.outcome))&&
        (d.phrasing===undefined||runsRulesVersion(w,RULES_383_FROM)&&Array.isArray(d.phrasing)&&d.phrasing.length<=4&&
          d.phrasing.every(h=>Number.isInteger(h)&&h>=0&&h<=0xffffffff))&&
        acts.has(d.act)&&typeof d.open==='boolean'&&Number.isInteger(d.importance)&&d.importance>=0&&d.importance<=4)))throw Error('Invalid discussions');
  }
  for(const c of w.conversations){
    const t=c.thread;
    if(t!==undefined && (!supported||!t||c.purpose!=='chat'||!time(t.start)||t.start<c.start||!Number.isInteger(t.turn)||
      (t.prior!==undefined&&(!time(t.prior)||t.prior>t.start))||(t.response!==undefined&&!text(t.response))||
      (t.heard!==undefined&&!text(t.heard))||t.turn<1||t.turn>6||![c.a,c.b].includes(t.speaker)||!subject(t.subject)||![c.a,c.b].includes(t.subject.owner)||!acts.has(t.act)))throw Error('Invalid conversation turn');
  }
}
