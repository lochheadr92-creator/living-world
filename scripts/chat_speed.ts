// Short, interleaved, observer-free comparison. One process per seed.
import {createWorld} from '../src/sim/factory';
import {currentWorldSettings} from '../src/sim/profiles';
import {stepWorld} from '../src/sim/world';
import {serializeWorld,deserializeWorld} from '../src/app/save';
import {DAY} from '../src/sim/constants';
import {configureChat,PARTS} from '../src/sim/conversation_rules';
import {nudgeWorld} from './lab/nudge';

const seed=Number(process.argv[2]);
const settings=currentWorldSettings(seed>10?'large':'normal','gen-'+seed,{immigration:true});
const arms=['off','nudge','on'].map(arm=>{
  const w=createWorld(settings);
  if(arm==='nudge')nudgeWorld(w,1);
  return {arm,w,ms:0};
});
const chunks=seed>10?10:30;
for(let j=0;j<chunks;j++){
  for(let i=0;i<3;i++){
    const a=arms[(seed+j+i)%3],restore=configureChat(a.arm==='on'?PARTS:[]);
    try{
      const start=performance.now();
      for(let tick=0;tick<DAY/10;tick++)stepWorld(a.w);
      a.ms+=performance.now()-start;
    }finally{restore();}
  }
}
console.log(JSON.stringify(arms.map(({arm,w,ms})=>{
  const save=serializeWorld(w,6);
  return {seed,arm,ms,ticks:w.tick,bytes:Buffer.byteLength(save),roundtrip:serializeWorld(deserializeWorld(save),6)===save};
})));
