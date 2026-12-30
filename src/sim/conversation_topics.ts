import {rememberedHelp} from './social_memory';
import {DAY} from './constants';
import {hashUnit} from './rng';
import {stageOf} from './people';
import {ticksUntilWinter} from './provision';
import {depthEnabled,talks} from './conversation_rules';
import {AREAS,pullOf,type Area} from './rules_327';
import {activityWords,invent,stories} from './oral_history';
import {pending,recallTalk,type Subject,type Topic} from './conversation_memory';
import {pickNews} from './news';
import type {Person,World,Belief} from './types';

export function stance(w:World,p:Person,area:Area) {
  const v=talks(w,'voice')?pullOf(w,p,area):null;
  return !v?'neutral':v.fatigue>0.5?'weary':v.v>0?'keen':v.v<0?'dislike':'neutral';
}
export function condition(w:World,p:Person,k:Topic) {
  switch(k){
    case 'hungry':return p.needs.hunger<45;
    case 'cold':return p.needs.warmth<45;
    case 'tired':return p.needs.energy<40;
    case 'alone':return p.needs.social<30;
    case 'ill':return !!p.illness;
    case 'hurt':return !!p.injury;
    case 'loss':return p.lifeEvent?.kind==='bereaved' && p.lifeEvent.until>w.tick;
    default:return false;
  }
}
export function placeReport(p:Person,b:Belief):Subject|undefined {
  const what=({berry_bush:'a berry bush',fruit_tree:'a fruit tree',fish_spot:'a fishing spot',danger:'danger',
    site:'a building site',water:'a water source',prey:'game',livestock:'livestock',tree:'a tree',rock:'stone'} as Record<string,string>)[b.kind];
  if(!what)return;
  const stock=['berry_bush','fruit_tree','fish_spot'].includes(b.kind)?(b.amount>0?' with food':' with nothing left'):
    b.kind==='water' && b.waterSupply==='dry'?' that had run dry':'';
  const dx=b.x-p.x,dy=b.y-p.y;
  const where=Math.hypot(dx,dy)<5?'near here':Math.abs(dx)>Math.abs(dy)?dx>0?'east of here':'west of here':dy>0?'south of here':'north of here';
  return {topic:'news',owner:p.id,key:'news/'+b.id,place:b.id,seen:b.seen,origin:b.origin??p.id,depth:b.hops??0,
    description:what+stock+' '+where,why:b.src+' #'+b.id+' at tick '+b.seen+' · origin #'+(b.origin??p.id)+' · '+(b.hops??0)+' relays'};
}
export function chooseSubject(w:World,p:Person,q:Person,exclude='',storyOnly=false) {
  const voice=talks(w,'voice'), rel=p.relations[q.id], trust=rel?.trust??10;
  const close=(rel?.affinity??0)>18||!!rel?.kin||p.partnerId===q.id;
  const curious=voice?p.traits.curiosity:0, caution=voice?p.traits.caution:0;
  const sad=condition(w,p,'loss')||(p.mood?.level??0)<-25;
  const privateOK=trust>=5 && (close || trust>=12+10*caution);
  const past=talks(w,'memory')?recallTalk(w,p):[];
  let best:{subject:Subject;prior?:number}|undefined,score=0;
  const offer=(topic:Topic,why:string,weight:number,extra:Partial<Subject>={},prior?:number)=>{
    const subject={topic,why,key:topic,owner:p.id,...extra};
    if(subject.key===exclude||subject.topic===exclude)return;
    let h=0;
    for(const ch of subject.key)h=(h*31+ch.charCodeAt(0))|0;
    const prev=past.find(d=>d.subject.key===subject.key && d.partner===q.id);
    if(depthEnabled(w) && !prior && subject.updateOf===undefined && (topic==='work'||topic==='ambition') &&
      past.some(d=>d.partner===q.id&&d.subject.owner===p.id&&d.subject.key===subject.key&&d.subject.stance===subject.stance))return;
    if(prev && !prior && subject.updateOf===undefined && w.tick-prev.at<DAY*2)return;
    const recent=talks(w,'memory')?(p.exchanges??[]).filter(e=>e.key===subject.key&&w.tick-e.at<DAY).length:0;
    if(!prior && recent>=3)return;
    const repeats=recent+past.filter(d=>d.subject.topic===topic&&w.tick-d.at<DAY).length;
    const value=weight*(0.12+hashUnit(p.id+h,q.id,w.tick))/(1+repeats*0.8);
    if(value>score){best={subject,...(prior!==undefined?{prior}:{})};score=value;}
  };
  if(!storyOnly && talks(w,'topics')){
    const prior=pending(w,p,q.id);
    if(prior && trust>=0 && (!prior.subject.area||voice))offer(prior.subject.topic,'previous discussion',depthEnabled(w)?10+curious*4:6+curious,{...prior.subject,why:'return to tick '+prior.at},prior.at);
    // The original speaker can volunteer news too. A repeated wish or a
    // passing day is not an outcome. Require a later experience or change.
    if(depthEnabled(w)&&trust>=5)for(const d of past){
      if(d.partner!==q.id||d.subject.owner!==p.id||w.tick-d.at<DAY/2||d.subject.updateOf!==undefined||d.prior!==undefined||d.act==='decline')continue;
      const s=d.subject, k=s.topic;
      if(k==='work' && s.area && voice){
        const current=stance(w,p,s.area);
        const app=p.taste?.apps.slice().reverse().find(a=>a.area===s.area&&a.src==='did'&&a.tick>d.at);
        if(app || current!==s.stance && current!=='neutral' && s.stance!=='neutral')
          offer(k,'work since tick '+d.at,9,{...s,updateOf:d.at,stance:current,
            why:'since tick '+d.at+(app?' · own '+app.cat+' at '+app.tick:' · changed work preference'),
            ...(app?{experienceAt:app.tick}:{})});
      }else if(d.open && ['cold','hungry','tired','alone','ill','hurt'].includes(k) && !condition(w,p,k) && privateOK){
        offer(k,'condition eased since tick '+d.at,8,{key:s.key,updateOf:d.at});
      }else if(d.open && k==='ambition' && privateOK && s.goal &&
        (p.goal?.kind===s.goal&&p.goal.done>d.at||p.goal?.previous?.some(g=>g.kind===s.goal&&g.done>d.at))){
        offer(k,'hope fulfilled since tick '+d.at,11,{key:s.key,goal:s.goal,updateOf:d.at});
      }
    }
    for(const k of ['hungry','cold','tired','alone','ill','hurt','loss'] as const)
      if(condition(w,p,k)&&(privateOK||['cold','hungry','tired'].includes(k)))offer(k,'own '+k+' condition',k==='loss'?6:2);
    if(privateOK && p.lifeEvent && p.lifeEvent.until>w.tick){
      if(p.lifeEvent.kind==='new_parent')offer('parent','new parent',3);
      if(p.lifeEvent.kind==='moved')offer('moved','recent move',2);
    }
    if(rel?.receivedHelp && w.tick-rel.receivedHelp.at<12*DAY)offer('kindness','received '+rel.receivedHelp.item+' at '+rel.receivedHelp.at,3,{description:rel.receivedHelp.item.replaceAll('_',' ')});
    const receipt=rememberedHelp(w,p,q.id);
    if(receipt)offer('kindness','fulfilled request #'+receipt.requestId+' at '+receipt.tick,2.5);
    if(rel?.grievance)offer('friction','unsettled grievance',2);
    if(close && !rel?.grievance && trust>0)offer('friend','close relationship',1.5);
    if(rel?.craftSeen && w.tick-rel.craftSeen.at<10*DAY)offer('craft','saw craft work at '+rel.craftSeen.at,2+curious,depthEnabled(w)?{area:rel.craftSeen.work,key:'craft/'+rel.craftSeen.work}:{});
    const sight=p.seen.find(x=>x.id===q.id);
    if(sight && (sight.tired||sight.feverish||sight.hurt))offer('concern','visible signs of discomfort',2+(voice?p.traits.generosity:0));
    if(!p.indoors)offer('weather','outside',0.9,{description:w.weather.kind});
    if(ticksUntilWinter(w)<2*DAY)offer('winter','seasonal calendar',1+caution);
    if(p.goal&&!p.goal.done&&privateOK)offer('ambition','own hope',2.5,{goal:p.goal.kind,key:'hope/'+p.goal.kind});
    if(p.lastResult?.outcome==='failed' && w.tick-p.lastResult.tick<DAY)offer('attempt','failed '+p.lastResult.label,2);
    if(voice)for(const area of AREAS){
      const v=pullOf(w,p,area);
      if(v && Math.abs(v.v)>1 && area!=='socialising')offer('work','learned taste for '+activityWords[area],
        0.7+Math.min(2,Math.abs(v.pull))+p.traits.diligence,{area,stance:stance(w,p,area),key:'work/'+area});
    }
    const app=p.taste?.apps.slice().reverse().find(a=>a.src==='did' && a.area && a.area!=='socialising' && w.tick-a.tick<DAY);
    if(app?.area)offer('work','own '+app.cat+' at '+app.tick,2,{area:app.area,key:'work/'+app.area,stance:stance(w,p,app.area),description:app.cat});
    if(!sad){
      offer('wonder','speculation',0.45+curious);
      const joke=String(Math.floor(hashUnit(p.id,q.id,w.tick+13)*4));
      offer('play','imagination',stageOf(w,p)==='child'?2:close?1.35:0.4,{description:joke,key:'play/'+joke});
      offer('priority','opinion',0.8+caution,{description:p.needs.hunger<55?'food':p.needs.warmth<55?'shelter':'water'});
      const area=AREAS[Math.floor(hashUnit(p.id,w.tick,39)*11)];
      if(!p.taste?.areas[area])offer('curious','untried interest',curious,{area,key:'learn/'+area});
    }
    offer('company','together',0.65);
  }
  if(!storyOnly && talks(w,'reports') && trust>=0){
    for(const b of pickNews(w,p,q,2)){
      const r=placeReport(p,b);
      if(r && (b.src==='seen'||!!b.origin&&!!b.hops) && (b.hops??0)<3 && b.from!==q.id && b.origin!==q.id && w.tick-b.seen<DAY*2 &&
        (!b.hops||caution<0.75))offer('news',r.why,b.kind==='danger'?5:1.55,r);
    }
  }
  if(talks(w,'stories')&&trust>=5){
    const options=stories(w,p);
    const inherited=options.filter(t=>t.depth).length;
    const child=stageOf(w,q)==='child';
    for(const t of options){
      if((t.origin===q.id || t.via===q.id) && t.form!=='saying' || (t.last!==undefined && w.tick-t.last<DAY))continue;
      if(sad && t.form!=='account')continue;
      if(t.form==='saying' && t.depth && w.tick-t.kept<DAY/2)continue;
      offer('story','origin #'+t.origin+' at '+t.at+' · via #'+(t.via||p.id)+' · depth '+t.depth,
        (close||child?2:1)/(1+(t.depth?inherited:options.length-inherited)/3)
          +curious*0.4+(t.depth&&!t.uses?curious+0.5:0)+(t.about && p.relations[t.about]?.kin?1:0),{tale:t,key:t.form==='account'?t.root:t.subject});
    }
    if(!sad){
      const form=hashUnit(p.id,q.id,w.tick+1);
      const motif=Math.floor(hashUnit(p.id,w.tick,47)*4);
      const saying=p.needs.warmth<55?'Two backs make a warmer wall':
        ['A full pot wants company','Even the small fish feeds someone','A bent nail still holds','No roof keeps out a quarrel'][motif];
      const fancy=w.weather.kind==='rain'?'the sky is washing its hair':
        ['the moon sleeps under the hills','a feather at the door brings luck','the river remembers every face','the stars are sparks from a distant fire'][motif];
      const tale=form<0.33?invent(w,p,'saying',saying):
        form<0.67?invent(w,p,'fancy',fancy):
        invent(w,p,'name',voice&&p.taste?.areas.fish?'Minnow':voice&&p.taste?.areas.wood?'Twig':'Little Cloud');
      if((tale.form!=='name'||close)&&!options.some(t=>t.subject===tale.subject||t.form===tale.form&&t.origin===p.id&&t.form==='name'))offer('story','invented here',0.65+curious,{tale,key:tale.subject});
    }
  }
  return best;
}
