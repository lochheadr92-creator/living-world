import {createHash} from 'node:crypto';
import {serializeWorld,deserializeWorld} from '../../src/app/save';
import {conservationReport} from '../../src/sim/economy';
import {createWorld} from '../../src/sim/factory';
import {currentWorldSettings} from '../../src/sim/profiles';
import {stepWorld} from '../../src/sim/world';
import type {World} from '../../src/sim/types';
import {v284State} from './v284ref';
const digest=(s:string)=>createHash('sha256').update(s).digest('hex');
export const V302_SEED='gen-2';
const make=(seed:string):World=>createWorld({...currentWorldSettings('normal',seed,{immigration:true}),rulesVersion:302});
export const V302_TICK=48000;
/** Rules 302 (hide and seek is played, and games are spoken in order). An ordinary Normal gen-2 (arrivals on), run to `tick`, saved there and continued 120 ticks; the games of hide and seek played on foot, their rounds, what was hidden behind and how each round ended are counted from the conversations as the world runs, and the counts of the saved world are the queued lines that name whom they are for and the games under way. */
export function v302Continuation(tick:number){
 const w=make(V302_SEED);
 const games=new Map<number,{rounds:number;last:string}>(),behind:Record<string,number>={},found:Record<string,number>={};
 while(w.tick<tick){
  stepWorld(w);
  for(const c of w.conversations){
   const h=c.childhood?.hide;if(!h)continue;
   let g=games.get(c.id);if(!g){g={rounds:0,last:''};games.set(c.id,g);}
   if(h.round+1>g.rounds){g.rounds=h.round+1;behind[h.behind]=(behind[h.behind]??0)+1;g.last='';}
   if(h.found&&g.last!==h.round+h.found){g.last=h.round+h.found;found[h.found]=(found[h.found]??0)+1;}
  }
 }
 const sorted=(o:Record<string,number>)=>Object.fromEntries(Object.keys(o).sort().map(k=>[k,o[k]]));
 const raw=serializeWorld(w),copy=deserializeWorld(raw),state={...v284State(w), hideGamesOnFoot:games.size, hideRounds:[...games.values()].reduce((n,g)=>n+g.rounds,0), hidBehind:sorted(behind), roundsEnded:sorted(found), gamesUnderWay:w.conversations.filter(c=>c.childhood?.hide).length, queuedLinesNamed:w.delayed.filter(d=>d.to!==undefined).length, playedHideToday:w.persons.filter(p=>(p.cooldowns['game:hide']??0)>w.tick).length};
 for(let i=0;i<120;i++){stepWorld(w);stepWorld(copy);}
 if(serializeWorld(w)!==serializeWorld(copy)||!conservationReport(w).ok)throw Error('Rules302 ordinary continuation failed');
 return {saved:digest(raw),continued:digest(serializeWorld(w)),tick:w.tick-120,arrivals:w.stats.arrivals??0,alive:w.persons.filter(p=>p.alive).length,...state};
}
