import {it,expect,describe} from 'vitest';
import {addPerson,done,pin,stage} from './helpers/kit';
import {parseIntervention} from '../scripts/lab/lab';
import {serializeWorld,deserializeWorld} from '../src/app/save';
import {DAY} from '../src/sim/constants';
import {createWorld} from '../src/sim/factory';
import {currentWorldSettings} from '../src/sim/profiles';
import {newActivity,startActivity,stepActivity} from '../src/sim/activities';
import {relOf} from '../src/sim/relations';
import {updateConversations} from '../src/sim/social';
import {stepWorld,hashWorld} from '../src/sim/world';
import {conservationReport} from '../src/sim/economy';
import {PARTS,configureChat,talks} from '../src/sim/conversation_rules';
import {pending,recallTalk,rememberTurn,describeTalk,type Subject,type Thread} from '../src/sim/conversation_memory';
import {invent,livingTales,passTale,stories} from '../src/sim/oral_history';
import {chooseSubject,stance} from '../src/sim/conversation_topics';
import {speakTurn} from '../src/sim/conversation_turns';
import {words} from '../src/sim/conversation_lines';
import {putBelief} from '../src/sim/knowledge';
import {noteDeed,shareRumour} from '../src/sim/reputation';
import {describePerson} from '../src/sim/inspect';
import {validateConversations} from '../src/sim/conversation_save';
import type {Belief,Conversation,Person,World} from '../src/sim/types';

function fixture(){
  const s=stage('conversation-382'),w=s.w;
  w.settings={...w.settings,dynamics:'rich',rulesVersion:382};
  w.tick=DAY;w.light=1;
  const p=addPerson(s,'Mae',40,40,{age:66}),q=addPerson(s,'Rye',41.2,40,{age:26}),child=addPerson(s,'Ash',42,40,{age:7});
  done(s);
  for(const a of [p,q,child]){
    pin(a);a.needs={hunger:95,thirst:95,energy:95,warmth:95,safety:95,social:90};
    a.traits.curiosity=1;a.traits.sociability=1;
    for(const b of [p,q,child])if(a!==b)Object.assign(relOf(a,b.id),{affinity:70,trust:65,familiarity:9});
  }
  return {p,q,child,w};
}
function start(w:World,p:Person,q:Person){
  startActivity(w,p,newActivity(w,p,{kind:'socialize',label:'Chat',goal:'talk',targetId:q.id,targetType:'person',tx:q.x,ty:q.y,spotX:p.x,spotY:p.y,maxTicks:500,data:{purpose:'chat',conv:{}}}));
  for(let i=0;i<60&&!w.conversations[0]?.thread;i++){
    w.tick++;stepActivity(w,p);stepActivity(w,q);updateConversations(w);
  }
  expect(w.conversations[0]?.thread).toBeTruthy();
  return w.conversations[0];
}
const make=(w:World,p:Person,q:Person):Conversation=>({id:w.nextId++,a:p.id,b:q.id,purpose:'chat',phase:2,start:w.tick,nextAt:w.tick,end:0,requestId:0,data:{}});
const myTopic=(p:Person):Subject=>({topic:'ambition',key:'hope/home',owner:p.id,goal:'home',why:'own hope'});
const raised=(w:World,p:Person,subject:Subject):Thread=>({subject,act:'raise',speaker:p.id,turn:1,start:w.tick});

describe('ordinary conversation activity',()=>{
  it('advances on the clock, releases both, never makes a request or rewards a turn',()=>{
    const {w,p,q}=fixture(),c=start(w,p,q),old=p.relations[q.id].affinity;
    const first=c.thread!.subject.key;
    for(let i=0;i<31;i++){w.tick++;updateConversations(w);}
    expect(c.thread?.turn).toBe(1);
    expect(p.relations[q.id].affinity).toBe(old);
    for(let i=0;i<250&&w.conversations.length;i++){w.tick++;updateConversations(w);}
    expect(p.exchanges!.at(-1)?.key).toBe(first);
    expect(c.thread!.turn).toBeLessThanOrEqual(6);
    expect(p.convId+q.convId).toBe(0);
    expect(w.requests).toHaveLength(0);expect(p.commitments).toHaveLength(0);
    expect(q.commitments).toHaveLength(0);
    expect(conservationReport(w).ok).toBe(true);
  });
  it('does not open and instantly abort the same unavailable chat each tick',()=>{
    const {w,p,q}=fixture();
    q.needs.thirst=1;
    const before=q.activity;
    const events:string[]=[];
    w.hooks={onChat(event){events.push(event);}};
    startActivity(w,p,newActivity(w,p,{kind:'socialize',label:'Chat',goal:'talk',targetId:q.id,targetType:'person',
      tx:q.x,ty:q.y,spotX:p.x,spotY:p.y,maxTicks:500,data:{purpose:'chat',conv:{}}}));
    for(let i=0;i<20;i++){w.tick++;stepActivity(w,p);updateConversations(w);}
    expect(events).toEqual(['unavailable']);
    expect(q.activity).toBe(before);
    expect(w.conversations).toHaveLength(0);
    expect(p.cooldowns['talk'+q.id]).toBeGreaterThan(w.tick);
    expect(q.exchanges).toBeUndefined();
  });
  it('a passing remark consumes time without earning affinity, trust or familiarity',()=>{
    const {w,p,q}=fixture();
    const undo=configureChat(['topics','memory']);
    try{
      const c=start(w,p,q);
      const scores=()=>[p.relations[q.id],q.relations[p.id]].map(r=>[r.affinity,r.trust,r.familiarity]);
      const before=scores();
      for(let i=0;i<180&&w.conversations.length;i++){w.tick++;updateConversations(w);}
      expect(c.thread?.turn).toBe(1);
      expect(p.convId+q.convId).toBe(0);
      expect(scores()).toEqual(before);
    }finally{undo();}
  });
  it('the same aspiration is phrased for a child and a returning question addresses its owner',()=>{
    const {w,p,child}=fixture();
    const t=raised(w,child,myTopic(child));
    expect(words(w,child,p,t)).toBe('I want a place of my own.');
    expect(words(w,p,child,{...t,act:'return'})).toBe('Still hoping for a place of your own?');
    expect(words(w,p,child,raised(w,p,myTopic(p)))).toBe('Some day I’d like a place of my own.');
  });
  it.each(['hunger','thirst','energy','safety','warmth','sleep','death','work','indoor','distance','wolf'])('ends before the next line on %s',reason=>{
    const {w,p,q}=fixture(),c=start(w,p,q);
    if(reason==='sleep')q.pose='sleep';
    else if(reason==='death')q.alive=false;
    else if(reason==='indoor')q.indoors=100;
    else if(reason==='distance')q.x+=5;
    else if(reason==='work')q.activity!.kind='rest';
    else if(reason==='wolf')q.seen.push({ent:'animal',id:999999,x:q.x,y:q.y} as Person['seen'][number]);
    else q.needs[reason as keyof Person['needs']]=1;
    w.tick=c.nextAt;updateConversations(w);
    expect(w.conversations).toHaveLength(0);
    expect(p.exchanges).toHaveLength(1);
    expect(p.lastInteraction?.outcome).toBe('cut short');
    if(reason==='thirst')expect(p.cooldowns['talk'+q.id]).toBeGreaterThan(w.tick);
  });
  it('cannot use a private hope or praise to give the listener a taste',()=>{
    const {w,p,q}=fixture();
    q.goal={kind:'home',since:w.tick,done:0,progress:0};
    p.goal=undefined;
    const before=JSON.stringify(q.taste);
    for(let i=0;i<50;i++){w.tick++;expect(chooseSubject(w,p,q)?.subject.topic).not.toBe('ambition');}
    const c=make(w,p,q);
    c.thread=raised(w,p,{topic:'work',why:'own preference',key:'work/fish',owner:p.id,area:'fish',stance:'keen'});
    expect(speakTurn(w,c,q,p)).toMatch(/more/);
    expect(JSON.stringify(q.taste)).toBe(before);
    expect(speakTurn(w,c,p,q)).toMatch(/gladly/);
  });
  it('can change subject after a reply and stop without an answer',()=>{
    const {w,p,q}=fixture();
    // At maximum interest, loss of momentum produces an explicit closing. Contrast a reserved participant.
    let switches=0,quiet=0,spokenEnds=0;
    for(let i=0;i<60;i++){
      if(i===30){p.traits.sociability=0;p.traits.curiosity=0;}
      w.tick+=50;
      const c=make(w,p,q);
      c.thread={...raised(w,p,myTopic(p)),turn:2,act:'encourage',speaker:q.id};
      const line=speakTurn(w,c,p,q);
      if(c.thread.change){switches++;expect(c.thread.subject.topic).not.toBe('ambition');}
      if(c.thread.act==='close')spokenEnds++;
      if(!line){expect(i).toBeGreaterThanOrEqual(30);quiet++;}
    }
    expect(spokenEnds).toBeGreaterThan(0);expect(switches).toBeGreaterThan(0);expect(quiet).toBeGreaterThan(0);
  });
  it('returns to a known concern and closes an answered question',()=>{
    const {w,p,q,child}=fixture(),c=make(w,p,q);
    c.thread=raised(w,p,myTopic(p));
    rememberTurn(w,c,p,q,'I want a place of my own.','');
    w.tick+=DAY;
    expect(pending(w,q,p.id)?.subject.goal).toBe('home');
    expect(pending(w,child,p.id)).toBeUndefined();
    const back=make(w,q,p);
    back.thread={...c.thread,act:'return',prior:c.start,speaker:q.id,start:w.tick};
    expect(words(w,q,p,back.thread)).toContain('place');
    p.goal={kind:'home',since:c.start,progress:1,done:w.tick};
    expect(speakTurn(w,back,p,q)).toContain('came true');
    w.tick+=DAY;
    expect(pending(w,q,p.id)).toBeUndefined();
    expect(describeTalk(w,q).join(' ')).toContain('came true');
    w.tick+=20*DAY;expect(recallTalk(w,q)).toHaveLength(0);
  });
  it('distinguishes recollection of the same gift from a new act of help',()=>{
    const {w,p,q}=fixture(),c=make(w,p,q);
    const gift:Subject={topic:'kindness',key:'kindness',owner:p.id,description:'grain',why:'received grain at 123'};
    c.thread=raised(w,p,gift);
    const first=words(w,p,q,c.thread);
    rememberTurn(w,c,p,q,first,'');
    w.tick+=7*DAY;
    const later=raised(w,p,gift);
    expect(words(w,p,q,later)).not.toBe(first);
    expect(words(w,p,q,raised(w,p,{...gift,why:'received grain at '+w.tick}))).toBe(first);
    expect(words(w,q,p,later)).toBe(first);
  });
  it('bounds discussion, history, story memory and rejects oversized state',()=>{
    const {w,p,q}=fixture();
    for(let i=0;i<40;i++){
      w.tick++;
      const c=make(w,p,q);
      c.thread=raised(w,p,{...myTopic(p),key:'topic'+i});
      rememberTurn(w,c,p,q,'An example.','');
      passTale(w,p,q,invent(w,p,'saying','Example '+i));
    }
    expect(p.exchanges).toHaveLength(10);expect(p.discussions).toHaveLength(12);expect(p.tales).toHaveLength(8);
    validateConversations(w);p.tales!.push(p.tales![0]);expect(()=>validateConversations(w)).toThrow(/oral history/);
  });
  it('uses learned taste and an actual relationship to decide whether to disagree',()=>{
    const {p,q,w}=fixture();
    q.taste={areas:{wood:{v:-45,n:6,at:w.tick,e:0,et:w.tick,fails:[],causes:[]}},credited:{pref:[]},done:[],seq:1,apps:[]};
    expect(stance(w,q,'wood')).toBe('dislike');
    const c=make(w,p,q);
    const sub:Subject={topic:'work',area:'wood',stance:'keen',owner:p.id,key:'work/wood',why:'preference'};
    c.thread=raised(w,p,sub);
    expect(speakTurn(w,c,q,p)).toContain('differently');
    c.thread=raised(w,p,sub);q.relations[p.id].trust=-20;
    speakTurn(w,c,q,p);expect(c.thread.act).toBe('decline');
    const restore=configureChat(['topics']);try{expect(stance(w,q,'wood')).toBe('neutral');}finally{restore();}
  });
});

describe('testimony and oral history',()=>{
  const food=(w:World):Belief=>({id:555,kind:'berry_bush',amount:6,max:8,seen:w.tick-300,learned:w.tick-300,from:0,x:25,y:25,src:'seen'});
  it('passes the speaker’s sighting on contact, never alerts a bystander or refreshes a loop',()=>{
    const {w,p,q,child}=fixture(),b=food(w);
    putBelief(p,b);
    const restore=configureChat(['reports','turns']);
    try{
      const c=start(w,p,q);
      expect(c.thread?.subject.place).toBe(b.id);
      expect(q.beliefs[b.id]).toMatchObject({origin:p.id,src:'told',from:p.id,hops:1,seen:b.seen});
      expect(child.beliefs[b.id]).toBeUndefined();
      expect(chooseSubject(w,q,p)).toBeUndefined();
      expect(p.beliefs[b.id]).toEqual(b);
      w.tick+=3*DAY;expect(chooseSubject(w,q,child)).toBeUndefined();
    }finally{restore();}
  });
  it('a newer direct observation can contradict and correct the old report',()=>{
    const {w,p,q}=fixture(),b=food(w);
    putBelief(p,b);putBelief(q,{...b,amount:0,seen:w.tick,learned:w.tick});
    const restore=configureChat(['reports','turns']);
    try{
      const c=make(w,p,q);speakTurn(w,c,p,q);
      expect(c.thread?.heard).toBe('contradiction');
      expect(p.beliefs[b.id].amount).toBe(6);
      speakTurn(w,c,q,p);
      expect(c.thread?.act).toBe('correct');
      expect(q.beliefs[b.id].src).toBe('seen');
      expect(p.beliefs[b.id]).toMatchObject({src:'told',amount:0,origin:q.id});
    }finally{restore();}
  });
  it('traces a witnessed deed through two mouths, even after death, without global distribution',()=>{
    const {w,p,q,child}=fixture();
    noteDeed(w,p,q,'brave','Rye faced a wolf');
    const t=stories(w,p)[0];expect(t.detail).toBe('Rye faced a wolf');
    expect(stories(w,child)).toHaveLength(0);
    for(let i=0;i<30&&!q.tales?.length;i++){w.tick++;passTale(w,p,q,t);}
    expect(q.tales?.[0]).toMatchObject({depth:1,origin:p.id,via:p.id});
    p.alive=false;
    for(let i=0;i<30&&!child.tales?.length;i++){w.tick++;passTale(w,q,child,q.tales![0]);}
    expect(child.tales?.[0]).toMatchObject({depth:2,origin:p.id,via:q.id,root:t.root});
    const confidence=q.tales![0].confidence;
    expect(passTale(w,child,q,child.tales![0])).toBe('recognised');
    expect(q.tales![0].confidence).toBe(confidence);
    expect(child.heard??[]).toHaveLength(0);
    w.tick+=61*DAY;expect(livingTales(w,child)).toHaveLength(0);
  });
  it('an actively retold account can reach someone born after its source died',()=>{
    const {w,p,q,child}=fixture();
    noteDeed(w,p,q,'brave','Rye faced a wolf');
    const tale=stories(w,p)[0];
    for(let i=0;i<30&&!q.tales?.length;i++){w.tick++;passTale(w,p,q,tale);}
    p.alive=false;
    w.tick+=DAY*36;
    child.birthTick=w.tick-DAY*24;
    expect(child.birthTick).toBeGreaterThan(tale.at);
    const undo=configureChat(['stories','turns']);
    try{
      let line='';
      for(let i=0;i<40&&!child.tales?.some(b=>b.root===tale.root);i++){
        w.tick+=DAY;
        const c=make(w,q,child);
        line=speakTurn(w,c,q,child)??'';
      }
      expect(line).toContain('I heard that Rye faced a wolf');
      expect(child.tales?.find(b=>b.root===tale.root)).toMatchObject({origin:p.id,via:q.id,depth:2});
      expect(child.heard??[]).toHaveLength(0);
    }finally{undo();}
  });
  it.each(['saying','name','fancy'] as const)('adopts a communicated %s only by repeating it',form=>{
    const {w,p,q,child}=fixture(),t=invent(w,p,form,'Cloud');
    for(let i=0;i<30&&!q.tales?.length;i++){w.tick++;passTale(w,p,q,t);}
    expect(q.tales?.[0].uses).toBe(0);
    passTale(w,q,child,q.tales![0]);
    expect(q.tales?.[0].uses).toBe(1);
    expect(q.tales?.[0].confidence).toBe(0);
    expect(child.heard??[]).toHaveLength(0);
  });
  it('does not consult a settlement chronicle for unwitnessed gossip',()=>{
    const {w,p,q}=fixture();w.tick=10*DAY;
    w.chronicle=[{id:15,x:12,y:8,tick:0,text:'Unknown',ids:[99],kind:'social'}];
    for(let i=0;i<100;i++){w.tick+=16;expect(shareRumour(w,p,q)).toBe(false);}
    expect(q.heard??[]).toHaveLength(0);
  });
});

describe('switches, saves and observation',()=>{
  it.each(PARTS)('can isolate or remove %s',part=>{
    const {w}=fixture();
    for(const prefix of ['rich-chat-only-','rich-no-chat-']){
      const undo=parseIntervention(prefix+part).install!();
      try{for(const other of PARTS)expect(talks(w,other)).toBe(prefix==='rich-chat-only-'?other===part:other!==part);}finally{undo!();}
    }
    expect(PARTS.every(k=>talks(w,k))).toBe(true);
  });
  it('accepts founding knowledge before tick zero, and rejects future sightings',()=>{
    const {w,p,q}=fixture(),c=make(w,p,q);
    c.thread=raised(w,p,{topic:'news',key:'news/77',place:77,owner:p.id,origin:p.id,seen:-396,why:'founding sight'});
    w.conversations.push(c);
    validateConversations(w);
    c.thread.subject.seen=w.tick+1;
    expect(()=>validateConversations(w)).toThrow(/turn/);
  });
  it('removing turns or memory suppresses the corresponding consequences',()=>{
    const {w,p,q}=fixture(),c=make(w,p,q);
    const undo=configureChat(['topics','voice']);
    try{
      expect(speakTurn(w,c,p,q)).toBeTruthy();
      expect(speakTurn(w,c,q,p)).toBeUndefined();
      expect(p.discussions).toBeUndefined();
      expect(q.discussions).toBeUndefined();
      expect(p.tales).toBeUndefined();
      expect(q.exchanges).toHaveLength(1);
    }finally{undo();}
  });
  it('recognises a different rendering of a shared account without counting it twice',()=>{
    const {w,p,q}=fixture(),c=make(w,p,q);
    const t={...invent(w,p,'account','a rescue'),confidence:1};
    q.tales=[{...t,depth:2,via:p.id,version:1,confidence:0.4}];
    c.thread={...raised(w,p,{key:t.root,owner:p.id,topic:'story',why:'own memory',tale:t}),heard:passTale(w,p,q,t)};
    expect(speakTurn(w,c,q,p)).toContain('way I heard');
    expect(q.tales[0].confidence).toBe(0.4);
  });
  it.each(PARTS)('runs an autonomous day without %s and round trips the result',part=>{
    const w=createWorld(currentWorldSettings('normal','rv-fork',{immigration:false}));
    const undo=parseIntervention('rich-no-chat-'+part).install!();
    const turns:Thread[]=[];
    w.hooks={onChat(event,a,b,c){if(event==='turn')turns.push(structuredClone(c!.thread!));}};
    try{
      for(let i=0;i<DAY;i++)stepWorld(w);
      expect(conservationReport(w).ok).toBe(true);
      const save=serializeWorld(w);
      expect(serializeWorld(deserializeWorld(save))===save).toBe(true);
      if(part==='topics')expect(turns.every(t=>['news','story'].includes(t.subject.topic))).toBe(true);
      if(part==='memory')expect(w.persons.every(p=>!p.discussions)).toBe(true);
      if(part==='turns')expect(turns.every(t=>t.turn===1)).toBe(true);
      if(part==='voice')expect(turns.every(t=>!t.subject.stance||t.subject.stance==='neutral')).toBe(true);
      if(part==='reports')expect(turns.every(t=>t.subject.topic!=='news')).toBe(true);
      if(part==='stories')expect(w.persons.every(p=>!p.tales)).toBe(true);
    }finally{undo!();}
  },120000);
  // The combined tree has two independent predecessors. Removing chat
  // leaves personality intact. Removing both streams restores their fork.
  it.each([381,376])('matches %i after removing later streams, including the random stream',version=>{
    const settings=currentWorldSettings('normal','gen-2',{immigration:true});
    const old=createWorld({...settings,rulesVersion:version}),now=createWorld(settings);
    const arms=['rich-no-build-promises','rich-no-chat-all'];
    if(version===376)arms.push('rich-no-stage2-personality','rich-no-378');
    const undo=arms.map(arm=>parseIntervention(arm).install!());
    try{for(let i=0;i<700;i++){stepWorld(old);stepWorld(now);}}finally{for(const restore of undo.reverse())restore!();}
    now.settings.rulesVersion=version;
    expect(serializeWorld(now)===serializeWorld(old)).toBe(true);
  },120000);
  it('resumes a live conversation, headlessly, with and without inspection',()=>{
    const w=createWorld(currentWorldSettings('normal','gen-1',{immigration:true}));
    while(w.tick<4800&&!w.conversations.some(c=>c.thread))stepWorld(w);
    const c=w.conversations.find(c=>c.thread)!;
    expect(c).toBeTruthy();
    for(const fmt of [4,6] as const){
      const back=deserializeWorld(serializeWorld(w,fmt));
      expect(hashWorld(back)).toBe(hashWorld(w));
      expect(describePerson(back,c.a)?.conversations.length).toBeGreaterThan(0);
      expect(describePerson(back,c.a,{connectedHistory:false})?.conversations).toEqual([]);
      expect(serializeWorld(back,fmt)===serializeWorld(w,fmt)).toBe(true);
    }
    const b=deserializeWorld(serializeWorld(w,6));
    for(let i=0;i<250;i++){stepWorld(w);stepWorld(b);if(i%8===0)describePerson(b,c.a);}
    expect(serializeWorld(w)===serializeWorld(b)).toBe(true);
    expect(conservationReport(b).ok).toBe(true);
  },120000);
});
