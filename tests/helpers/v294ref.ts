import {createHash} from 'node:crypto';
import {serializeWorld,deserializeWorld} from '../../src/app/save';
import {conservationReport} from '../../src/sim/economy';
import {createWorld} from '../../src/sim/factory';
import {currentWorldSettings} from '../../src/sim/profiles';
import {stepWorld} from '../../src/sim/world';
import type {World} from '../../src/sim/types';
import {v284State} from './v284ref';
const digest=(s:string)=>createHash('sha256').update(s).digest('hex');
export const V294_SEED='gen-2';
const make=(seed:string):World=>createWorld({...currentWorldSettings('normal',seed,{immigration:true}),rulesVersion:294});
export const V294_TICK=48000;
/** Rules 294 (mending a worn object). An ordinary Normal gen-2 (arrivals on), run to `tick`, saved there and continued 120 ticks; the counts are of the saved world. */
export function v294Continuation(tick:number){
 const w=make(V294_SEED);
 while(w.tick<tick)stepWorld(w);
 const raw=serializeWorld(w),copy=deserializeWorld(raw),state={...v284State(w), rememberedKindness:w.persons.filter(p=>p.kindness).length, breakfasts:w.meals.filter(m=>m.breakfast).length, gatheringAdvice:w.persons.filter(p=>p.gatheringAdvice).length, guestBeds:w.persons.filter(p=>p.lodging).length, foodLoans:w.persons.filter(p=>p.foodLoan).length, householdLoans:w.tools.filter(t=>t.loan?.home).length, livestockHousing:w.buildings.filter(b=>b.type==='barn'||b.type==='paddock'||b.type==='chicken_cage').length+w.sites.filter(s=>s.type==='barn'||s.type==='paddock'||s.type==='chicken_cage').length, keptAnimals:w.animals.filter(a=>a.sheep?.hhId).length, housedAnimals:w.animals.filter(a=>a.sheep?.housing).length, mendedTools:w.tools.filter(t=>t.mended).length, toolsAtMender:w.tools.filter(t=>t.mending).length, mendMemories:w.persons.reduce((n,p)=>n+Object.values(p.relations).filter(r=>r.mend).length,0), housingWater:w.buildings.filter(b=>b.type==='barn'||b.type==='paddock'||b.type==='chicken_cage').reduce((n,b)=>n+(b.store.items.water??0),0)};
 for(let i=0;i<120;i++){stepWorld(w);stepWorld(copy);}
 if(serializeWorld(w)!==serializeWorld(copy)||!conservationReport(w).ok)throw Error('Rules294 ordinary continuation failed');
 return {saved:digest(raw),continued:digest(serializeWorld(w)),tick:w.tick-120,arrivals:w.stats.arrivals??0,alive:w.persons.filter(p=>p.alive).length,...state};
}
