import {createHash} from 'node:crypto';
import {serializeWorld,deserializeWorld} from '../../src/app/save';
import {conservationReport} from '../../src/sim/economy';
import {createWorld} from '../../src/sim/factory';
import {currentWorldSettings} from '../../src/sim/profiles';
import {stepWorld} from '../../src/sim/world';
import type {World} from '../../src/sim/types';
import {v284State} from './v284ref';
const digest=(s:string)=>createHash('sha256').update(s).digest('hex');
export const V303_SEED='gen-2';
const make=(seed:string):World=>createWorld({...currentWorldSettings('normal',seed,{immigration:true}),rulesVersion:303});
export const V303_TICK=48000;
/** Rules 303 (meal danger: only a wolf calls off a meal). An ordinary Normal gen-2 (arrivals on), run to `tick`, saved there and continued 120 ticks; every shared meal is followed as the world runs, and how the breakfasts and the other meals ended is counted, with the meals called off because an animal came near counted apart. */
export function v303Continuation(tick:number){
 const w=make(V303_SEED);
 const seen=new Map<number,{breakfast:boolean;status:string;end?:string}>();
 while(w.tick<tick){stepWorld(w);for(const m of w.meals)seen.set(m.id,{breakfast:!!m.breakfast,status:m.status,end:m.end});}
 const count=(bf:boolean)=>{const ms=[...seen.values()].filter(m=>m.breakfast===bf);return {called:ms.length,done:ms.filter(m=>m.status==='done').length,cancelled:ms.filter(m=>m.status==='cancelled').length,animalNear:ms.filter(m=>m.status==='cancelled'&&m.end==='a wolf came near').length};};
 const raw=serializeWorld(w),copy=deserializeWorld(raw),state={...v284State(w),breakfasts:count(true),otherMeals:count(false),wolves:w.animals.filter(a=>a.type==='wolf').length};
 for(let i=0;i<120;i++){stepWorld(w);stepWorld(copy);}
 if(serializeWorld(w)!==serializeWorld(copy)||!conservationReport(w).ok)throw Error('Rules303 ordinary continuation failed');
 return {saved:digest(raw),continued:digest(serializeWorld(w)),tick:w.tick-120,arrivals:w.stats.arrivals??0,alive:w.persons.filter(p=>p.alive).length,...state};
}
