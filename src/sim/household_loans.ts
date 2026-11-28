import { newActivity, standSpotFor } from './activities';
import { hasHouseholdLoans } from './loan_history';
import { addEvent, addLog } from './events';
import { addOption, Scorer, type Ctx } from './optutil';
import type { Person, Tool, World } from './types';

export function loanStoreOptions(ctx: Ctx): void {
  const {world,p,home} = ctx;
  if (!hasHouseholdLoans(world) || !home || ctx.criticals.length) return;
  for (const tool of world.tools) {
    const loan = tool.loan;
    if (!loan?.home || loan.home !== home.id) continue;
    const due = world.tick >= loan.due - 120;
    const wants = ctx.toolWanted?.kind === tool.kind;
    const deposit = tool.holder === p.id && !wants && (!due || loan.borrower !== p.id);
    const collect = tool.holder === home.id && (due ? loan.borrower === p.id : wants && !(p.inv[tool.kind] ?? 0));
    if (!deposit && !collect) continue;
    // A family member recognises the specific tool at the store. A distant family member
    // does not plan a collection from a live record they cannot see.
    if (collect && Math.hypot(p.x-home.x,p.y-home.y)>8 && loan.borrower !== p.id) continue;
    const spot = standSpotFor(world,p,home);
    if (!spot) continue;
    const kind = deposit ? 'deposit' : 'withdraw';
    const label = deposit ? 'Put the borrowed '+tool.kind+' away at home' :
      due ? 'Collect the borrowed '+tool.kind+' to return it' : 'Take the borrowed '+tool.kind+' for work';
    const priority = due ? 54 : wants ? 48 : 37;
    const score = new Scorer().add(label,priority);
    addOption(ctx,{kind,label,goal:label,need:null,util:score.total,parts:score.parts,eta:30,
      key:kind+':loan:'+tool.id,targetId:home.id,tag:'promise',
      make:()=>newActivity(world,p,{kind,label,goal:label,targetId:home.id,targetType:'building',
        tx:home.x,ty:home.y,spotX:spot.x,spotY:spot.y,utility:priority,minCommit:40,maxTicks:700,
        data:{items:{[tool.kind]:1},householdLoan:tool.id}})});
  }
}

export function noteLoanStorage(w: World,p: Person,t: Tool,deposit: boolean): void {
  const borrower = t.loan && w.byId.get(t.loan.borrower);
  if (borrower?.ent !== 'person') return;
  const lender = w.byId.get(t.loan!.lender);
  if (lender?.ent !== 'person') return;
  const line = p.name + (deposit ? ' stored ' : ' collected ') + lender.name + '’s ' + t.kind +
    (deposit ? ' at home. ' : ' from home. ') + borrower.name + ' owes its return.';
  addLog(w,p,'work',line);
  addEvent(w,'work',line,[p.id,borrower.id,lender.id].filter((v,i,a)=>a.indexOf(v)===i),p.x,p.y);
}
