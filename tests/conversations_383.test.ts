import {describe,it,expect} from 'vitest';
import {addPerson,done,pin,stage} from './helpers/kit';
import {childLine,kidAsk,kidReply} from '../src/sim/child_talk_316';
import {DAY} from '../src/sim/constants';
import {relOf} from '../src/sim/relations';
import {chooseSubject} from '../src/sim/conversation_topics';
import {words} from '../src/sim/conversation_lines';
import {speakTurn} from '../src/sim/conversation_turns';
import {pending,rememberTurn,type Subject,type Thread} from '../src/sim/conversation_memory';
import {passTale,type Tale} from '../src/sim/oral_history';
import {validateConversations} from '../src/sim/conversation_save';
import {parseIntervention} from '../scripts/lab/lab';
import {createWorld} from '../src/sim/factory';
import {currentWorldSettings} from '../src/sim/profiles';
import {stepWorld} from '../src/sim/world';
import {serializeWorld,deserializeWorld} from '../src/app/save';
import type {Conversation,Person} from '../src/sim/types';

function pair(){
  const s=stage('ordinary-dialogue'),w=s.w;
  w.settings={...w.settings,dynamics:'rich',rulesVersion:383};
  w.tick=DAY;
  const a=addPerson(s,'Mira',40,40,{age:24}),b=addPerson(s,'Teo',41,40,{age:23});
  done(s);
  for(const p of [a,b]){
    pin(p);
    p.traits.curiosity=1;p.traits.sociability=1;
    Object.assign(relOf(p,p===a?b.id:a.id),{affinity:70,trust:65,familiarity:9});
  }
  const talk=(subject:Subject):Conversation=>({id:w.nextId++,a:a.id,b:b.id,purpose:'chat',phase:2,start:w.tick,
    nextAt:w.tick,end:0,requestId:0,data:{},thread:{subject,act:'raise',speaker:a.id,turn:1,start:w.tick}});
  const work:Subject={owner:a.id,topic:'work',area:'farm',key:'work/farm',why:'own taste',stance:'keen'};
  const next=(c:Conversation,p:Person)=>{w.tick+=32;return speakTurn(w,c,p,p===a?b:a);};
  return {w,a,b,talk,work,next};
}

describe('383 conversation continuity',()=>{
  it('answers an experience question from the respondent alone, respecting the source',()=>{
    const {w,a,b,talk,work,next}=pair();
    const c=talk(work);
    b.taste={areas:{farm:{v:-35,n:5,at:w.tick,e:0,et:w.tick,fails:[],causes:[]}},
      credited:{pref:[]},done:[],seq:1,apps:[{id:1,area:'farm',src:'did',cause:'failed:plant',kind:'plant',cat:'frustration',tick:w.tick-5,w:-3}]};
    next(c,b);
    expect(c.thread?.act).toBe('challenge');
    next(c,a);
    expect(c.thread).toMatchObject({act:'ask',response:'example'});
    const question={...c.thread!};
    expect(next(c,b)).toContain('went wrong');
    b.taste.apps[0].src='told';
    c.thread=question;
    expect(next(c,b)).not.toContain('went wrong');
    expect(a.taste?.apps??[]).toHaveLength(0);
  });
  it('resumes a work opinion, notices a change and retires the question',()=>{
    const {w,a,b,talk,work,next}=pair(),c=talk(work);
    c.thread={...c.thread!,speaker:b.id,act:'agree',turn:2};
    rememberTurn(w,c,b,a,'I feel the same.','');
    w.tick+=DAY;
    const d=pending(w,b,a.id)!;
    expect(d.subject.area).toBe('farm');
    expect(pending(w,a,b.id)).toBeUndefined();
    a.taste={areas:{farm:{v:-30,n:5,at:w.tick,e:0,et:w.tick,fails:[],causes:[]}},
      credited:{pref:[]},done:[],seq:0,apps:[]};
    const later=talk(d.subject);
    later.thread={...later.thread!,speaker:b.id,act:'return',prior:d.at};
    expect(next(later,a)).toContain('different now');
    w.tick+=DAY;
    expect(pending(w,b,a.id)).toBeUndefined();
  });
  it('allows the listener to return to an earlier topic without breaking off an answer',()=>{
    const {w,a,b,talk,work,next}=pair();
    const prior=talk({owner:a.id,topic:'ambition',goal:'trade',key:'hope/trade',why:'own hope'});
    rememberTurn(w,prior,a,b,'I want a trade.','');
    w.tick+=DAY;
    const c=talk(work);
    c.thread={...c.thread!,act:'reflect',turn:3};
    expect(next(c,b)).toContain('trade');
    expect(c.thread).toMatchObject({act:'return',change:true,prior:prior.start});
    next(c,a);expect(c.thread?.act).toBe('answer');
  });
  it('volunteers only a witnessed change to the original partner',()=>{
    const {w,a,b,talk}=pair();
    const c=talk({owner:a.id,topic:'cold',key:'cold',why:'own cold condition'});
    a.needs.warmth=35;
    rememberTurn(w,c,a,b,'I’m cold.','');
    w.tick+=DAY;
    expect(chooseSubject(w,a,b)?.subject.updateOf).toBeUndefined();
    a.needs.warmth=91;
    const choices=Array.from({length:32},()=>{w.tick++;return chooseSubject(w,a,b)?.subject;});
    const sub=choices.find(x=>x?.updateOf===c.start)!;
    expect(sub.topic).toBe('cold');
    expect(words(w,a,b,talk(sub).thread!)).toContain('warmed up');
    rememberTurn(w,talk(sub),a,b,'I’ve warmed up.','');
    w.tick+=DAY;
    expect(pending(w,b,a.id)).toBeUndefined();
    expect(chooseSubject(w,a,b)?.subject.updateOf).toBeUndefined();
    a.discussions![0].subject.updateOf=w.tick+1;
    expect(()=>validateConversations(w)).toThrow(/discussion/);
  });
  it('cites the immediate teller without a lookup of the original witness or a live name',()=>{
    const {w,a,b,talk}=pair();
    const t:Tale={root:'deed',subject:'a kindness',origin:a.id,via:0,depth:0,at:12,kept:12,form:'account',version:0,confidence:1,uses:0};
    for(let i=0;i<30&&!b.tales?.length;i++){w.tick++;passTale(w,a,b,t);}
    const name=a.name;
    a.name='Changed';a.alive=false;
    const thread:Thread={...talk({owner:b.id,topic:'story',key:t.root,why:'heard',tale:b.tales![0]}).thread!,act:'answer',response:'source',speaker:b.id};
    expect(words(w,b,a,thread)).toContain(name);
    expect(words(w,b,a,thread)).not.toContain('Changed');
    expect(b.tales![0].uses).toBe(0);
  });
  it('bounds personal wording history and can avoid a repeat after the transcript rolls over',()=>{
    const {w,a,b,work,talk}=pair();
    const c=talk(work);
    const first=words(w,a,b,c.thread!);
    rememberTurn(w,c,a,b,first,'');
    expect(a.discussions![0].phrasing).toHaveLength(1);
    expect(b.discussions![0].phrasing).toBeUndefined();
    a.exchanges=[];
    expect(words(w,a,b,c.thread!)).not.toBe(first);
    for(let n=0;n<20;n++)rememberTurn(w,c,a,b,'A line '+n,'');
    expect(a.discussions![0].phrasing).toHaveLength(4);
    validateConversations(w);
    a.discussions![0].phrasing!.push(0);
    expect(()=>validateConversations(w)).toThrow(/discussion/);
  });
  it('suppresses the same ambition with the same listener, allowing the fulfilled outcome',()=>{
    const {w,a,b,talk}=pair();
    const sub:Subject={topic:'ambition',goal:'home',owner:a.id,key:'hope/home',why:'own hope'};
    const c=talk(sub);
    a.goal={kind:'home',since:w.tick,progress:0,done:0};
    rememberTurn(w,c,a,b,'A home.','');
    w.tick+=DAY*3;
    for(let i=0;i<24;i++){
      w.tick++;
      expect(chooseSubject(w,a,b)?.subject.key).not.toBe(sub.key);
    }
    a.goal.done=w.tick;
    const choices=Array.from({length:32},()=>{w.tick++;return chooseSubject(w,a,b)?.subject;});
    const update=choices.find(s=>s?.updateOf===c.start)!;
    expect(update.key).toBe(sub.key);
    expect(words(w,a,b,talk(update).thread!)).toContain('It happened');
  });
  it('an updated work story needs a later personal experience or a real change of stance',()=>{
    const {w,a,b,work,talk}=pair();
    const c=talk(work);
    rememberTurn(w,c,a,b,'I enjoy it.','');
    w.tick+=DAY*3;
    a.taste={areas:{farm:{v:25,n:5,at:w.tick,e:0,et:w.tick,fails:[],causes:[]}},
      credited:{pref:[]},done:[],seq:1,apps:[{id:1,area:'farm',src:'saw',cause:'lift:pride:harvest',kind:'harvest',cat:'success',tick:w.tick-5,w:4}]};
    for(let i=0;i<20;i++){w.tick++;expect(chooseSubject(w,a,b)?.subject.updateOf).toBeUndefined();}
    a.taste.apps[0].src='did';
    const choices=Array.from({length:32},()=>{w.tick++;return chooseSubject(w,a,b)?.subject;});
    const update=choices.find(s=>s?.updateOf===c.start)!;
    expect(update.experienceAt).toBe(a.taste.apps[0].tick);
    expect(words(w,a,b,talk(update).thread!)).toContain('harvest');
  });
  it('answers the age of a report using its observation time',()=>{
    const {w,a,b,talk,next}=pair();
    const c=talk({owner:a.id,topic:'news',key:'news/555',why:'sighting',seen:12,depth:1,place:555,description:'a tree'});
    c.thread={...c.thread!,turn:4,act:'ask',response:'when',speaker:b.id};
    expect(next(c,a)).toContain('at least a day old');
    expect(b.beliefs[555]).toBeUndefined();
  });
  it('uses the same child question after load and keeps remembered practice personal',()=>{
    const {w,a,b}=pair();
    const ask=(i:number)=>childLine(w,a,b.id,'howto','berries',i,w.tick,false);
    const reply=(i:number)=>childLine(w,b,a.id,'howto','berries',i,w.tick,true);
    const ids=Array.from({length:80},(_,j)=>j+1);
    const initial=ids.map(ask),answers=ids.map(reply);
    expect(initial.join(' ')).not.toMatch(/together|we did/);
    relOf(a,b.id).childhood=[{kind:'learn_foraging',times:1,last:w.tick-20}];
    expect(ids.map(ask).join(' ')).toContain('We practised together.');
    expect(ids.map(reply)).toEqual(answers);
    const back=deserializeWorld(serializeWorld(w));
    const child=back.persons.find(p=>p.id===a.id)!;
    for(const id of ids){
      expect(childLine(back,child,b.id,'howto','berries',id,w.tick,false)).toBe(ask(id));
      if(ask(id).includes('way'))expect(reply(id)).toMatch(/tree|landmark|look back/);
      const report=childLine(w,a,b.id,'report','berries',id,w.tick,false);
      expect(report).toContain('berries');
      expect(report).not.toMatch(/spotted|I saw|I found/);
    }
    w.settings.rulesVersion=382;
    expect(ask(1)).toBe(kidAsk('howto','berries'));
    expect(reply(1)).toBe(kidReply('howto',a.name));
  });
  it('removing depth restores 382 exactly with all six earlier components enabled',()=>{
    const settings=currentWorldSettings('normal','gen-7',{immigration:true});
    const old=createWorld({...settings,rulesVersion:382}),now=createWorld(settings);
    const undo=['rich-no-build-promises','rich-no-chat-depth'].map(arm=>parseIntervention(arm).install!());
    try{for(let i=0;i<2400;i++){stepWorld(old);stepWorld(now);}}finally{for(const restore of undo.reverse())restore();}
    expect(now.persons.some(p=>p.exchanges?.length)).toBe(true);
    now.settings.rulesVersion=382;
    expect(serializeWorld(now)===serializeWorld(old)).toBe(true);
    expect(serializeWorld(deserializeWorld(serializeWorld(now)))===serializeWorld(old)).toBe(true);
  },120000);
});
