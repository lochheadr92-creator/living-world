import {createHash} from 'node:crypto';
import {serializeWorld,deserializeWorld} from '../../src/app/save';
import {conservationReport} from '../../src/sim/economy';
import {createWorld} from '../../src/sim/factory';
import {currentWorldSettings} from '../../src/sim/profiles';
import {stepWorld} from '../../src/sim/world';
import type {World} from '../../src/sim/types';
import {v284State} from './v284ref';
const digest=(s:string)=>createHash('sha256').update(s).digest('hex');
export const V304_SEED='gen-2';
const make=(seed:string):World=>createWorld({...currentWorldSettings('normal',seed,{immigration:true}),rulesVersion:304});
export const V304_TICK=48000;
/** Rules 304 (the next granary: grain is offered to the nearest granary not remembered as full). An ordinary Normal gen-2 (arrivals on), run to `tick`, saved there and continued 120 ticks; the counts are of the saved world (everything the rules 303 pin counted, and the granaries, the grain in them) and the refused granary deposits are counted from the activities as the world runs (a read-only hook; it is not saved or hashed). */
export function v304Continuation(tick:number){
 const w=make(V304_SEED);
 const seen=new Map<number,{breakfast:boolean;status:string;end?:string}>();
 let granaryRefused=0;
 w.hooks={onActivityEnd:(_p,act,outcome,detail)=>{if(outcome=='failed'&&act.kind==='deposit'&&detail==='no room'&&w.byId.get(act.targetId)?.ent==='building'&&(w.byId.get(act.targetId) as {type?:string}).type==='granary')granaryRefused++;}};
 while(w.tick<tick){stepWorld(w);for(const m of w.meals)seen.set(m.id,{breakfast:!!m.breakfast,status:m.status,end:m.end});}
 const count=(bf:boolean)=>{const ms=[...seen.values()].filter(m=>m.breakfast===bf);return {called:ms.length,done:ms.filter(m=>m.status==='done').length,cancelled:ms.filter(m=>m.status==='cancelled').length,animalNear:ms.filter(m=>m.status==='cancelled'&&m.end==='a wolf came near').length};};
 const raw=serializeWorld(w),copy=deserializeWorld(raw),state={...v284State(w),breakfasts:count(true),otherMeals:count(false),wolves:w.animals.filter(a=>a.type==='wolf').length,granaries:w.buildings.filter(x=>x.type==='granary').length,granaryGrain:w.buildings.filter(x=>x.type==='granary').reduce((n,x)=>n+(x.store.items.grain??0),0),granaryRefused};
 for(let i=0;i<120;i++){stepWorld(w);stepWorld(copy);}
 if(serializeWorld(w)!==serializeWorld(copy)||!conservationReport(w).ok)throw Error('Rules304 ordinary continuation failed');
 return {saved:digest(raw),continued:digest(serializeWorld(w)),tick:w.tick-120,arrivals:w.stats.arrivals??0,alive:w.persons.filter(p=>p.alive).length,...state};
}
