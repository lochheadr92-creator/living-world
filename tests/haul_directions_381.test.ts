import {expect,it} from 'vitest';
import {addPerson,stage,done,site} from './helpers/kit';
import {parseIntervention} from '../scripts/lab/lab';
import {observe} from '../src/sim/knowledge';
import {makeSource} from '../src/sim/sources';
import {createRequest,updateConversations} from '../src/sim/social';
import {conservationReport} from '../src/sim/economy';
import {serializeWorld,deserializeWorld} from '../src/app/save';
import {relOf} from '../src/sim/relations';
import type {Conversation} from '../src/sim/types';

function agree(mode='ordinary',rulesVersion=381) {
  const s=stage('carry-stone');
  s.w.settings={...s.w.settings,dynamics:'rich',rulesVersion};
  const a=addPerson(s,'Finn',30,40,{age:33});
  const b=addPerson(s,'Delia',31,40,{age:39,hunger:92,thirst:92,energy:90,traits:{generosity:1}});
  const target=site(s,'hut',60,50,a.hhId,a.id);
  const rock=makeSource(s.w,'rock',34,42,6);
  const w=done(s);
  w.tick=2450;
  relOf(b,a.id).affinity=60;
  observe(w,b,rock);
  if(mode!=='unknown')observe(w,a,target);
  if(mode==='known')observe(w,b,target);
  const req=createRequest(w,a,b,{kind:'stone',item:'stone',amount:2,siteId:target.id,destId:target.id,destKind:'site'});
  const id=a.convId=b.convId=w.nextId++;
  w.conversations.push({id,a:a.id,b:b.id,start:w.tick,phase:2,nextAt:w.tick,end:0,purpose:'request',requestId:req.id,data:{}} as Conversation);
  w.tick++;
  updateConversations(w);
  expect(req.status).toBe('promised');
  expect(b.commitments.some(c=>c.requestId===req.id && c.kind==='haul')).toBe(true);
  expect(b.inv.stone??0).toBe(0);
  expect(conservationReport(w).ok).toBe(true);
  return {w,b,a,target,directions:b.beliefs[target.id]};
}

it('a real haul agreement carries the asker’s dated directions without moving stone',()=>{
  const {w,b,a,target,directions}=agree();
  expect(directions).toMatchObject({kind:'site',src:'told',from:a.id,seen:2450,learned:2451});
  expect(directions.need).not.toBe(a.beliefs[target.id].need);
  const back=deserializeWorld(serializeWorld(w,6));
  expect(back.persons.find(p=>p.id===b.id)?.beliefs[target.id]).toEqual(directions);
  expect(agree('unknown').directions).toBeUndefined();
  expect(agree('known').directions.src).toBe('seen');
  expect(agree('ordinary',380).directions).toBeUndefined();
});
it.each(['directions','generosity','personality','quiet'])('isolates the site explanation under %s removal',part=>{
  const restore=parseIntervention('rich-no-stage2-'+part).install!();
  try{expect(!!agree().directions).toBe(part==='quiet');}finally{restore();}
});
