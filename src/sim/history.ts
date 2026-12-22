import { FARM_FOODS } from './constants';
import {BUILD_DEF} from './constants';
import {careReturnHistory} from './care_handback';
import {carriesDecisionLedger} from './decision_ledger';
import {describeCancellation} from './request_cancellation';
import {describeExpectation} from './promise_expectations';
import {describeResolution} from './promise_outcomes';
import {describeCompletion} from './promise_knowledge';
import { describeUnfinished } from './succession';
import {describeHelperTask} from './helper_learning';
import { deceasedById } from './historical_index';
import { supperHistory } from './household_practices';
import { choreLines } from './chore_handover';
import { keeperAdviceLines } from './keeper_advice';
import { makeUpLines } from './make_up';
import { missingLines } from './found_missing';
import { factionHistory } from './political_alignment';
import { exchangeHistory, exchangeTownHistory } from './exchange_journeys';
import { economicHistory } from './settlement_economy';
import { mandate } from './civic_decision';
// Derived observer links only. No RNG, cached state, invented causes, or simulation mutations.
import type { World, Person, Items, WorldEvent } from './types';
import type { CivicProject } from './townships';
import { townshipOf } from './townships';
import { extentLine } from './township_extent';
import {describeAccounts} from './checked_accounts';
import { adoptionWaitLine } from './known_adoption';
import { describeLeavingHome } from './leaving_home';
import { namingRows } from './naming';
import { birthHelpRows } from './birth_help';
const name = (w: World, id: number) => w.persons.find(p => p.id === id)?.name ?? deceasedById(w,id)?.name ?? `person #${id}`;
const items = (i: Items) => Object.entries(i).map(([k,n]) => `${n} ${k}`).join(', ') || 'no materials';
export function projectHistory(w: World, q: CivicProject): string[] {
 const site = w.byId.get(q.siteId);
 const missing = site?.ent === 'site' ? Object.entries(site.required).map(([k,n]) => [k, Math.max(0, (n ?? 0) - ((site.delivered as Record<string,number>)[k] ?? 0) - ((site.used as Record<string,number>)[k] ?? 0))] as const).filter(([,n]) => n > 0).map(([k,n]) => `${n} ${k}`).join(', ') : '';
 const organiser = w.byId.get(q.organiserId);
 const coordinator=q.status==='active'?mandate(w,q):q.council?.coordinatorId;
 const supported = q.participants.filter(m => m.personId !== q.organiserId && m.status === 'supporting').length;
 return [
  `Shared ${q.type?BUILD_DEF[q.type].label:'storehouse'} #${q.siteId}: ${q.status}. ${q.council?'Proposed by':'Organiser'}: ${name(w, q.organiserId)}${!organiser || organiser.ent !== 'person' || !organiser.alive ? ' (no longer present; supporters may continue)' : ''}.`,
  `Proposed: ${q.reason}. Voluntary support: ${supported}.`,
  ...(q.council ? [`Coordinator: ${coordinator?name(w,coordinator):'none; insufficient or tied support'}. Construction requires two people and a clear lead in support.`,...q.council.candidates.map(c=>`${name(w,c.personId)} proposes to coordinate: ${c.reason}; ${q.participants.filter(m=>m.status==='supporting'&&m.supports===c.personId).length} supporting.`),...q.participants.flatMap(m=>(m.decisions??[]).map(d=>`${name(w,m.personId)} ${d.accepted?'supported':'refused'} ${name(w,d.candidateId)}: ${d.reason}${d.answerWhy?` (${d.answerWhy})`:''}.`))] : []),
  q.status === 'active' ? `Still needed: ${missing || 'materials supplied'}${site?.ent === 'site' ? `; ${Math.ceil(site.workTotal - site.work)} work` : '; site unavailable'}.` : `Outcome: ${q.outcome}.`,
  ...q.participants.map(m => `${name(w,m.personId)}: ${m.status} — ${m.reason}${m.answerWhy?` (${m.answerWhy})`:''}; supplied ${items(m.materials)}${m.salvaged?.length?` (${m.salvaged.join('; ')})`:''}; ${Math.floor(m.work)} work.`),
 ];
}
export function civicHistory(w: World, p: Person): { township: string; lines: string[] } {
 const t = townshipOf(w,p);
 if (!t) return { township: '', lines: [] };
 const households = w.households.filter(h => h.townshipId === t.id);
 const projects = (w.civicProjects ?? []).filter(q => q.townshipId === t.id);
 return { township: t.name, lines: [
  `${t.name}: ${households.length} households. Membership belongs to the household and does not change with walking.`,
  ...(t.origin?[`Founded by household #${t.origin.householdId} through relocation #${t.origin.relocationId}, from township #${t.origin.fromTownship}, after shelter #${t.origin.shelterId} was completed.`]:[]),
  ...extentLine(t.name,t.extent),
  ...economicHistory(w,t.id),
  ...exchangeHistory(w,p),
  ...exchangeTownHistory(w,t.id),
  ...factionHistory(w,t.id),
  ...projects.slice(-2).flatMap(q => projectHistory(w,q)),
  ...(p.civicOutcomes ?? []).slice(-3).map(m => `Personally witnessed ${name(w,m.organiserId)}'s project #${m.projectId} ${m.success ? 'complete' : 'fail'} at tick ${m.tick}; this informs willingness to support them again.${m.benefit ? ` Personally benefited: collected ${m.benefit.amount} ${m.benefit.item} at tick ${m.benefit.tick}; counted once for this project.` : ''}`),
  ...(projects.length ? [] : ['No shared project proposed yet.']),
 ] };
}
export function householdHistory(w: World, p: Person): string[] {
 const h = w.households.find(h => h.id === p.hhId);
 if (!h) return ['No current household record. Earlier cause unknown.'];
 const home = w.byId.get(h.homeId);
 const waiting = adoptionWaitLine(w, p);
 const founder = w.persons.find(q => q.leavingHome?.household === h.id);
 return [ founder ? `${h.name} household formed at tick ${h.formed}, when ${founder.name} left ${founder.sex==='f'?'her':'his'} parents' home.` : `${h.name} household formed at tick ${h.formed}; formation cause is not recorded.`,
  ...describeLeavingHome(w,p), // rules 359 (leaving_home.ts)
  `Members: ${h.members.map(id => name(w,id)).join(', ')}.`,
  ...supperHistory(w,p),
  ...choreLines(w,p), // rules 296 (chore_handover.ts): who keeps the animals, who handed the round over, and refusals this person remembers
  ...keeperAdviceLines(w,p), // rules 312 (keeper_advice.ts): a water place the former keeper told this keeper
  ...missingLines(w,p), // rules 360 (found_missing.ts): food found gone from their own store, who was asked, and any name they were given
  ...makeUpLines(w,p), // rules 313 (make_up.ts): a closed kindness, a late tool, or a failed mend this person can still make up
  ...(p.careJourney?[`Care journey for ${p.careJourney.name}: ${p.careJourney.phase}; observed at tick ${p.careJourney.seen}, started ${p.careJourney.since}, ends by ${p.careJourney.until}. ${p.careJourney.reason}.`]:[]),
  ...describeUnfinished(w,h),
  home?.ent === 'building' ? `Home #${home.id}: ${home.type}; recorded builders: ${(home.builtBy ?? []).map(id => name(w,id)).join(', ') || 'unknown'}.` : 'No current home.',
  ...(h.relocations??[]).slice(-3).flatMap(r=>[
   `Relocation #${r.id}: ${r.phase}. Organiser: ${name(w,r.organiserId)}. Destination: ${r.destination.x.toFixed(0)}, ${r.destination.y.toFixed(0)}.`,
   `Reason: ${r.reason}. ${r.outcome||'Membership remains with the original township until shelter is finished and the household arrives together.'}`,
   `Currently carried by household: ${h.members.reduce((n,id)=>{const q=w.byId.get(id);return n+(q?.ent==='person'?['berries','fruit','fish','grain','dried_fish','smoked_fish','dried_meat','smoked_meat','rendered_fat', ...FARM_FOODS].reduce((n,k)=>n+((q.inv as Record<string,number>)[k]??0),0):0)},0)} food; ${h.members.reduce((n,id)=>{const q=w.byId.get(id);return n+(q?.ent==='person'?q.inv.water??0:0)},0)} water. Departure ${r.phase==='settled'||r.phase==='failed'?'required':'requires'} ${r.members.length*2} of each.`,
   ...r.members.map(m=>`${name(w,m.id)}: ${m.response} — ${m.reason}.`),
   ...(r.successions??[]).map(s=>`${name(w,s.to)} took over the journey from ${name(w,s.from)} at tick ${s.tick}: ${s.reason}.`),
   ...(r.rescues??[]).map(x=>`${name(w,x.by)} looked for ${name(w,x.who)} at ${x.x.toFixed(0)}, ${x.y.toFixed(0)} (tick ${x.tick}): ${x.found?'found them':'found nobody'}.`),
   ...(r.newHouseholdId!==undefined?[`The travellers formed household #${r.newHouseholdId}; this household kept the old home.`]:[]),
  ]),
  ...w.sites.filter(s => s.hhId === h.id).map(s => `Site #${s.id} (${s.type}), proposed by ${name(w,s.creatorId)}; ${s.status}.`),
  ...w.requests.filter(r => h.members.includes(r.from) || h.members.includes(r.to)).slice(-6).map(r => `Request #${r.id}: ${name(w,r.from)} asked ${name(w,r.to)}; ${r.status}: ${r.note || 'reason unknown'}${r.commitmentId ? `; promise #${r.commitmentId}` : ''}${r.siteId ? `; site #${r.siteId}` : ''}.`),
  ...(waiting ? [waiting] : []),
 ];
}

export function linkedHistoryEvent(w: World, id: number): WorldEvent | undefined {
 return w.events.find(e => e.id === id) ?? w.chronicle?.find(e => e.id === id);
}
function historyEventText(w: World, id: number | undefined): string {
 if (id === undefined) return 'Event link not recorded.';
 const event = linkedHistoryEvent(w, id);
 return event ? `Event #${id}, tick ${event.tick}: ${event.text}` : `Event #${id} is no longer retained; its original contents are unknown.`;
}

export function relationshipHistory(w: World, p: Person): string[] {
 const rows: string[] = [];
 // Request evidence can survive an interrupted first conversation without creating a Relation.
 const dates = new Map<number,number>(Object.entries(p.relations).map(([id,r]) => [Number(id),r.lastMet]));
 for(const m of p.socialMemory??[])if(!p.relations[m.otherId])dates.set(m.otherId,Math.max(dates.get(m.otherId)??-Infinity,m.tick));
 const entries = [...dates].sort(([,a],[,b]) => b-a).slice(0,12);
 for(const [other] of entries){
  const r=p.relations[other];
  if(r){
  rows.push(`${name(w,other)}: trust ${Math.round(r.trust)}, affinity ${Math.round(r.affinity)}${r.kin ? `; ${r.kin}` : ''}.`);
  if(r.deathKnown) rows.push(`Death learned at tick ${r.deathKnown.learned}: ${r.deathKnown.source}${r.deathKnown.via ? ` from ${name(w,r.deathKnown.via)}` : ''}.`);
  for(const k of r.workHeard??[])rows.push(`Heard ${k.name}'s undertaking #${k.planId} at tick ${k.heardAt}, ${k.via==='meal'?'at supper':'conversation'} #${k.conversationId}: ${k.goal}; reported work ${Math.round(k.worked)}. ${r.handovers?.some(h=>h.work.planId===k.planId||h.helperPlan===k.planId)?'Any handover agreement is recorded separately below.':'No takeover was promised.'}${k.obstacle?` Last personal obstacle: ${k.obstacle}.`:''}${k.deferredAt!==undefined?` Left that reserve to them since tick ${k.deferredAt}; no promise made.`:''}`);
  if(r.grievance) rows.push(`Open grievance: ${r.grievance.detail} (since tick ${r.grievance.since}).`);
  if(r.accounts)rows.push(describeAccounts(r.accounts));
  if(r.courted)rows.push(`Has walked out with ${name(w,other)} ${r.courted.n===1?'once':`${r.courted.n} times`}, last at tick ${r.courted.last}.`);
  for(const e of r.childhood??[])rows.push(`Shared ${e.kind==='family_time'?'family time':e.kind==='play_together'?'a guessing game':'foraging practice'} with ${name(w,other)}: ${e.times} remembered occasion${e.times===1?'':'s'}, last at tick ${e.last}.`);
  for(const h of r.handovers??[])rows.push(`Undertaking #${h.work.planId}, handover conversation #${h.id}: ${h.state}; ${h.cause}, proposed at tick ${h.proposedAt}${h.answeredAt!==undefined?`, answered at ${h.answeredAt}`:''}. ${h.reason}. Reported earlier work ${h.work.worked}; goods, skills and other promises were not transferred.${h.state==='accepted'?' Responsibility returns only through an informed agreement.':''}`);
  if(r.meeting){const e=r.meeting;rows.push(`Meal #${e.mealId}, place #${e.placeId}, agreed tick ${e.agreedAt}: ${e.outcome}; ${e.source} at tick ${e.tick} (${e.confidence}). ${e.reason}. A failed prior arrangement can allow more preparation time; it does not establish bad faith.`);}
  }else rows.push(`${name(w,other)}: relationship measures not recorded.`);
  const receipts=(p.socialMemory??[]).filter(m=>m.otherId===other).slice(-3);
    for(const m of receipts)rows.push(`Request #${m.requestId}, ${m.role}, tick ${m.tick}: ${m.outcome} — ${m.reason}${m.siteId ? `; site #${m.siteId}` : ''}. ${describeHelperTask(m.task)}${describeCompletion(m.completion)}${describeResolution(m.resolution)}${describeExpectation(m.expectation)}${describeCancellation(m.cancellation)}`);
  for(const note of r?.history.slice(-2)??[])rows.push(`Remembered at tick ${note.tick}: ${note.text}. ${historyEventText(w, note.eventId)}`);
  if(!receipts.length&&!r?.history.length)rows.push('Earlier cause not recorded.');
 }
 rows.push(...careReturnHistory(p));
 rows.push(...namingRows(w,p),...birthHelpRows(p)); // rules 261 (naming.ts, birth_help.ts)
 return rows.length?rows:['No recorded relationships.'];
}

/** Rules 103 (decision_ledger.ts): what was chosen, over what, with what set aside, and how it ended, newest first. */
export function decisionHistory(w: World, p: Person): string[] {
 if(!carriesDecisionLedger(w))return ['Decision history is not kept under these rules.'];
 const ago=(tick:number)=>{const d=w.tick-tick;return d<60?'just now':d<2400?`${Math.round(d/100)} hundred ticks ago`.replace('1 hundred','one hundred'):`${(d/2400).toFixed(1)} days ago`;};
 const rows:string[]=[];
 for(const e of [...(p.decisions??[])].reverse()){
  const ended=e.outcome?`ended ${e.outcome} at tick ${e.endedAt}${e.detail?`: ${e.detail}`:''}`:e.activityId?(p.activity?.id===e.activityId||p.suspended?.id===e.activityId?'still under way':'ending not recorded'):'nothing was started';
  rows.push(`Tick ${e.tick} (${ago(e.tick)}), ${e.trigger}: ${e.chosen?`chose “${e.chosen}”`:'chose nothing'}${e.forPlan?` as a step of plan #${e.forPlan}`:''}; ${ended}. Passed over then: ${e.passedOver.length?e.passedOver.join(', '):'nothing'}. Set aside then: ${e.setAside.length?e.setAside.map(s=>`${s.label} (${s.reason||'no reason recorded'})`).join('; '):'nothing'}.`);
 }
 if(!rows.length)rows.push('No decision recorded yet.');
 if(p.decisionsDropped)rows.push(`${p.decisionsDropped} earlier ${p.decisionsDropped===1?'decision was':'decisions were'} compacted and ${p.decisionsDropped===1?'is':'are'} not kept.`);
 return rows;
}
