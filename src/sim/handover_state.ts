// Bounded personal agreement state. This module does not read another person's plans.
import type {HeardUndertaking} from './continuity_knowledge';
import type {Intention,Person,World} from './types';
import {runsRulesVersion} from './rulesversion';
export interface WorkHandover {
 id:number;from:number;to:number;cause:'incapacity'|'departure';work:HeardUndertaking;
 proposedAt:number;state:'proposed'|'accepted'|'declined'|'returned'|'finished'|'failed';
 answeredAt?:number;helperPlan?:number;endedAt?:number;reason:string;reportAt?:number;
}
let enabled=true;
export const workHandoverOn=()=>enabled;
export const setWorkHandover=(on:boolean):void=>{enabled=on;};
export const hasWorkHandover=(w:World)=>enabled&&w.settings.dynamics==='rich'&&runsRulesVersion(w,94);
/** Every agreement this person holds, in the order of their relations (the order of Object.values) and, within one, as kept. Always a fresh array. */
export function personalHandovers(p:Person):WorkHandover[]{
 const out:WorkHandover[]=[],rel=p.relations;
 for(const k of Object.keys(rel)){const hs=rel[k as unknown as number].handovers;if(hs)for(let i=0;i<hs.length;i++)out.push(hs[i]);}
 return out;
}
/** A person's accepted delegation prevents another private plan of the same kind until informed closure. */
export const handedOver=(p:Person,kind:Intention['kind'])=>personalHandovers(p).some(h=>h.from===p.id&&h.state==='accepted'&&h.work.kind===kind);
