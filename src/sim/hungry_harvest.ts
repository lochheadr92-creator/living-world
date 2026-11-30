// Ripe personally known household grain can answer hunger; growing it remains discretionary work.
import {runsRulesVersion} from './rulesversion';
import {WORK} from './constants';
import {invRoom} from './economy';
import {noteFailure,recentFailure} from './knowledge';
import {newActivity} from './activities';
import {Scorer,addOption,addBlocked,beliefsByKind,eta,pen,spotNear,dangerAt} from './optutil';
import type {Ctx} from './optutil';
import type {Person,World} from './types';
let enabled=true;
let capacity=true;
export const harvestCapacityOn=()=>capacity;
export function setHarvestCapacity(on:boolean):void{capacity=on;}
/** Discretionary harvest may take seed alone; block only when neither output fits. */
export const harvestPackFull=(ctx:Ctx)=>capacity&&ctx.world.settings.dynamics==='rich'&&runsRulesVersion(ctx.world,118)&&invRoom(ctx.world,ctx.p,'grain')<1&&invRoom(ctx.world,ctx.p,'seeds')<1;
/**
 * Rules 301 (refusal memory, part crop). A discretionary harvest takes grain and seed, but `harvestPlot` takes nothing when the pack has no room for grain and the plot has no seed left, and the handler then ends "cannot carry any more" (act_farm.ts). The plot belief carries the grain stock only (knowledge.ts: `b.amount`), no seed stock, so the offer cannot be matched to the handler from what the person believes; what they do know is that the harvest they just made took nothing. That is kept on one fixed personal key, not on a plot (they try the next plot, not the same one), and clears itself the moment the pack has room for grain.
 * -2000 is breaking new ground (options_work.ts); no other fixed key is -2001.
 */
let room=true;
export const harvestRoomOn=()=>room;
export function setHarvestRoom(on:boolean):void{room=on;}
export const hasHarvestRoom=(w:World)=>room&&w.settings.dynamics==='rich'&&runsRulesVersion(w,301);
export const HARVEST_ROOM_KEY=-2001,HARVEST_ROOM_MEMORY=400;
/** The harvest ended failed with the handler's own refusal: remember it. */
export function noteHarvestRoom(world:World,p:Person,detail:string):void{if(hasHarvestRoom(world)&&detail==='cannot carry any more')noteFailure(world,p,HARVEST_ROOM_KEY,detail);}
/** No discretionary harvest while the last one took nothing for want of room and the pack still cannot take a grain. */
export const harvestRoomBlocked=(ctx:Ctx)=>hasHarvestRoom(ctx.world)&&invRoom(ctx.world,ctx.p,'grain')<1&&!!recentFailure(ctx.world,ctx.p,HARVEST_ROOM_KEY,HARVEST_ROOM_MEMORY);
export const hungryHarvestOn=()=>enabled;
export function setHungryHarvest(on:boolean):void{enabled=on;}
export const hasHungryHarvest=(w:World)=>enabled&&w.settings.dynamics==='rich'&&runsRulesVersion(w,114);
/** Pure offering. Physical ownership, ripeness, claims and capacity are checked by the unchanged harvest handler. */
export function hungryHarvestOptions(ctx:Ctx):void{
 const {world,p,hh}=ctx;
 if(!hasHungryHarvest(world)||!hh||ctx.stage==='child'||ctx.drives.hunger<=30)return;
 for(const b of beliefsByKind(p,['plot'])){
  if(b.hh!==hh.id||b.state!=='ripe'||b.amount<1)continue;
  const fail=recentFailure(world,p,b.id,220);
  if(fail){addBlocked(ctx,'harvest','Harvest food from the ripe crop',b.id,`tried recently: ${fail.reason}`,'food');continue;}
  if(invRoom(world,p,'grain')<1){addBlocked(ctx,'harvest','Harvest food from the ripe crop',b.id,'no room to carry a grain from the crop','food');continue;}
  const walk=eta(ctx,b.x,b.y),work=Math.round(WORK.harvest/p.skills.farm),sc=new Scorer().add('hungry',ctx.drives.hunger).add('known ripe household grain',4).add('walking',-pen(walk));
  const danger=dangerAt(ctx,b.x,b.y);if(danger>0)sc.add('known danger near the crop',-26*danger);
  addOption(ctx,{kind:'harvest',label:'Harvest food from the ripe crop',goal:'to harvest grain to ease hunger',need:'hunger',util:sc.total,parts:sc.parts,eta:walk+work+10,key:`harvest:${b.id}`,targetId:b.id,tag:'food',
   make:()=>{const spot=spotNear(world,p,b);if(!spot)return null;return newActivity(world,p,{kind:'harvest',label:'Harvesting grain to eat',goal:'to harvest grain to ease hunger',need:'hunger',targetId:b.id,targetType:'plot',tx:b.x,ty:b.y,spotX:spot.x,spotY:spot.y,utility:sc.total,minCommit:60,maxTicks:700});}});
 }
}
