import {activityWords} from './oral_history';
import type {Thread} from './conversation_memory';
import type {World,Person} from './types';
import {hashUnit} from './rng';
import {talks} from './conversation_rules';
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
  function pick(...xs:string[]){
    const fresh=talks(w,'memory')?xs.filter(x=>!p.exchanges?.some(e=>e.text===x)):xs;
    const pool=fresh.length?fresh:xs;
    return pool[Math.floor(roll*pool.length)];
  }
  const work=u.area?activityWords[u.area]:'the work';
  const hope=u.goal?hopes[u.goal]:'that hope';
  const a=t.act;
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
        case 'craft':return 'I’ve seen you at work. What’s the tricky part?';
      }
    };
    return (a==='change'&&!short?'Another thing. ':'')+opening();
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
