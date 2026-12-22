// STAGED selected-choice recording. These tests do not claim ordinary population activation.
import { afterEach, expect, it } from 'vitest';
import { deserializeWorld, serializeWorld } from '../src/app/save';
import { newActivity, startActivity } from '../src/sim/activities';
import { decide, generateOptions, rankOptions, reviewActivity, setOptionChooser } from '../src/sim/decision';
import { validateDecisionLedger } from '../src/sim/decision_ledger';
import { conservationReport } from '../src/sim/economy';
import { setExternalController } from '../src/sim/external';
import type { ExternalChoice, ExternalNote } from '../src/sim/external';
import { observe } from '../src/sim/knowledge';
import { setNightPlans } from '../src/sim/intent';
import { perceive } from '../src/sim/perception';
import { proposeProject } from '../src/sim/proposals';
import { relOf } from '../src/sim/relations';
import { rebuildMobileGrid } from '../src/sim/registry';
import { noteFavorWarmth } from '../src/sim/social_gravity';
import { setCommunityHistory } from '../src/sim/community_history';
import type { World } from '../src/sim/types';
import { addPerson } from './helpers/kit';
import { cartProjectScene } from './helpers/cart_project';

afterEach(() => { setNightPlans(true); setOptionChooser('utility'); setExternalController(null); setCommunityHistory(true); });
type Route = 'ordinary' | 'manual' | 'fallback' | 'propose' | 'revise' | 'random';
function scene(version = 345) {
  const f = cartProjectScene(version); f.target.required.stone = 6; observe(f.w, f.p, f.target);
  const q = addPerson(f.s, 'Nearby companion', 40.5, 39.5, { age: 35, inv: {}, hunger: 100, thirst: 100, energy: 100 });
  f.p.needs.social = 0; f.p.traits.sociability = 1; f.p.needs.warmth = 95;
  q.needs.warmth = 95; q.nextThink = 1e9;
  const rel = relOf(f.p, q.id); rel.affinity = 25; rel.familiarity = 5;
  noteFavorWarmth(f.w, f.p, q); // The original cause of this existing favour is unknown.
  rebuildMobileGrid(f.w); perceive(f.w, f.p); perceive(f.w, q);
  return { ...f, q };
}
function choose(route: Route, version = 345) {
  const f = scene(version), notes: ExternalNote[] = [];
  const ctx = generateOptions(f.w, f.p, true, true), ranked = rankOptions(ctx);
  const chat = ranked.find(o => o.key === 'socialize:' + f.q.id + ':chat')!;
  expect(chat).toBeDefined(); expect(chat.parts.some(([s, n]) => s === 'a recent kindness between us' && n > 0)).toBe(true);
  expect(ranked[0].key).toBe(chat.key);
  let choice: ExternalChoice = { kind: 'fallback', reason: 'staged controller fallback' };
  if (route === 'manual') choice = { kind: 'pick', key: chat.key };
  if (route === 'propose') choice = { kind: 'propose', goal: { item: 'planks', quantity: 4, tier: 0 } };
  if (route === 'revise') {
    const proposed = proposeProject(ctx, { item: 'planks', quantity: 4, tier: 0 }); expect(proposed.ok).toBe(true);
    if (!proposed.ok) throw Error(proposed.reason);
    choice = { kind: 'revise', revision: { planId: proposed.plan.id, quantity: 2 } };
  }
  const external = !['ordinary', 'random'].includes(route);
  const release = setExternalController(external ? { controls: (_w, p) => p.id === f.p.id, choose: () => choice, notify: (_w, _p, n) => notes.push(n) } : null);
  if (route === 'random') setOptionChooser('random');
  // Staged route isolation: ordinary automatic adoption otherwise correctly occupies the project slot.
  // This existing removal leaves the real external proposal compiler and adoption boundary active.
  if (route === 'propose') setNightPlans(false);
  try { decide(f.w, f.p, 'staged ' + route); } finally { release(); setOptionChooser('utility'); setNightPlans(true); }
  expect(f.p.decisions?.length).toBeGreaterThan(0);
  if (route !== 'random') expect(f.p.activity?.kind).toBe('socialize');
  if (route === 'manual') expect(notes.some(n => n.kind === 'applied')).toBe(true);
  if (route === 'fallback') expect(notes.some(n => n.kind === 'fallback')).toBe(true);
  if (route === 'propose') expect(notes.some(n => n.kind === 'proposed'), JSON.stringify(notes)).toBe(true);
  if (route === 'revise') expect(notes.some(n => n.kind === 'revised')).toBe(true);
  expect(conservationReport(f.w).ok).toBe(true);
  return f;
}
it.each(['ordinary', 'manual', 'fallback', 'propose', 'revise', 'random'] as const)('records only ordinary utility attribution through the actual %s path', route => {
  const f = choose(route), e = f.p.decisions!.at(-1)!;
  if (route === 'ordinary') expect(e.socialInfluence).toEqual({ otherId: f.q.id, reason: 'a recent kindness between us', value: 4 });
  else expect(e.socialInfluence).toBeUndefined();
  expect(e.activityId).toBe(f.p.activity!.id);
  expect(() => validateDecisionLedger(f.w)).not.toThrow();
});
it('records a real autonomous review selection, without changing the existing commitment or external-review guards', () => {
  const run = (external: boolean, committed: boolean) => {
    const f = scene(), a = newActivity(f.w, f.p, { kind: 'rest', label: 'Rest here', goal: 'staged existing work',
      targetId: 0, targetType: 'point', tx: f.p.x, ty: f.p.y, spotX: f.p.x, spotY: f.p.y, utility: 0,
      minCommit: committed ? 100 : 0, maxTicks: 600, data: {} })!;
    startActivity(f.w, f.p, a);
    const release = setExternalController(external ? { controls: (_w, p) => p.id === f.p.id, choose: () => ({ kind: 'defer' }) } : null);
    try { reviewActivity(f.w, f.p); } finally { release(); }
    return { ...f, a };
  };
  const active = run(false, false); expect(active.p.activity?.kind).toBe('socialize');
  expect(active.p.decisions!.at(-1)).toMatchObject({ trigger: 'review', socialInfluence: { otherId: active.q.id, reason: 'a recent kindness between us', value: 4 } });
  for (const [external, committed] of [[true, false], [false, true]] as const) {
    const held = run(external, committed); expect(held.p.activity?.id).toBe(held.a.id);
    expect(held.p.decisions?.some(e => e.socialInfluence)).toBe(false);
  }
});
it.each(['self', 'future partner', 'zero activity', 'future activity', 'invented reason', 'extra loan', 'nonpositive factor'] as const)('rejects impossible new selected evidence: %s', kind => {
  const f = choose('ordinary'), e = f.p.decisions!.at(-1)!, v = e.socialInfluence!;
  if (kind === 'self') { e.targetId = f.p.id; v.otherId = f.p.id; }
  if (kind === 'future partner') { e.targetId = f.w.nextId; v.otherId = f.w.nextId; }
  if (kind === 'zero activity') e.activityId = 0;
  if (kind === 'future activity') e.activityId = f.w.nextId;
  if (kind === 'invented reason') (v as { reason: string }).reason = 'the donor fed this recipient';
  if (kind === 'extra loan') v.loanAt = 0;
  if (kind === 'nonpositive factor') v.value = 0;
  expect(() => deserializeWorld(serializeWorld(f.w))).toThrow(/social choice evidence/i);
});
it('keeps recorded historical partner IDs without consulting current presence or survival', () => {
  const f = choose('ordinary'); f.w.byId.delete(f.q.id); f.q.alive = false;
  expect(() => validateDecisionLedger(f.w)).not.toThrow();
});
function withoutEvidence(w: World): string {
  const copy = deserializeWorld(serializeWorld(w)); copy.settings.rulesVersion = 344;
  for (const p of copy.persons) for (const e of p.decisions ?? []) delete e.socialInfluence;
  return serializeWorld(copy);
}
it.each(['ordinary', 'manual', 'fallback', 'propose', 'revise', 'random'] as const)('keeps every old saved field/RNG/choice exact through %s and supports removal', route => {
  const old = choose(route, 344), current = choose(route, 345);
  expect(withoutEvidence(current.w)).toBe(serializeWorld(old.w));
  setCommunityHistory(false); const removed = choose(route, 345); setCommunityHistory(true);
  removed.w.settings.rulesVersion = 344; expect(serializeWorld(removed.w)).toBe(serializeWorld(old.w));
});
it.each([4, 5] as const)('retains selected evidence byte-exactly in save format %s', format => {
  const f = choose('ordinary'), raw = serializeWorld(f.w, format);
  expect(serializeWorld(deserializeWorld(raw), format)).toBe(raw);
});
