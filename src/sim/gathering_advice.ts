import { DAY } from './constants';
import { addEvent, addLog } from './events';
import { tellBelief } from './news';
import type { Ctx } from './optutil';
import { ageYears, stageOf } from './people';
import { runsRulesVersion } from './rulesversion';
import type { Belief, Person, Source, World } from './types';

let enabled = true;
export const gatheringAdviceOn = () => enabled;
export function setGatheringAdvice(on: boolean): void { enabled=on; }
export const hasGatheringAdvice = (w:World) => enabled && w.settings.dynamics==='rich' && runsRulesVersion(w,290);
const kinds = ['berry_bush','clay_pit','hay_meadow'] as const;
const nameOf = (kind: string) => kind==='berry_bush'?'berry bush':kind==='clay_pit'?'clay pit':'hay meadow';
export interface GatheringAdvice { source:number; teller:number; at:number; kind:typeof kinds[number] }

export function tellGatheringPlace(w:World,speaker:Person,listener:Person):boolean {
  if (!hasGatheringAdvice(w) || (speaker.cooldowns.gatheringAdvice??0)>w.tick ||
      (stageOf(w,speaker)!=='elder' && speaker.trade?.key!=='forage') ||
      ageYears(w,listener)>=ageYears(w,speaker) || listener.indoors!==speaker.indoors ||
      Math.hypot(listener.x-speaker.x,listener.y-speaker.y)>6 ||
      (listener.gatheringAdvice && w.tick-listener.gatheringAdvice.at<3*DAY)) return false;
  for (const kind of kinds) {
    const place=(speaker.bykind[kind]??[]).map(id=>speaker.beliefs[id]).find((b:Belief)=>
      b && b.src==='seen' && b.amount>=2 && w.tick-b.seen<=3*DAY &&
      (!listener.beliefs[b.id] || listener.beliefs[b.id].seen < b.seen-200));
    if (!place || !tellBelief(w,speaker,listener,place)) continue;
    listener.gatheringAdvice={source:place.id,teller:speaker.id,at:w.tick,kind};
    speaker.cooldowns.gatheringAdvice=w.tick+DAY;
    const line=speaker.name+' told '+listener.name+' where they had seen a productive '+nameOf(kind)+'.';
    addEvent(w,'social',line,[speaker.id,listener.id],speaker.x,speaker.y);
    addLog(w,listener,'social',line);
    return true;
  }
  return false;
}

export function weighGatheringAdvice(ctx:Ctx):void {
  const advice=ctx.p.gatheringAdvice;
  if (!advice || !hasGatheringAdvice(ctx.world) || ctx.world.tick-advice.at>=3*DAY) return;
  const teller=ctx.world.byId.get(advice.teller);
  const why=(teller?.ent==='person'?teller.name:'someone I spoke with')+' recommended this '+nameOf(advice.kind);
  for (const o of ctx.options) if (o.kind==='gather' && o.targetId===advice.source && o.make) {
    o.util+=6; o.parts.push([why,6]);
  }
}

export function checkGatheringPlace(w:World,p:Person,source:Source):void {
  const advice=p.gatheringAdvice;
  if (!hasGatheringAdvice(w) || !advice || source.id!==advice.source || w.tick-advice.at>=3*DAY) return;
  const who=w.byId.get(advice.teller);
  const line=p.name+' reached the '+nameOf(advice.kind)+' that '+(who?.ent==='person'?who.name:'their elder')+
    ' recommended and found '+(source.amount<1?'nothing left':source.amount<2?'little left':'enough to gather')+'.';
  addEvent(w,'social',line,[p.id,advice.teller],p.x,p.y);
  addLog(w,p,'work',line);
  delete p.gatheringAdvice;
}

export function validateGatheringAdvice(w:World):void {
  for (const p of w.persons) {
    const a=p.gatheringAdvice;
    if(a===undefined)continue;
    if(!a || w.settings.dynamics!=='rich' || !runsRulesVersion(w,290) || !kinds.includes(a.kind) ||
        !Number.isSafeInteger(a.teller) || a.teller<=0 || a.teller===p.id || !Number.isSafeInteger(a.source) ||
        a.source<=0 || !Number.isSafeInteger(a.at) || a.at<0 || a.at>w.tick) throw Error('Invalid gathering advice');
  }
}
