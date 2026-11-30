import {createHash} from 'node:crypto';
import {serializeWorld,deserializeWorld} from '../../src/app/save';
import {conservationReport} from '../../src/sim/economy';
import {createWorld} from '../../src/sim/factory';
import {currentWorldSettings} from '../../src/sim/profiles';
import {stepWorld} from '../../src/sim/world';
import type {World} from '../../src/sim/types';
import {v284State} from './v284ref';
const digest=(s:string)=>createHash('sha256').update(s).digest('hex');
export const V301_SEED='gen-2';
const make=(seed:string):World=>createWorld({...currentWorldSettings('normal',seed,{immigration:true}),rulesVersion:301});
export const V301_TICK=48000;
/** Rules 301 (refusal memory). An ordinary Normal gen-2 (arrivals on), run to `tick`, saved there and continued 120 ticks; the counts are of the saved world (everything the rules 298 pin counted, and the failure memories a person holds of a store found full and of a harvest that took nothing), and the deposits refused for want of room, the harvests that took nothing, and the memories written are counted from the activities as the world runs (a read-only hook; it is not saved or hashed). */
export function v301Continuation(tick:number){
 const w=make(V301_SEED);
 let depositRefused=0,harvestRefused=0;
 w.hooks={onActivityEnd:(_p,a,outcome,detail)=>{if(outcome!=='failed')return;if(a.kind==='deposit'&&detail==='no room')depositRefused++;else if(a.kind==='harvest'&&detail==='cannot carry any more')harvestRefused++;}};
 let last=0,culls=0,commonGifts=0,commonMeatGiven=0,choreAsked=0,choreAccepted=0,choreRefused=0,choreLapsed=0;
 while(w.tick<tick){
  stepWorld(w);
  for(let i=w.events.length-1;i>=0&&w.events[i].id>last;i--){
   const t=w.events[i].text;
   const gift=/ brought (\d+) portions? of meat from the household's cull to the /.exec(t);
   if(gift){commonGifts++;commonMeatGiven+=Number(gift[1]);}
   else if(t.includes(' culled a '))culls++;
   else if(t.includes(' to take over keeping the animals.'))choreAsked++;
   else if(t.includes(' took over keeping the animals from '))choreAccepted++;
   else if(t.includes(' would not take on keeping the animals from '))choreRefused++;
   else if(t.startsWith('Keeping the animals of the '))choreLapsed++;
  }
  last=w.events.length?w.events[w.events.length-1].id:last;
 }
 const raw=serializeWorld(w),copy=deserializeWorld(raw),state={...v284State(w), rememberedKindness:w.persons.filter(p=>p.kindness).length, breakfasts:w.meals.filter(m=>m.breakfast).length, gatheringAdvice:w.persons.filter(p=>p.gatheringAdvice).length, guestBeds:w.persons.filter(p=>p.lodging).length, foodLoans:w.persons.filter(p=>p.foodLoan).length, householdLoans:w.tools.filter(t=>t.loan?.home).length, livestockHousing:w.buildings.filter(b=>b.type==='barn'||b.type==='paddock'||b.type==='chicken_cage').length+w.sites.filter(s=>s.type==='barn'||s.type==='paddock'||s.type==='chicken_cage').length, keptAnimals:w.animals.filter(a=>a.sheep?.hhId).length, housedAnimals:w.animals.filter(a=>a.sheep?.housing).length, mendedTools:w.tools.filter(t=>t.mended).length, toolsAtMender:w.tools.filter(t=>t.mending).length, mendMemories:w.persons.reduce((n,p)=>n+Object.values(p.relations).filter(r=>r.mend).length,0), craftMemories:w.persons.reduce((n,p)=>n+Object.values(p.relations).filter(r=>r.craftSeen).length,0), housingWater:w.buildings.filter(b=>b.type==='barn'||b.type==='paddock'||b.type==='chicken_cage').reduce((n,b)=>n+(b.store.items.water??0),0), housingFeed:w.buildings.filter(b=>b.type==='barn'||b.type==='paddock'||b.type==='chicken_cage').reduce((n,b)=>n+(b.store.items.grain??0)+(b.store.items.hay??0)+(b.store.items.stock_feed??0)/2,0), pairsHoused:w.buildings.filter(b=>b.type==='barn'||b.type==='paddock').reduce((n,b)=>n+(['sheep','pig','goat','cow'] as const).filter(k=>(['f','m'] as const).every(x=>w.animals.some(a=>a.type===k&&a.sheep?.housing===b.id&&a.sheep.sex===x))).length,0), culls, commonGifts, commonMeatGiven, commonMeat:w.buildings.filter(b=>b.hhId===0&&(b.type==='hall'||b.type==='storehouse')).reduce((n,b)=>n+(b.store.items.meat??0)+(b.store.items.pork??0),0), culledBodies:w.piles.filter(b=>b.carcass?.cull).length, cullMeatCarried:w.persons.reduce((n,p)=>n+(p.culled?.n??0),0), rememberedAnimalAges:w.persons.reduce((n,p)=>n+Object.values(p.beliefs).filter(b=>b.sheep?.born!==undefined).length,0), choreRecords:w.households.filter(h=>h.chore).length, choreRefusalMemories:w.persons.reduce((n,p)=>n+Object.values(p.relations).filter(r=>r.choreAsk).length,0), choreAsked, choreAccepted, choreRefused, choreLapsed, depositRefused, harvestRefused, fullStoreMemories:w.persons.reduce((n,p)=>n+Object.keys(p.failures).filter(k=>Number(k)<=-10000000).length,0), harvestRoomMemories:w.persons.filter(p=>p.failures[-2001]).length};
 for(let i=0;i<120;i++){stepWorld(w);stepWorld(copy);}
 if(serializeWorld(w)!==serializeWorld(copy)||!conservationReport(w).ok)throw Error('Rules301 ordinary continuation failed');
 return {saved:digest(raw),continued:digest(serializeWorld(w)),tick:w.tick-120,arrivals:w.stats.arrivals??0,alive:w.persons.filter(p=>p.alive).length,...state};
}
