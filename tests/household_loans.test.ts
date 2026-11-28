import { expect, it } from 'vitest';
import { addPerson, building, done, give, learn, stage } from './helpers/kit';
import { checkCommitments, createRequest, evaluateRequest } from '../src/sim/social';
import { newActivity, startActivity } from '../src/sim/activities';
import { stepWorld } from '../src/sim/world';
import { generateOptions } from '../src/sim/decision';
import { perceive } from '../src/sim/perception';
import { makeCtx } from '../src/sim/optutil';
import { loanStoreOptions } from '../src/sim/household_loans';
import { rememberKindness } from '../src/sim/kindness';
import { DAY } from '../src/sim/constants';
import { relOf } from '../src/sim/relations';
import { returnLoan, wearTool } from '../src/sim/tools';
import { retaggableCount, toolReport } from '../src/sim/toolreg';
import { conservationReport } from '../src/sim/economy';
import { deserializeWorld, serializeWorld } from '../src/app/save';
import { setExternalController } from '../src/sim/external';
import type { Person } from '../src/sim/types';

it('keeps the borrower responsible while a housemate uses and stores the exact loaned hammer', () => {
  const s = stage('lend'), w = s.w;
  w.settings.dynamics = 'rich';
  w.settings.rulesVersion = 287;
  const lender = addPerson(s,'Lena',44,26,{traits:{generosity:1},inv:{fruit:5}});
  const borrower = addPerson(s,'Bo',46,26,{inv:{fruit:5}});
  const sister = addPerson(s,'Bea',46,27,{hh:borrower.hhId, inv:{fruit:5}});
  const home = building(s,'hut',44,23,borrower.hhId);
  w.households.find(h=>h.id===borrower.hhId)!.homeId=home.id;
  const hammer = give(w,lender,'hammer');
  done(s);
  for(const p of [lender,borrower,sister])learn(w,p,home);
  for(const [a,b] of [[lender,borrower],[borrower,lender]]){
    const r = relOf(a,b.id); r.affinity=80; r.trust=80;
  }
  rememberKindness(w,lender,borrower,'fetch home');
  w.tick += 2 * DAY;
  const restore = setExternalController({controls:()=>true,choose:()=>({kind:'defer'})});
  try {
    const ask = newActivity(w,borrower,{kind:'socialize',label:'Ask for the hammer',goal:'to build',targetId:lender.id,
      targetType:'person',tx:lender.x,ty:lender.y,spotX:lender.x+1.3,spotY:lender.y,utility:100,minCommit:400,maxTicks:600,
      data:{purpose:'request',conv:{reqKind:'tool',toolKind:'hammer',item:'hammer',amount:1,purpose:'to build'}}});
    startActivity(w,borrower,ask);
    for(let i=0;i<650 && borrower.activity;i++)stepWorld(w);
    expect(hammer.loan).toMatchObject({borrower:borrower.id,lender:lender.id,home:home.id});
    expect(lender.kindness).toBeUndefined();
    expect(w.events.some(e=>e.text.includes('lent Bo a hammer to thank them'))).toBe(true);
    const promise = borrower.commitments.find(c=>c.toolId===hammer.id)!;
    function move(p:Person,kind:'deposit'|'withdraw', wants=false) {
      const ctx = makeCtx(w,p,true,true);
      if(wants)ctx.toolWanted={kind:'hammer',for:'building'};
      loanStoreOptions(ctx);
      const o=ctx.options.find(o=>o.kind===kind);
      expect(o).toBeDefined();
      startActivity(w,p,o!.make!()!);
      for(let i=0;i<700&&p.activity;i++)stepWorld(w);
      expect(toolReport(w).ok).toBe(true);
    }
    move(borrower,'deposit');
    expect(hammer.holder).toBe(home.id);
    checkCommitments(w,borrower);
    expect(promise.status).toBe('active');
    expect(retaggableCount(w,'hammer',home.id,lender.id,hammer.id)).toBe(0);
    expect(deserializeWorld(serializeWorld(w)).tools.find(t=>t.id===hammer.id)?.loan).toEqual(hammer.loan);
    move(sister,'withdraw',true);
    wearTool(w,hammer,10);
    expect(hammer.wear).toBeGreaterThan(0);
    expect(returnLoan(w,hammer,sister,lender)).toBe(false);
    move(sister,'deposit');
    w.tick=hammer.loan!.due+1;
    move(borrower,'withdraw');
    perceive(w,borrower);
    const handback = generateOptions(w,borrower,true,true).options.find(o => o.key === 'give:'+lender.id+':return:'+hammer.id);
    expect(handback).toBeDefined();
    startActivity(w,borrower,handback!.make!()!);
    for(let i=0;i<700&&borrower.activity;i++)stepWorld(w);
    expect(hammer.loan).toBeNull();
    expect(promise.status).toBe('done');
    expect(hammer.holder).toBe(lender.id);
    const next=createRequest(w,borrower,lender,{kind:'tool',item:'hammer',amount:1,toolKind:'hammer',purpose:'to build'});
    expect(evaluateRequest(w,lender,borrower,next)).toEqual({kind:'decline',reason:'overdue_loan'});
    expect(w.events.some(e=>e.text.includes('Bo owes its return'))).toBe(true);
    expect(conservationReport(w).ok).toBe(true);
  } finally { restore(); }
});
