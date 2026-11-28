import { DAY, TOOL_DEFS } from './constants';
import { relOf } from './relations';
import { runsRulesVersion } from './rulesversion';
import type { Person, Tool, World } from './types';

let enabled = true;
export const householdLoansOn = () => enabled;
export function setHouseholdLoans(on: boolean) { enabled = on; }
export const hasHouseholdLoans = (w: World) => enabled && w.settings.dynamics === 'rich' && runsRulesVersion(w,287);

export function rememberLateReturn(w: World, lender: Person, borrower: Person, tool: Tool): void {
  if (!hasHouseholdLoans(w) || !tool.loan || w.tick <= tool.loan.due) return;
  relOf(lender,borrower.id).lateTool = { at:w.tick, kind:tool.kind };
}

export function poorBorrower(w: World, lender: Person, borrower: Person): boolean {
  if (!hasHouseholdLoans(w)) return false;
  const late = lender.relations[borrower.id]?.lateTool;
  return !!late && w.tick - late.at < 7 * DAY ||
    w.tools.some(t => t.loan?.lender === lender.id && t.loan.borrower === borrower.id && w.tick > t.loan.due);
}


export function validateLoanHistory(w: World): void {
  const eligible = w.settings.dynamics === 'rich' && runsRulesVersion(w,287);
  for (const t of w.tools) {
    const loan = t.loan;
    if (loan?.home !== undefined && (!eligible || !Number.isSafeInteger(loan.home) || loan.home <= 0 ||
        !loan.lender || loan.lender === loan.borrower)) throw Error('Invalid household tool loan');
  }
  for (const p of w.persons) for (const r of Object.values(p.relations)) {
    const note = r.lateTool;
    if (note !== undefined && (!eligible || !note || !Number.isSafeInteger(note.at) ||
        note.at < 0 || note.at > w.tick || !Object.prototype.hasOwnProperty.call(TOOL_DEFS,note.kind))) throw Error('Invalid late tool return');
  }
}
