import {DAY} from './constants';
import {activityWords} from './oral_history';
import type {Thread} from './conversation_memory';
import type {World,Person} from './types';
import {hashString,hashUnit} from './rng';
import {depthEnabled,talks} from './conversation_rules';
import {stageOf} from './people';
import {recallTalk} from './conversation_memory';
import {condition,stance} from './conversation_topics';
import {ticksUntilWinter} from './provision';

const hopes={family:'a family of my own',home:'a place of my own',trade:'a trade I can call mine',stocked:'a store full of food',respected:'a good name'};
const skies={clear:'clear skies',cloudy:'all that cloud',rain:'the rain',storm:'the storm'};
const motifs=['What if there’s more to it?','I picture it under a red moon.','In my telling, even the birds fall quiet.','Imagine the hills listening in.'];

// Language consumes a semantic turn. It cannot teach, promise, or select an action.
export function words(w:World,p:Person,q:Person,t:Thread):string {
  const u=t.subject,k=u.topic, kid=stageOf(w,p)==='child';
  const v=talks(w,'voice'), familiar=(p.relations[q.id]?.affinity??0)>18;
  const short=kid||v && p.traits.sociability<0.35;
  const roll=hashUnit(p.id,q.id,w.tick);
  const extended=depthEnabled(w);
  const recent=extended&&talks(w,'memory')?recallTalk(w,p).filter(d=>d.partner===q.id):[];
  function pick(...xs:string[]){
    const fresh=talks(w,'memory')?xs.filter(x=>{
      if(p.exchanges?.some(e=>e.text===x||extended&&e.speaker===p.id&&e.text.endsWith(x)))return false;
      if(!recent.length)return true;
      const id=hashString(x);
      return !recent.some(d=>d.phrasing?.includes(id));
    }):xs;
    const pool=fresh.length?fresh:xs;
    return pool[Math.floor(roll*pool.length)];
  }
  const work=u.area?activityWords[u.area]:'the work';
  const hope=u.goal?hopes[u.goal]:'that hope';
  const a=t.act;
  if(extended){
    const own=u.area?stance(w,p,u.area):'neutral';
    const example=()=>{
      const app=u.area && p.taste?.apps.slice().reverse().find(x=>x.area===u.area&&x.src==='did'&&x.tick<=w.tick);
      if(!app)return;
      if(app.cause.startsWith('first:'))return pick('I remember the first time I managed it.','Getting it right for the first time felt good.','The first time I managed it, I was proud of myself.',
        'I think of the first time I finished.','I remember how good it felt the first time.');
      switch(app.cause){
        case 'lift:bond:giving':return 'Giving someone a hand felt good.';
        case 'lift:bond:helped':return 'Someone helped me. That’s what I remember.';
        case 'injured':return 'I remember getting hurt.';
        case 'quiet':return 'I remember the peace of it.';
        case 'lift:pride:first':return pick('I remember the first time I managed it.','The first time I got it right felt good.');
        case 'lift:pride:repair':return 'I got something working again. That felt good.';
        case 'lift:pride:harvest':return pick('Bringing in a harvest made it worth the trouble.','I still think about that harvest.');
        case 'lift:pride:building':return pick('It felt good to see the building finished.','Seeing it standing there was the best part.');
        case 'lift:pride:item':return 'I liked seeing what I’d made.';
      }
      switch(app.cat){
        case 'frustration':return 'It went wrong for me. That’s hard to shake.';
        case 'disappointment':return 'It’s gone badly for me more than once.';
        case 'company':return pick('It was the company I liked.','Having someone there made a difference.');
        case 'achievement':case 'success':case 'completion':return pick('I had a good turn at '+work+'.','I remember getting it right. That felt good.');
      }
    };
    const opinion=()=>own==='weary'?pick('I could use a spell away from '+work+'.','Enough '+work+' for me for a while.'):
      own==='keen'?pick('I’d happily do more of it.','I like '+work+'.','I’ve taken to '+work+'.','I’m fond of '+work+'.','I like the time I spend on '+work+'.'):
      own==='dislike'?pick('I’d sooner leave '+work+' to someone else.','I can’t say I enjoy '+work+'.'):
      pick('I’m still making up my mind about '+work+'.','I don’t know how I feel about '+work+' yet.');
    if((a==='raise'||a==='change')&&u.updateOf!==undefined){
      if(k==='work')return 'Remember our talk about '+work+'? '+(u.experienceAt!==undefined?example()??opinion():'I’ve changed my mind. '+opinion());
      if(k==='ambition')return 'Remember how I wanted '+hope+'? It happened.';
      return ({cold:'I’ve warmed up since we spoke.',tired:'I’ve got some strength back since our talk.',
        hungry:'I’m not so hungry now.',alone:'I’m less lonely than when we spoke.',ill:'I’m over that illness I told you about.',
        hurt:'That injury I told you about has healed.'} as Partial<Record<typeof k,string>>)[k]!;
    }
    if(a==='acknowledge'&&t.response==='update')return k==='ambition'?'You got your wish!':pick('I’m glad to hear it.','That’s a relief.','Good to hear you say that.');
    if(a==='reflect'&&t.response==='recall')return example()??opinion();
    if(a==='comfort'&&['cold','hurt','ill','tired'].includes(k))return pick('Would you like company?', 'Shall I stay a moment?', 'Would you rather be alone?');
    if(a==='answer'&&t.response==='comfort')return p.needs.social<45||familiar?pick('Stay a little, if you like.','I’d like some company.'):pick('A little quiet might help.','I’d rather be alone just now.');
    if((a==='raise'||a==='change')&&k==='ambition')return short?pick('I want '+hope+'.','I’d like '+hope+'.'):
      pick('Some day I’d like '+hope+'.','I keep hoping for '+hope+'.','I’d love to have '+hope+'.');
    if(a==='return'&&k==='ambition'){
      const wish=hope.replace('my own','your own').replace('I can call mine','you can call yours');
      return pick('Still hoping for '+wish+'?','You wanted '+wish+'. How’s that going?','Do you still want '+wish+'?');
    }
    if((a==='raise'||a==='change')&&k==='work'&&u.stance==='keen')return pick('I’m getting fond of '+work+'.','You know what I like? '+work[0].toUpperCase()+work.slice(1)+'.','I quite like '+work+'.');
    if(a==='return'&&k==='work')return u.stance==='weary'?pick('How do you feel about '+work+' now?','Still tired of '+work+'?'):
      u.stance==='dislike'?pick('You weren’t keen on '+work+'. Has that changed?','Any better luck with '+work+'?'):
      u.stance==='keen'?pick('Still enjoying '+work+'?','You liked '+work+'. Do you still?'):'How’s '+work+' going?';
    if(a==='answer' && t.prior!==undefined && k==='work'){
      if(own!==u.stance&&own!=='neutral')return 'It’s different now. '+opinion();
      return opinion();
    }
    if(a==='answer'&&t.prior!==undefined&&k==='ambition'){
      if(p.goal?.previous?.some(g=>g.kind===u.goal)||p.goal?.kind===u.goal&&p.goal?.done)return 'That wish came true.';
      if(p.goal?.kind===u.goal)return pick('I still want '+hope+'.','I haven’t given up on '+hope+'.');
      return 'I’ve got other hopes now.';
    }
    if(a==='ask'&&t.response==='when')return k==='news'?pick('How fresh is that news?','Was that long ago?'):pick('When was that?','How far back does that go?');
    if(a==='answer'&&t.response==='when'&&(u.seen!==undefined||u.tale)){
      const since=w.tick-(u.seen??u.tale!.at);
      const days=Math.floor(since/DAY);
      if(k==='news'&&u.depth)return days?'The report’s at least a day old.':'The report’s less than a day old.';
      return days>=12?'At least a year ago.':days>1?'A few days ago.':days?'A day or so ago.':since>DAY/2?'More than half a day ago.':'Less than half a day ago.';
    }
    if(a==='reflect'&&t.response==='age')return k==='news'?pick('Things can change. I’d look first.','Best check before relying on it.'):pick('And it still comes to mind.','I wonder who else remembers.');
    if(a==='ask'&&t.response==='try')return pick('Would you like to try '+work+' yourself?','How do you feel about doing it yourself?');
    if(a==='answer'&&t.response==='try')return own==='neutral'?pick('Maybe. I’d like to watch first.','I’m curious, at least.'):opinion();
    if(a==='ask' && t.response==='example')return pick('What stands out about '+work+' for you?','What do you remember most about it?','How’s it gone for you, then?',
      'How have you found '+work+'?','What comes to mind when you think of '+work+'?','How’s '+work+' been treating you?');
    if(a==='answer'&&t.response==='example')return example()??opinion();
    if(a==='reflect'&&t.response==='parallel')return opinion();
    if(a==='ask'&&t.response==='source')return pick('Who told you that?','Who did you hear that from?','Where did you hear that one?');
    if(a==='answer'&&k==='story'&&u.tale?.depth&&u.tale.teller)return pick(u.tale.teller+' told me.','I heard it from '+u.tale.teller+'.','It came to me by way of '+u.tale.teller+'.');
    if(a==='reflect'&&t.response==='source'&&u.tale)return pick('I wonder who else remembers '+u.tale!.subject+'.','I’d like to hear how others tell it.','It might have changed in the telling.');
    if(a==='ask'&&t.response==='priority')return pick('Why put that first?','What makes that more pressing?');
    if(a==='answer'&&t.response==='priority')return p.needs.hunger<55?'I’m thinking about my next meal.':p.needs.warmth<55?'I could do with somewhere warm.':'You can go longer without supper than without a drink.';
    if(a==='reflect'&&t.response==='priority')return 'I see your point. I’d still start with '+u.description+'.';
    if(a==='ask'&&t.response==='hope')return pick('What would that mean to you?','What do you picture?','What’s the best part of that, do you think?');
    if(a==='answer'&&t.response==='hope'&&u.goal)return ({
      family:pick('I picture a crowded table.','Someone to come home to, I suppose.','I’d like to belong somewhere.'),
      home:pick('Somewhere I could shut the door and rest.','I’d like to decide where the fire goes.','A dry roof and a quiet corner.'),
      trade:pick('Being the one people come to for help.','I want to be good enough to teach someone.'),
      stocked:pick('I’d like to go to bed knowing what’s for breakfast.','Enough to share, even in winter.'),
      respected:pick('I’d like people to take my word for things.','I want someone to remember me kindly.')
    })[u.goal];
    if(a==='answer'&&t.response==='craft')return example()??opinion();
    if(a==='reflect'&&t.response==='craft'&&u.experienceAt!==undefined)return own!=='neutral'?opinion():pick('Thanks for telling me how it went.','I’m glad you told me.');
    if(a==='reflect'&&t.response==='craft')return own!=='neutral'?opinion():pick('Perhaps I could watch you sometime.','I wonder how I’d get on with it.');
    if(a==='answer'&&k==='news'&&u.description)return u.depth?pick('I only heard about '+u.description+'.','I’m going by what I was told.'):
      pick('I saw '+u.description+'.','I saw it myself. Things might have changed.','That’s what I saw, anyway.');
    if(a==='agree' && k==='work')return pick('We’re of a mind about '+work+'.',opinion(),'I feel the same about '+work+'.');
    if(a==='challenge'&&k==='work')return opinion();
    if(a==='acknowledge'&&k==='story'&&u.tale?.form==='account')return pick('That story about '+u.tale.subject+'…','I wonder how often that story gets told.','There’s a tale worth hearing.');
    if(a==='close'&&k==='ambition')return pick('Time will tell.','We’ll see, I suppose.','Let’s leave it at that for now.');
    if(a==='close'&&k==='news')return pick('Best keep an eye out.','We’ll see what turns up.','That’s all, then.');
    if(a==='close'&&k==='work')return pick('We could talk about '+work+' all day.','That’s enough about '+work+' for now.','Let’s leave '+work+' there.');
  }
  if(a==='return'){
    switch(k){
      case 'ambition':return 'Still hoping for '+hope.replace('my own','your own').replace('I can call mine','you can call yours')+'?';
      case 'work':return 'How do you feel about '+work+' now?';
      case 'loss':return 'How are you bearing up?';
      case 'friction':return 'Can we talk about what came between us?';
      case 'play':return ['Still wondering about that thirsty fish?','Remember the woolly joke?','What about those wandering feet?','Still thinking of singing wolves?'][Number(u.description)];
      case 'hungry':return 'Still hungry?';
      case 'cold':return 'Have you warmed up yet?';
      case 'tired':return 'Still worn out?';
      case 'alone':return 'Still wanting company?';
      case 'ill':case 'hurt':return 'Are you feeling better now?';
      default:return 'We left off talking. Want to finish?';
    }
  }
  if(a==='raise'||a==='change'){
    const opening=()=>{
      switch(k){
        case 'weather':return pick('What do you make of '+skies[w.weather.kind]+'?','How long do you give '+skies[w.weather.kind]+'?');
        case 'winter':return ticksUntilWinter(w)?'Winter’s close. What would you put by?':'How do you keep warm in winter?';
        case 'hungry':return pick('I could eat.','I keep thinking about supper.','What would you eat right now? I’m hungry.');
        case 'cold':return pick('I can’t get warm.','I could do with a fire.');
        case 'tired':return pick('My legs want a rest.','I could sleep standing up.','I’m worn out.');
        case 'alone':return pick('I could use some company.','I’ve been wanting someone to talk to.');
        case 'ill':return kid?'I feel sick.':'I’m feeling poorly.';
        case 'hurt':return pick('I’m hurt.','I could do without this pain.');
        case 'loss':return pick('I miss them.','It hurts to lose someone.','Where do you think we go when we die?');
        case 'parent':return 'How do you get a little one to sleep?';
        case 'moved':return 'How long before a new place feels like home?';
        case 'kindness':{
          const again=talks(w,'memory')&&recallTalk(w,p).some(d=>d.partner===q.id&&d.subject.owner===p.id&&
            d.subject.topic==='kindness'&&d.subject.why===u.why&&d.at<t.start);
          if(again)return u.description?pick('I still remember that '+u.description+' you gave me.','That '+u.description+' you shared meant a lot.'):'I haven’t forgotten your help.';
          return !u.description?'You did what I asked. I remember that.':'That '+u.description+' you gave me… thank you.';
        }
        case 'friend':return pick('I like having you around.','It’s good to see you.',familiar?'You’re good company.':'Glad we could talk.');
        case 'friction':return 'I’m still sore about what happened.';
        case 'company':return pick('Mind if we just stand together?','No need to talk, is there?','A little quiet together?');
        case 'wonder':return pick('Where does the wind go when it stops?','What lies beyond the farthest hill?','What if we’re somebody else’s dream?','Does a tree know how old it is?');
        case 'play':return ['Would a fish get thirsty?','What would you call a sheep with no wool?','Suppose your feet went walking without you.','Can a wolf howl out of tune?'][Number(u.description)];
        case 'work':return u.stance==='keen'?pick('I’m getting fond of '+work+'.','I like '+work+'. How about you?'):
          u.stance==='weary'?'I’ve had my fill of '+work+'.':u.stance==='dislike'?'I don’t much care for '+work+'.':
          u.description==='achievement'?'I’m proud of my '+work+'.':'I’ve been busy with '+work+'.';
        case 'ambition':return (short?'I want ':'Some day I’d like ')+hope+'.';
        case 'news':return (u.depth?'I heard there was ':'I saw ')+u.description+'.'+(w.tick-u.seen!>1200?' Might have changed.':'');
        case 'story':{
          const b=u.tale!;
          if(b.form==='name')return b.depth?'I’ve heard '+b.name+' called '+b.subject+'.':'Call me '+b.subject+' if you like.';
          if(b.form==='fancy')return (b.depth?'There’s a tale that ':'What if ')+b.subject+(b.depth?'.':'?');
          if(b.form==='saying')return (b.depth&&!b.uses?'I heard a good one. ':'')+b.subject+'.';
          const ending=b.version?' '+motifs[b.version]:'';
          if(b.detail)return (b.depth>1?'I’m told that ':b.depth?'I heard that ':pick('I remember how ','I was there when '))+b.detail.replace(/ gave (.+) 1 water$/, ' gave $1 some water')+'.'+ending;
          if(b.depth)return (b.depth>1?'The old tale is about ':'I was told about ')+b.subject+'.'+ending;
          return pick('I remember ','I keep thinking about ','I can still picture ')+b.subject+'.';
        }
        case 'priority':return 'I’d see to '+u.description+' first. Would you?';
        case 'attempt':return pick('That didn’t go as I hoped.','I couldn’t make it work.','Well, that went badly.','I was hoping that would go better.');
        case 'curious':return 'Is '+work+' hard to learn?';
        case 'concern':return 'Are you all right?';
        case 'craft':if(extended&&u.area)return pick('I saw you at work. How do you like '+work+'?','What’s '+work+' like for you?','I’ve seen you busy with '+work+'. How’s it going?');
          return 'I’ve seen you at work. What’s the tricky part?';
      }
    };
    return (a==='change'&&!short?(extended?pick('','That reminds me. ','Something else, though. ','Before I forget… '):'Another thing. '):'')+opening();
  }
  if(a==='answer'){
    if(t.prior!==undefined){
      if(k==='ambition')return p.goal?.kind===u.goal?(p.goal?.done?'That wish came true.':'Yes. I still want it.'):'My hopes are different now.';
      if(k==='work')return u.area && stance(w,p,u.area)==='keen'?'I like it.':u.area && stance(w,p,u.area)==='dislike'?'It’s not for me.':'Hard to say.';
      if(k==='loss')return 'It’s hard to put into words.';
      if(k==='friction')return p.relations[q.id]?.grievance?'It still bothers me.':'I’m willing to talk.';
      if(k==='play')return 'Go on, then!';
      if(['cold','tired','hungry','alone','ill','hurt'].includes(k))return condition(w,p,k)?'It’s still bothering me.':'That’s eased now.';
    }
    if(k==='story')return u.tale?.form==='account'?(u.tale.depth?pick('I only know the telling.','Someone told me.','I heard it second-hand.'):pick('It’s my own memory.','I was there.','I remember it myself.')):u.tale?.depth?'Someone passed it on.':u.tale?.form==='name'?'I picked it myself.':'I made it up.';
    if(k==='news')return u.depth?'It came by word of mouth.':'I saw it myself.';
    if(k==='work')return u.stance==='keen'?pick('I’d gladly do more.','Yes, gladly.','Oh, gladly.'):u.stance==='weary'?'I need a change.':u.stance==='dislike'?'I’d sooner do something else.':'I’m still making up my mind.';
    return pick('Let me think.','I’m not sure yet.');
  }
  if(a==='ask')return k==='news'?'Did you see it yourself?':k==='story'?(u.tale?.form==='account'?pick('Did you live through that?','Did you see it yourself?','Who told you that?'):pick('Where did that come from?','Did you make that up?')):k==='work'?pick('Would you do more of it?','Would you like more of that?','Do you want to do more '+work+'?'):k==='ambition'?pick('How would you go about it?','What would you do first?','Where would you start?'):'What do you mean?';
  if(a==='comfort')return k==='loss'?pick('I’m here.','We can sit with that a while.','Take your time.'):pick('Would a little company help?','Go easy on yourself.','I’m listening.');
  if(a==='challenge'&&k==='story')return 'That’s not quite the way I heard it.';
  if(a==='challenge')return k==='priority'?'I’d put '+t.response+' first.':k==='work'?'I feel differently about '+work+'.':pick('How can you be sure?','I have my doubts.');
  if(a==='correct')return 'When I looked, there was '+t.response+'.';
  if(a==='confirm')return 'I’ve seen it there too.';
  if(a==='agree')return k==='work'?pick('I feel the same about '+work+'.','That’s how I feel too.','You and me both.'):pick('I think so too.','That makes sense to me.');
  if(a==='tease')return ['Are you planning to give it a drink?','You’d give it your own coat, wouldn’t you?','Would they know the way back?','Going to sing with the wolves now?'][Number(u.description)];
  if(a==='joke')return [
    pick('Only if it drank the river dry.','A drink in every mouthful!'),
    pick('Cold.','A very poor blanket.'),
    pick('I’d have to chase them on my hands.','They’d soon miss the rest of me.'),
    pick('Only if another wolf is listening.','Who’s going to tell it?')][Number(u.description)];
  if(a==='encourage')return k==='ambition'?pick('I hope you get your wish.','I’d like that for you.','I hope it works out.'):pick('Give it time.','You could try again.','Keep at it.');
  if(a==='decline')return pick('I’d rather leave it.','Maybe another time.','Not just now.');
  if(a==='uncertain'&&k==='weather')return pick('It could turn any time.','Ask me again at sundown.','Hard to tell with weather.');
  if(a==='uncertain'&&k==='wonder')return pick('Perhaps we’ll never know.','Now you’ve got me wondering.','How would we find out?');
  if(a==='uncertain' && k==='craft')return pick('I’m still working that out.','Some days, just getting started.','Which part do you mean?');
  if(a==='uncertain' && k==='curious')return pick('I don’t know how you’d take to it.','I suppose it depends.','Hard to say. Would you like to try?');
  if(a==='uncertain')return short?pick('Maybe.','I don’t know.'):pick('I couldn’t say.','I’d want to see for myself.','I’m not so sure.');
  if(a==='close' && k==='work')return pick('Well, back to it.','We’ll see how it goes.','Enough about work.');
  if(a==='close' && k==='story')return pick('That’s enough tales for now.','Let’s leave it there.');
  if(a==='close' && k==='play')return pick('Oh, that’s enough!','You’re terrible.','All right, you win.');
  if(a==='close')return pick('I’ll leave you to it.','Well, then.','Another time.','I should go.');
  if(a==='reflect')return k==='story'?pick('I wonder how it’ll sound in a year.','That’s one way of telling it.'):pick('I hadn’t thought of it like that.','Perhaps you’re right.','Let me think on that.');
  if(k==='story'&&u.tale?.form==='saying'&&t.heard==='recognised')return 'I know that one. '+u.tale.subject+'!';
  if(k==='work')return pick('You’ve got me thinking about '+work+'.','I see.','Is that so?','Mm.');
  if(k==='friend')return pick('Glad you said that.','Stay a little, then.','That’s kind.');
  if(k==='company'||k==='alone')return 'I can spare a moment.';
  if(k==='kindness')return pick('You’re welcome.','Glad I could help.','It was nothing.');
  if(k==='winter')return ticksUntilWinter(w)?'Food that keeps, if I could.':'I’d stay close to a fire.';
  if(k==='parent')return 'Would a song help?';
  if(k==='moved')return 'Perhaps once you know the neighbours.';
  if(k==='friction')return 'I’m sorry it’s still hurting you.';
  if(k==='concern')return p.illness||p.injury||p.needs.energy<40?'I’ve felt better.':'I’m managing.';
  if(k==='hungry')return pick('Something hot, perhaps?','How about some fruit?');
  if(k==='story'&&u.tale?.form==='name')return u.tale.depth?'That’s quite a name.':'All right, '+u.tale.subject+'.';
  return short?pick('Oh.','I see.','Ah.'):pick('I hear you.','Ah, I see.','Mm.','Is that so?');
}
