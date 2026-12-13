import { createWorld } from '../src/sim/factory';
import { currentWorldSettings } from '../src/sim/profiles';
import { stepWorld } from '../src/sim/world';
import { serializeWorld, deserializeWorld } from '../src/app/save';
import { generateOptions } from '../src/sim/decision';
import { demandsOf } from '../src/sim/production';
import { batchWanted } from '../src/sim/batch_plan';
import { reviewIntentions } from '../src/sim/intent';
import { stageOf } from '../src/sim/people';
import { writeFileSync } from 'node:fs';
const w=createWorld({...currentWorldSettings('normal','forest',{immigration:false}),rulesVersion:322});
const rows:any[]=[];
while(w.tick<36000){
 stepWorld(w);
 if(w.tick%240!==0)continue;
 for(const p of w.persons){
  if(!p.alive||stageOf(w,p)!=='adult')continue;
  const ctx=generateOptions(w,p,true,true);
  if(!demandsOf(ctx).some(d=>d.item==='cart')||batchWanted(ctx)?.item!=='cart')continue;
  const copy=deserializeWorld(serializeWorld(w)),cp=copy.persons.find(x=>x.id===p.id)!;
  const cctx=generateOptions(copy,cp,true,true);
  const before=cp.intentions.filter(i=>i.status==='active').map(i=>({kind:i.kind,makes:i.makes,step:i.step}));
  const result=reviewIntentions(cctx);
  const after=cp.intentions.filter(i=>i.status==='active').map(i=>({kind:i.kind,makes:i.makes,step:i.step}));
  rows.push({tick:w.tick,name:p.name,id:p.id,hammer:(p.inv.hammer??0)>0,activeBefore:before,adopted:result?{kind:result.kind,makes:result.makes,step:result.step}:null,activeAfter:after,toolWanted:cctx.toolWanted??null});
 }
}
writeFileSync('autonomy_evidence/cart-adoption-probe-322-forest15.json',JSON.stringify({rules:322,seed:'forest',days:15,rows},null,2));
console.log(JSON.stringify({candidateSamples:rows.length,adoptedKinds:rows.reduce((a,r)=>{const k=r.adopted?.kind??'none';a[k]=(a[k]??0)+1;return a;},{}),withHammer:rows.filter(r=>r.hammer).length,examples:rows.slice(0,12)},null,2));
