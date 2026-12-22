import { addLog } from './events';
import { DAY, CRITICAL } from './constants';
import { hasWellbeing, lift } from './mood';
import { adjustRel } from './relations';
import { hashUnit } from './rng';
import { sameSpace } from './habitation';
import { senseRadius } from './perception';
import { homeBuildingOf } from './households';
import { stageOf } from './people';
import type { Activity, Conversation, Person, Tool, World } from './types';
import { enjoyedMemory } from './remembered_meal';

type Receipt = { at:number; from:number; to:number; id:number; affinity:number };
type ObjectMemory = { id:number; maker?:number; giftTo?:number; score:number; use?:number; uses:number };
type Night = { id:number; since:number; at:number; count:number; points:number; away:number };
export interface Wellbeing {
  objects:ObjectMemory[];
  receipts:Receipt[];
  nights?:Night;
  first?:Tool['kind'][];
  contacts?:{id:number;at:number}[];
  sow?:{id:number;at:number}[];
  poor?:number;
  sleep?:{act:number; bed:number; warm:number; bad:number; sheltered:number; night:number};
  danger?:number;
  lastHunger?:number;
  scarcity?:number;
  lastThirst?:number;
  lastCold?:number;
}
const memory=(p:Person):Wellbeing=>p.wellbeing??={objects:[],receipts:[]};

export function sees(w:World,p:Person,q:Person,range=2) {
  if (!p.alive || !q.alive || p===q || p.pose==='sleep' || !sameSpace(w,p,q)) return false;
  const dx=q.x-p.x,dy=q.y-p.y;
  if (Math.hypot(dx,dy)>Math.min(range,senseRadius(w,p))) return false;
  if (!p.indoors) for(let i=1;i<24;i++)
    if(w.solid[Math.floor(p.y+dy*i/24)*w.W+Math.floor(p.x+dx*i/24)]) return false;
  return true;
}

function object(p:Person,t:Tool,points:number) {
  const m=memory(p);
  let o=m.objects.find(x=>x.id===t.id);
  if (!o) {
    if(m.objects.length===5) {
      const low=m.objects.reduce((a,b)=>a.score<=b.score?a:b);
      if(low.score>points) return;
      m.objects.splice(m.objects.indexOf(low),1);
    }
    o={id:t.id,score:0,uses:0};
    m.objects.push(o);
  }
  o.score=Math.min(100,o.score+points);
  return o;
}

// Knowledge of another maker requires watching this specific completion.
export function made(w:World,p:Person,t:Tool) {
  if(!hasWellbeing(w)||!p.alive||p.id!==t.maker||t.madeTick!==w.tick) return;
  const m=memory(p);
  const known=m.first??=[];
  const first=!known.includes(t.kind);
  if(first) known.push(t.kind);
  const own=object(p,t,first?30:15);
  if(own)own.maker=p.id;
  for(const q of w.persons) if(sees(w,q,p)){
    const o=object(q,t,0);
    if(o)o.maker=p.id;
    if(q.children.includes(p.id)&&first)
      lift(w,q,'bond','child',6,2*DAY,'Saw '+p.name+' finish making '+t.kind+'.');
  }
  return first;
}

export function personalGift(w:World,p:Person,q:Person,t:Tool) {
  if(!hasWellbeing(w)||t.holder!==q.id||t.loan||!sees(w,p,q))return;
  const o=object(p,t,0);
  if(o)o.giftTo=q.id;
  const r=q.relations[p.id];
  object(q,t,r?.kin==='partner'||q.parents.includes(p.id)||q.children.includes(p.id)?25:(r?.affinity??0)>=40?15:0);
}

export function used(w:World,p:Person,t:Tool) {
  if(!hasWellbeing(w)||!p.alive)return;
  const found=p.wellbeing?.objects.find(x=>x.id===t.id);
  if(found?.use!==undefined && w.tick-found.use<DAY)return;
  const o=found??object(p,t,5);
  if(!o){
    if(t.wear<15 && t.kind!=='toy')lift(w,p,'comfort','maintained',1,400,'Worked with a '+t.kind+' in good condition.',undefined,DAY);
    return;
  }
  if(found&&o.uses<4)o.score=Math.min(100,o.score+5);
  o.uses=Math.min(4,o.uses+1);
  o.use=w.tick;
  const index=Math.min(4,Math.floor(o.score/20));
  if(t.kind==='toy')return; // the existing play thought already accounts for enjoyment
  if(index)lift(w,p,'bond','valued',index,[0,600,800,1200,1200][index],'Used a '+t.kind+' that means a lot to me.',undefined,DAY);
  else if(t.wear<15)lift(w,p,'comfort','maintained',1,400,'Worked with a '+t.kind+' in good condition.',undefined,DAY);
}

export function repaired(w:World,p:Person,t:Tool) {
  if(!hasWellbeing(w))return;
  object(p,t,5);
  if(t.textile)t.freshlyMended=true;
  lift(w,p,'pride','repair',3,1200,'Mended a '+t.kind+'.','diligence',DAY);
}

export function dress(w:World,p:Person,t:Tool,wet:boolean){
  if(!hasWellbeing(w)||!t.textile||t.kind==='bedding'||t.kind==='blanket')return;
  const fresh=!t.wornOnce && t.wear===0 && !!t.maker;
  t.wornOnce=true;
  if(wet && t.textile.wet<.15)lift(w,p,'comfort','dry',3,800,'Changed out of wet clothes.',undefined,DAY);
  else if(fresh)lift(w,p,'comfort','new',4,DAY,'Put on new '+t.kind+'.');
  else if(t.freshlyMended)lift(w,p,'comfort','mended',2,1200,'Wore freshly mended '+t.kind+'.');
  delete t.freshlyMended;
}

export function sleepTick(w:World,p:Person,a:Activity){
  if(!hasWellbeing(w))return;
  const m=memory(p);
  if(m.sleep?.act!==a.id)m.sleep={act:a.id,bed:0,warm:0,bad:0,sheltered:0,night:0};
  const s=m.sleep;
  const bed=w.tools.find(t=>t.holder===p.id&&t.kind==='bedding'&&t.textile?.equipped);
  if(bed&&bed.wear<75&&bed.textile!.wet<.25)s.bed++;
  if(p.needs.warmth>=65)s.warm++;
  if(w.light<.45)s.night++;
  if(p.indoors&&p.indoors===homeBuildingOf(w,p)?.id)s.sheltered++;
  if(w.weather.rain>.35&&p.indoors&&p.needs.warmth>=65&&
     !w.tools.some(t=>t.holder===p.id&&t.textile?.equipped&&t.textile.wet>.15))s.bad++;
}

export function woke(w:World,p:Person,a:Activity){
  const m=p.wellbeing,s=m?.sleep;
  if(!hasWellbeing(w)||!s||!m||s.act!==a.id)return;
  delete m.sleep;
  if(a.progress<200||p.needs.energy-(a.data.energy0??100)<8)return;
  const bed=s.bed>=.8*a.progress,warm=s.warm>=.8*a.progress;
  if(bed)lift(w,p,'comfort','bed',warm?5:3,1200,warm?'Slept warmly on dry bedding.':'Rested on dry bedding.',undefined,DAY);
  if(s.bad>=100&&p.indoors&&p.needs.warmth>=65&&w.weather.rain>.35&&
     !w.tools.some(t=>t.holder===p.id&&t.textile?.equipped&&t.textile.wet>.15))
    lift(w,p,'comfort','rain',2,800,'Slept warm under cover in the rain.',undefined,DAY);
  if(s.night<100||s.sheltered<.8*a.progress||!p.indoors)return;
  const home=homeBuildingOf(w,p);
  if(!home||home.id!==p.indoors||home.condition<25)return;
  const old=m.nights?.id===home.id?m.nights:undefined;
  if(old&&w.tick-old.at<DAY*.65)return;
  const continuing=old&&w.tick-old.at<2*DAY?old:undefined;
  const since=continuing?.since??w.tick;
  const count=Math.min(4,(continuing?.count??0)+1);
  const points=(2+Number(bed)*2+Number(warm)*2+Number(home.condition>=75)*2+Number(w.tick-since>=3*DAY)*2)*count/4;
  m.nights={id:home.id,since,at:w.tick,count,points,away:0};
  settled(w,p,points);
}
function settled(w:World,p:Person,points:number){
  if(p.mood)p.mood.thoughts=p.mood.thoughts.filter(t=>t.kind!=='lift:home:settled');
  if(points>0)lift(w,p,'home','settled',points,2*DAY,'Feeling settled after sleeping at home.',undefined,0);
}

export function confirmedFood(w:World,p:Person,id:number,food:number) {
  const m=p.wellbeing;
  if(!hasWellbeing(w)||!m||m.scarcity===undefined||w.tick-m.scarcity>DAY||p.pose==='sleep'||
      p.needs.hunger<50||food<4||homeBuildingOf(w,p)?.id!==id)return;
  delete m.scarcity;
  lift(w,p,'relief','food',5,DAY,'Saw food stored at home after going hungry.','caution',2*DAY);
}

export function lostHome(w:World,p:Person,id:number){
  if(!hasWellbeing(w)||p.wellbeing?.nights?.id!==id)return;
  delete p.wellbeing.nights;
  settled(w,p,0);
}

export function wellbeingTick(w:World,p:Person){
  if(!hasWellbeing(w)||!p.alive||(w.tick+p.id)%30)return;
  const m=memory(p),n=p.needs;
  if(n.hunger<CRITICAL.hunger)m.scarcity=m.lastHunger=w.tick;
  if(n.thirst<CRITICAL.thirst)m.lastThirst=w.tick;
  if(n.warmth<20)m.lastCold=w.tick;
  if(n.safety<20)m.danger=w.tick;
  for(const [key,now,limit,why] of [
    ['lastHunger',n.hunger,50,'Had enough to eat after going hungry.'],
    ['lastThirst',n.thirst,50,'Quenched a serious thirst.'],
    ['lastCold',n.warmth,55,'Warm again after being cold.'],
    ['danger',n.safety,60,'Safe again after a scare.']
  ] as const){
    const at=m[key];
    if(at===undefined)continue;
    if(w.tick-at>DAY){delete m[key];continue}
    if(now<limit)continue;
    delete m[key];
    const safe=key==='danger',cold=key==='lastCold';
    lift(w,p,cold?'comfort':'relief',cold||safe?key:'shortage',safe?4:3,safe?1200:600,why,'caution',2*DAY);
  }
  const h=m.nights;
  if(!h)return;
  const away=Math.floor((w.tick-h.at)/DAY);
  if(p.indoors===h.id){
    const b=w.byId.get(h.id);
    if(b?.ent!=='building'||b.condition<25){delete m.nights;settled(w,p,0);return}
  }
  if(away>=5){delete m.nights;settled(w,p,0)}
  else if(away>=2&&away!==h.away){h.away=away;settled(w,p,h.points*(5-away)/4)}
}

function support(w:World,p:Person,q:Person,helped=false){
  const m=memory(p);
  const contacts=(m.contacts??[]).filter(x=>w.tick-x.at<3*DAY);
  m.contacts=[...contacts,{id:q.id,at:w.tick}].slice(-8);
  if(helped)lift(w,p,'bond','helped',2,3*DAY,'Someone came through for me.');
  else if((p.relations[q.id]?.affinity??0)>=40)
    lift(w,p,'bond','close',2,3*DAY,'Spent time with someone close.');
  if(contacts.some(x=>x.id!==q.id) && contacts.some(x=>x.id===q.id))
    lift(w,p,'bond','circle',2,3*DAY,'I have people around me.');
}

export function usefulGift(w:World,p:Person,q:Person){
  if(!hasWellbeing(w)||!sees(w,p,q,3))return;
  lift(w,p,'bond','giving',3,1200,'Helped '+q.name+' with needed supplies.','generosity',DAY);
  support(w,q,p,true);
}

function critical(p:Person){
  return (Object.keys(CRITICAL) as (keyof typeof CRITICAL)[]).some(k=>k!=='social'&&p.needs[k]<CRITICAL[k]);
}
export function compliment(w:World,c:Conversation,p:Person,q:Person) {
  if(!hasWellbeing(w)||c.purpose!=='chat'||c.data.sour||!sees(w,p,q)||q.pose==='sleep'||critical(p)||critical(q))return false;
  const r=p.relations[q.id],back=q.relations[p.id];
  if(!r||!back||[r,back].some(x=>x.avoidUntil>w.tick||x.affinity<0||x.grievance))return false;
  const seen=p.seen.find(x=>x.id===q.id);
  const possible=[];
  for(const o of p.wellbeing?.objects??[]){
    const t=w.tools.find(t=>t.id===o.id);
    if(!t||t.wear>=75)continue;
    const crafted=o.maker===q.id && t.maker===q.id;
    const possession=o.giftTo===q.id&&!t.loan&&t.holder===q.id&&t.ownerHh===q.hhId;
    if(!crafted&&!possession)continue;
    const holding=t.holder===q.id&&seen?.carrying?.includes(t.kind)&&q.inv[t.kind]===1;
    const benefit=o.use!==undefined && w.tick-o.use<=DAY;
    if(!holding&&!(t.holder===p.id&&benefit))continue;
    possible.push({t,crafted,benefit});
  }
  const pick=possible.sort((a,b)=>Number(b.benefit)-Number(a.benefit)||Number(b.crafted)-Number(a.crafted)||a.t.id-b.t.id)[0];
  if(!pick)return false;
  const {t,crafted,benefit}=pick;
  const prior=(x:Person)=>(x.wellbeing?.receipts??[]).filter(a=>w.tick-a.at<6*DAY);
  const a=prior(p), b=prior(q);
  const daily=b.filter(x=>x.to===q.id&&w.tick-x.at<DAY);
  if(a.filter(x=>x.from===p.id&&w.tick-x.at<DAY).length>=2||daily.length>=2)return false;
  const pair=a.filter(x=>x.from===q.id||x.to===q.id);
  if(pair.some(x=>w.tick-x.at<(x.from===q.id?DAY:x.id===t.id?6*DAY:2*DAY)))return false;
  const interest=p.occupation?.title==='Toolsmith'||p.occupation?.title==='Craftworker';
  const odds=8+(p.traits.sociability>.75?6:p.traits.sociability<.25?-3:0)+(interest?5:0)+
    (crafted?8:0)+(benefit?8:0)+(r.affinity>25?4:0)+((p.mood?.level??0)<-35?-5:0);
  if(hashUnit(c.id,p.id,326)*100>=Math.min(30,Math.max(0,odds)))return false;
  const multiplier=back.kin==='partner'||back.affinity>=60?1.2:back.affinity>=35?1.1:back.familiarity<2?.85:1;
  const points=(crafted?6:2)*multiplier*(daily.some(x=>x.id===t.id)?.5:1);
  const affinity=Math.max(0,Math.min(crafted?2:.5,2-pair.filter(x=>w.tick-x.at<3*DAY).reduce((s,x)=>s+x.affinity,0)));
  const receipt={from:p.id,to:q.id,id:t.id,at:w.tick,affinity};
  memory(p).receipts=[...a,receipt].slice(-24);
  memory(q).receipts=[...b,receipt].slice(-24);
  const note=p.name+' admired the '+t.kind+(crafted?' I made.':' they gave me.');
  adjustRel(q,p.id,w.tick,{aff:affinity,note});
  addLog(w,q,'social',note);
  addLog(w,p,'social','Complimented '+q.name+' on the '+t.kind+'.');
  lift(w,q,'recognition',crafted?'craft':'gift',points,crafted?3600:800,note,undefined,0,p.id);
  lift(w,p,'recognition','speaker',1,600,'Complimented '+q.name+' on the '+t.kind+'.');
  return true;
}

export function chat(w:World,c:Conversation,p:Person,q:Person,before:number,otherBefore:number) {
  if(!hasWellbeing(w)||c.purpose!=='chat'||c.data.sour||!sees(w,p,q,3)||q.pose==='sleep'||critical(p)||critical(q))return;
  const elapsed=w.tick-c.start;
  if(elapsed<17)return;
  const scale=elapsed<50?.25:elapsed<100?.5:1;
  const praised=compliment(w,c,p,q);
  for(const [x,y,start] of [[p,q,before],[q,p,otherBefore]] as const){
    const r=x.relations[y.id];
    if(!r||r.affinity<0||r.affinity<=start||r.avoidUntil>w.tick||r.grievance)continue;
    support(w,x,y);
    if(praised)continue;
    const partner=x.partnerId===y.id&&w.light<.55;
    const child=x.children.includes(y.id);
    const friend=r.affinity>=35;
    if(start<60&&r.affinity>=60&&!r.kin)
      lift(w,x,'bond','friendship',6,2*DAY,'Grew close to '+y.name+'.',undefined,undefined,y.id);
    else if (enjoyedMemory(w, c, x, y))
      lift(w, x, 'bond', 'company', ((partner || child ? 4 : friend ? 3 : 2) + 1) * scale,
        child ? DAY : partner || friend ? 1200 : 600, 'Enjoyed remembering that meal with ' + y.name + '.', 'sociability', undefined, y.id);
    else lift(w,x,'bond','company',(partner||child?4:friend?3:2)*scale,child?DAY:partner||friend?1200:600,
      (partner?'A quiet evening with ':child?'Spent time with my child ':friend?'Enjoyed time with ':'A good chat with ')+y.name+'.','sociability',undefined,y.id);
  }
}

export function toyPlay(w:World,p:Person,t:Tool){
  if(!hasWellbeing(w)||t.holder!==p.id||stageOf(w,p)!=='child')return;
  used(w,p,t);
  const maker=w.byId.get(t.maker);
  if(maker?.ent!=='person'||t.prideWitnessed||!sees(w,maker,p,3)||
     !maker.wellbeing?.objects.some(o=>o.id===t.id&&o.maker===maker.id))return;
  t.prideWitnessed=true;
  lift(w,maker,'pride','toy',5,DAY,'Saw '+(maker.relations[p.id]?p.name:'a child')+' enjoying the toy I made.',
    undefined,undefined,maker.relations[p.id]?p.id:undefined);
}

export function sowed(w:World,p:Person,id:number){
  if(!hasWellbeing(w))return;
  const m=memory(p);
  m.sow=[...(m.sow??[]).filter(x=>x.id!==id),{id,at:w.tick}].slice(-12);
}

export function harvested(w:World,p:Person,id:number,sown:number,n:number){
  if(!hasWellbeing(w)||n<1)return;
  const m=memory(p);
  if(!m.sow?.some(x=>x.id===id&&x.at===sown))return;
  m.sow=m.sow.filter(x=>x.id!==id);
  if(n>=4&&m.poor!==undefined&&w.tick-m.poor<=12*DAY){
    delete m.poor;
    lift(w,p,'relief','crop',6,2*DAY,'A good harvest after a poor one.');
  }else{
    if(n===1)m.poor=w.tick;
    lift(w,p,'pride','harvest',4,DAY,'Harvested grain I planted.','diligence');
  }
}

export function validateWellbeing(w:World) {
  const enabled=hasWellbeing(w);
  for(const p of w.persons){
    const m=p.wellbeing;
    if(m===undefined)continue;
    const valid=(id:number)=>Number.isSafeInteger(id)&&id>0&&id<w.nextId;
    const time=(n:number)=>Number.isSafeInteger(n)&&n>=0&&n<=w.tick;
    const history=(a:{id:number;at:number}[]|undefined,max:number)=>a===undefined||
      Array.isArray(a)&&a.length<=max&&a.every(x=>valid(x.id)&&time(x.at));
    const s=m?.sleep;
    if(!enabled||!m||!history(m.sow,12)||!history(m.contacts,8)||
        [m.lastCold,m.danger,m.lastHunger,m.lastThirst,m.poor,m.scarcity].some(t=>t!==undefined&&!time(t))||
        s&&(!Number.isSafeInteger(s.act)||[s.bed,s.warm,s.bad,s.sheltered,s.night].some(x=>!Number.isSafeInteger(x)||x<0))||
        !Array.isArray(m.objects)||m.objects.length>5||
        new Set(m.objects.map(o=>o.id)).size!==m.objects.length||
        m.objects.some(o=>!valid(o.id)||o.maker!==undefined&&!valid(o.maker)||o.giftTo!==undefined&&!valid(o.giftTo)||!Number.isInteger(o.score)||o.score<0||o.score>100||
          !Number.isInteger(o.uses)||o.uses<0||o.uses>4||o.use!==undefined&&!time(o.use))||
        !Array.isArray(m.receipts)||m.receipts.length>24||
        m.receipts.some(r=>!time(r.at)||!valid(r.id)||!valid(r.from)||!valid(r.to)||r.from===r.to||
          ![r.from,r.to].includes(p.id)||!Number.isFinite(r.affinity)||r.affinity<0||r.affinity>2)||
        m.first!==undefined&&(!Array.isArray(m.first)||m.first.length>17||new Set(m.first).size!==m.first.length)||
        m.nights&&(!valid(m.nights.id)||!time(m.nights.at)||!time(m.nights.since)||m.nights.since>m.nights.at||
          ![1,2,3,4].includes(m.nights.count)||![0,2,3,4].includes(m.nights.away)||
          !Number.isFinite(m.nights.points)||m.nights.points>10||m.nights.points<0))
      throw Error('Invalid wellbeing history');
  }
}

