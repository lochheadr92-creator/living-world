// Rules 379. Compare actual alternatives once, after the ordinary practical and personal choice.
import { DAY } from './constants';
import { intentFor } from './intent';
import { payKeyOf } from './learning';
import type { Ctx, Option } from './optutil';
import { feeling, group } from './personal_choice';
import { rememberedDanger } from './personal_places';
import { PREF_REACH } from './rules_327';
import { runsRulesVersion } from './rulesversion';
import { sourceExperience } from './source_learning';
import type { SourceType } from './types';
import { preferBatchStep } from './batch_priority';

export const traits379 = ['curiosity','sociability','generosity','caution','diligence'] as const;
type Trait = typeof traits379[number];
let removed = new Set<Trait>();
export function removePersonality(off: Trait[]) {
  const old = removed;
  removed = new Set([...old,...off]);
  return () => { removed = old; };
}

type Score = {o: Option; s: number};
type Pull = {trait: Trait; value: number; why: string};
function assess(ctx: Ctx, x: Score) {
  const {world:w,p} = ctx, {o} = x;
  const pulls: Pull[] = [];
  const opportunities: Trait[] = [];
  const add = (trait: Trait, value: number, why: string) => {
    if (removed.has(trait)) return;
    opportunities.push(trait);
    if (Math.abs(value) >= 0.5) pulls.push({trait,value,why});
  };
  const {curiosity,sociability,generosity,caution,diligence} = p.traits;
  const b = p.beliefs[o.targetId];
  const f = feeling(ctx,x);
  const plan = intentFor(p,o);
  if (o.kind === 'gather' && b) {
    const k = payKeyOf(b.kind as SourceType);
    const here = k && sourceExperience(w,p,k,b.id);
    if (k && !here && b.src === 'seen' && b.amount > 0 && w.tick-b.seen < DAY/2)
      add('curiosity', (curiosity-.5)*10, curiosity>.5 ? 'I wanted to try gathering somewhere unfamiliar.' : 'I hesitated to try an unfamiliar source.');
    // Only the fringe outside the existing ten-tile danger charge, or uncertainty about stock.
    if (rememberedDanger(w,p,b.x,b.y,10) === 0 && rememberedDanger(w,p,b.x,b.y,16) > 0)
      add('caution', -6*caution, 'I remember being bitten near there.');
    else if (!here && (b.src === 'told' || w.tick-b.seen > DAY/2))
      add('caution', -6*caution, b.src === 'told' ? 'I only heard about that supply.' : 'My sighting of that supply is old.');
    const nearby = ctx.seenPersons.filter(q=>!q.asleep && Math.hypot(q.x-b.x,q.y-b.y)<3);
    // Social gravity and crew work already value a friend at the site. Never reward them twice.
    if (nearby.length>=3 && sociability<.5) add('sociability', (sociability-.5)*10,'I wanted to work away from the crowd.');
  }
  if (o.nearbyFrontier && p.lastExploreTick<0)
    add('curiosity', (curiosity-.5)*10, curiosity>.5 ? 'I wanted to try exploring unfamiliar ground.' : 'I was reluctant to explore unfamiliar ground.');
  if (o.kind==='alone' && sociability<.5) add('sociability', (.5-sociability)*10,'I wanted some space.');
  if (o.kind==='socialize' && o.key.endsWith(':chat') && ctx.seenPersons.some(s=>s.id===o.targetId && !s.busyTalking && !s.asleep)) {
    const rel=p.relations[o.targetId];
    if ((rel?.affinity??0)>=20) add('sociability', 1+4*sociability,'I wanted time with a friend.');
    else if ((rel?.affinity??0)>=0 && !rel?.kin)
      add('sociability', (sociability-.5)*10, sociability>.5 ? 'I felt like having company.' : 'I preferred a break from conversation.');
  }
  if (o.voluntaryOffer && generosity>.5) {
    const seen = ctx.seenPersons.find(q=>q.id===o.targetId);
    const need = seen?.hungry && seen.thirsty ? 'hungry and thirsty' : seen?.hungry ? 'hungry' : seen?.thirsty ? 'thirsty' : 'in need';
    add('generosity', (generosity-.5)*12,'They looked '+need+' and I could spare some of my supplies.');
  }
  if (o.kind==='build' && generosity>.5 && b?.hh===0 && !ctx.seenPersons.some(q=>q.act==='build' && Math.hypot(q.x-b.x,q.y-b.y)<3)) add('generosity', (generosity-.5)*10,'I wanted to help with the shared building. I could see no one working on it.');
  if (plan && diligence>.5 && !plan.blocked && plan.since<w.tick && plan.until>w.tick && plan.stepKey===o.key)
    add('diligence', (diligence-.5)*12, plan.setAside ? 'I wanted to get back to my plan after putting it aside.' : 'I wanted to carry on with my plan.');
  if (!plan && ['gather','build','till','tend','plant','craft'].includes(o.kind) && o.targetId && p.taskExperience?.successes.some(t=>t.target===o.targetId && t.kind===o.kind && w.tick-t.tick<DAY/2))
    add('diligence',(diligence-.5)*8,diligence>.5 ? 'I wanted to keep working where I recently made progress.' : 'I preferred a change after working there.');
  return {o, f, pulls, opportunities, requires: undefined as Trait | undefined};
}
type Row = ReturnType<typeof assess>;
function tilt(row: Row, without?: Trait) {
  let sum=0;
  for (const a of row.pulls) if (a.trait!==without) sum+=a.value;
  return Math.max(-6,Math.min(6,sum));
}
function pick(rows: Row[], without?: Trait) {
  const base=rows[0];
  let best=base, margin=0;
  for (let i=1;i<rows.length;i++) {
    const r=rows[i];
    if (r.requires && r.requires===without) continue;
    const advantage=tilt(r,without)-tilt(base,without);
    // A learned choice keeps its lead. No challenger wins solely because of a tie or a preference.
    const cost=Math.max(0,base.f.score-r.f.score)+Math.max(0,base.f.strength-r.f.strength);
    const net=advantage-cost;
    if (net>margin) { best=r; margin=net; }
  }
  return best;
}
export type Comparison = { rows: Row[]; selected: Row; protected: boolean; reason: string };
const comparisons = new WeakMap<readonly Option[], Comparison>();
export const comparisonOf = (ranking: readonly Option[]) => comparisons.get(ranking);
export function attribution(c: Comparison) {
  return traits379.flatMap(trait=>{
    if (!c.rows.some(r=>r.opportunities.includes(trait))) return [];
    const without=pick(c.rows,trait);
    const influenced=c.rows.some(r=>tilt(r)!==tilt(r,trait));
    return [{trait, influenced, without:without.o.key, changed:without!==c.selected}];
  });
}

export function characterChoice(ctx: Ctx, scored: Score[], practical: Option[], baseline: Option[]) {
  const {world:w,p,drives:d}=ctx;
  if (w.settings.dynamics!=='rich' || !runsRulesVersion(w,379) || removed.size===5 || scored.length<2) return baseline;
  const first=baseline[0], family=group(ctx,first);
  if (practical[0]!==scored[0].o) return baseline;
  const protectedChoice=!!ctx.criticals.length || !!ctx.dangers.length ||
    d.hunger>30 || d.thirst>30 || d.warmth>30 || d.energy>45 || p.health<45 || !!p.illness;

  if (first.kind==='explore' && !first.nearbyFrontier || first.need==='social' && d.social>30) return baseline;
  const site=first.kind==='build' && !intentFor(p,first) && !p.commitments.some(c=>c.status==='active');
  if (!family && !site) return baseline;
  if (family==='food' && p.commitments.some(c=>c.status==='active')) return baseline;
  const rows=[assess(ctx,scored.find(s=>s.o===first)!)];
  for (const x of scored) {
    if (scored[0].s-x.s>6) break;
    const o=x.o;
    if (o.key===first.key || o===first || o.blocked || (o.kind==='explore' && !o.nearbyFrontier) || p.taskExperience?.failures.some(t=>t.key===o.key && w.tick-t.tick<2*DAY)) continue;
    const b=p.beliefs[o.targetId];
    if (b && Math.hypot(b.x-p.x,b.y-p.y)>PREF_REACH) continue;
    const plan=intentFor(p,o);
    const shared=o.kind==='build' && b?.hh===0 && !plan && !p.commitments.some(c=>c.status==='active');
    // A lone adult can postpone optional restocking for a visible need, never a household plan.
    const spareTrip=family==='food' && o.voluntaryOffer && ctx.stage==='adult' && ctx.food>=5 && ctx.members.length===1 &&
      !intentFor(p,first) && !p.commitments.some(c=>c.status==='active');
    const extra=spareTrip || family==='free' && (shared || o.voluntaryOffer || (plan && ['tool','batch','repair','shelter','stock'].includes(plan.kind) && !o.need));
    if (site ? o.kind!=='build' || plan : group(ctx,o)!==family && !extra) continue;
    const row=assess(ctx,x);
    if (extra && !row.pulls.some(a=>a.value>0 && a.trait===(shared || o.voluntaryOffer?'generosity':'diligence'))) continue;
    if (extra) row.requires=(shared || o.voluntaryOffer)?'generosity':'diligence';
    rows.push(row);
  }
  if (rows.length<2 || !rows.some(r=>r.opportunities.length)) return baseline;
  const selected=pick(rows);
  const proposed=selected===rows[0] ? baseline : [selected.o,...baseline.filter(o=>o!==selected.o)];
  const guarded=protectedChoice || proposed===baseline ? baseline : preferBatchStep(ctx,proposed);
  // Do not let a failed promotion perturb fallback order.
  const result=guarded[0]===selected.o ? guarded : baseline;
  const blocked=protectedChoice || result[0]!==selected.o;
  let reason='';
  if (!blocked && selected!==rows[0]) {
    const positive=selected.pulls.filter(a=>a.value>0 && a.value>(rows[0].pulls.find(b=>b.trait===a.trait)?.value??0));
    const negative=rows[0].pulls.filter(a=>a.value<0 && a.value<(selected.pulls.find(b=>b.trait===a.trait)?.value??0));
    const why=[...positive,...negative].sort((a,b)=>Math.abs(b.value)-Math.abs(a.value))[0];
    const name=(o:Option)=>{
      const place=p.beliefs[o.targetId];
      return place && first.label===selected.o.label ? o.label+' near ('+Math.floor(place.x)+', '+Math.floor(place.y)+')' : o.label;
    };
    reason='Chose “'+name(selected.o)+'” over “'+name(first)+'”. '+why.why;
  }
  if (blocked && selected!==rows[0]) {
    const guard=ctx.dangers.length?'danger nearby':ctx.criticals[0] ?? (d.hunger>30?'hunger':d.thirst>30?'thirst':
      d.warmth>30?'cold':d.energy>45?'fatigue':p.health<45?'poor health':p.illness?'illness':'a production plan');
    const other = selected.o.label===first.label ? 'a different spot for the same task' : '“'+selected.o.label+'”';
    reason='Kept the practical choice because of '+guard+'. Character would otherwise favour '+other+'.';
  }
  comparisons.set(result,{rows,selected,protected:blocked,reason});
  return result;
}
