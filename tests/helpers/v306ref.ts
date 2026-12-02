import {createHash} from 'node:crypto';
import {serializeWorld,deserializeWorld} from '../../src/app/save';
import {conservationReport} from '../../src/sim/economy';
import {createWorld} from '../../src/sim/factory';
import {currentWorldSettings} from '../../src/sim/profiles';
import {stepWorld} from '../../src/sim/world';
import type {World} from '../../src/sim/types';
import {v284State} from './v284ref';
const digest=(s:string)=>createHash('sha256').update(s).digest('hex');
export const V306_SEED='gen-2';
const make=(seed:string):World=>createWorld({...currentWorldSettings('normal',seed,{immigration:true}),rulesVersion:306});
export const V306_TICK=48000;
/** Rules 306 (nobody is asked to be with a woman whose child has already come). An ordinary Normal gen-2 (arrivals on), run to `tick`, saved there and continued 120 ticks; every 10 ticks the living women are looked at, and the number of birth ask records held with no child expected is summed (it is 0 from rules 306), with the asks to attend a birth standing at the save. */
export function v306Continuation(tick:number){
 const w=make(V306_SEED);
 const stale=()=>w.persons.filter(p=>p.alive&&p.birthAsked!==undefined&&!(p.pregnantUntil>0)).length;
 let staleRecordSamples=0;
 while(w.tick<tick){stepWorld(w);if(w.tick%10===0)staleRecordSamples+=stale();}
 const raw=serializeWorld(w),copy=deserializeWorld(raw),state={...v284State(w),birthAsks:w.requests.filter(r=>r.kind==='attend_birth').length,staleRecordSamples,staleRecordsAtSave:stale()};
 for(let i=0;i<120;i++){stepWorld(w);stepWorld(copy);}
 if(serializeWorld(w)!==serializeWorld(copy)||!conservationReport(w).ok)throw Error('Rules306 ordinary continuation failed');
 return {saved:digest(raw),continued:digest(serializeWorld(w)),tick:w.tick-120,arrivals:w.stats.arrivals??0,alive:w.persons.filter(p=>p.alive).length,...state};
}
