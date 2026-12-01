import {createHash} from 'node:crypto';
import {serializeWorld,deserializeWorld} from '../../src/app/save';
import {conservationReport} from '../../src/sim/economy';
import {createWorld} from '../../src/sim/factory';
import {currentWorldSettings} from '../../src/sim/profiles';
import {isWalkable} from '../../src/sim/registry';
import {stepWorld} from '../../src/sim/world';
import type {World} from '../../src/sim/types';
import {v284State} from './v284ref';
const digest=(s:string)=>createHash('sha256').update(s).digest('hex');
export const V305_SEED='gen-2';
const make=(seed:string):World=>createWorld({...currentWorldSettings('normal',seed,{immigration:true}),rulesVersion:305});
export const V305_TICK=48000;
/** Rules 305 (a sapling never takes root in a doorway, nor where it would shut ground in). An ordinary Normal gen-2 (arrivals on), run to `tick`, saved there and continued 120 ticks; every 50 ticks the door tile of every standing building is looked at, and the doors found blocked and the people indoors behind one are counted, with the trees and the saplings standing at the save. */
export function v305Continuation(tick:number){
 const w=make(V305_SEED);
 const blocked=new Set<number>();let shutIn=0;
 while(w.tick<tick){stepWorld(w);if(w.tick%50===0)for(const b of w.buildings)if(!isWalkable(w,b.doorX,b.doorY)){blocked.add(b.id);shutIn+=w.persons.filter(p=>p.alive&&p.indoors===b.id).length;}}
 const raw=serializeWorld(w),copy=deserializeWorld(raw),state={...v284State(w),trees:w.stats.trees??0,saplings:w.sources.filter(s=>s.type==='tree'&&s.growth<1).length,buildings:w.buildings.length,doorsEverBlocked:blocked.size,shutInSamples:shutIn};
 for(let i=0;i<120;i++){stepWorld(w);stepWorld(copy);}
 if(serializeWorld(w)!==serializeWorld(copy)||!conservationReport(w).ok)throw Error('Rules305 ordinary continuation failed');
 return {saved:digest(raw),continued:digest(serializeWorld(w)),tick:w.tick-120,arrivals:w.stats.arrivals??0,alive:w.persons.filter(p=>p.alive).length,...state};
}
