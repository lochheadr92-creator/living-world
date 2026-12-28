// Controlled, staged checks. Ordinary decisions are counted separately in docs/FULFILMENT_330.md.
import { deepHash } from './helpers/golden';
import { describe, expect, it } from 'vitest';
import { parseIntervention } from '../scripts/lab/lab';
import { emotionalTrace } from '../scripts/lab/emotional_trace';
import { deserializeWorld, serializeWorld } from '../src/app/save';
import { constructionAftermath } from '../src/sim/achievement';
import { newActivity, standSpotFor, startActivity } from '../src/sim/activities';
import { DAY } from '../src/sim/constants';
import { because, generateOptions, rankOptions } from '../src/sim/decision';
import { conservationReport } from '../src/sim/economy';
import { describePerson } from '../src/sim/inspect';
import { lifeTickRich } from '../src/sim/life';
import { relOf } from '../src/sim/relations';
import { pullOf, recordAppraisal } from '../src/sim/rules_327';
import { appraiseHope, creditFulfilment, describeFulfilment, FULFILMENT_LIFE, FULFILMENT_MAX,
  setFulfilment, tiltFulfilment, validateFulfilment } from '../src/sim/rules_330';
import { makeSource } from '../src/sim/sources';
import { harvested, sowed, usefulGift } from '../src/sim/wellbeing';
import { hashWorld, stepWorld } from '../src/sim/world';
import type { Ctx, Option } from '../src/sim/optutil';
import type { GoalKind, Person } from '../src/sim/types';
import { addPerson, building, done, learn, pin, stage } from './helpers/kit';

function checkHope(w: Ctx['world'], p: Person) {
  lifeTickRich(w, p);
  appraiseHope(w, p);
}

function setup(kind: GoalKind = 'trade', v = 330) {
  const s = stage('personal-fulfilment');
  const { w } = s;
  w.settings.rulesVersion = v;
  w.settings.dynamics = 'rich';
  const p = addPerson(s, 'Anne', 40, 40, { age: 29, traits: { diligence: 1 } });
  const q = addPerson(s, 'Sol', 42, 40, { age: 31 });
  const tree = makeSource(w, 'tree', 40, 42, 5);
  done(s);
  pin(q);
  w.tick = 3 * DAY - p.id * 53 % (DAY / 2);
  for (const k of Object.keys(p.needs) as (keyof Person['needs'])[]) p.needs[k] = 95;
  p.goal = { kind, since: 0, progress: 0, done: 0 };
  if (kind === 'trade') p.trade = { key: 'wood', since: w.tick, why: 'practised' };
  learn(w, p, tree);
  const ctx = generateOptions(w, p, true);
  const wood = { kind: 'gather', key: 'gather:' + tree.id, targetId: tree.id, parts: [], need: null,
    util: 9, eta: 100, label: 'cut wood', goal: 'for the fire', make: () => {
      const spot = standSpotFor(w, p, tree);
      return spot && newActivity(w, p, {
        kind: 'gather', label: 'cut wood', goal: 'for the fire', need: null, targetId: tree.id, targetType: 'source',
        tx: tree.x, ty: tree.y, spotX: spot.x, spotY: spot.y, amount: 1, minCommit: 80, maxTicks: 1300,
        utility: 9, data: { stype: 'tree', eta: 100 } });
    } } as Option;
  function weight(o = wood, override: Partial<Ctx> = {}, leader?: Option) {
    const scored = [{ o: { ...o }, s: 10 }];
    if (leader) scored.push({ o: leader, s: 10.4 });
    tiltFulfilment({ ...ctx, ...override }, scored);
    return scored[0].s - 10;
  }
  return { w, p, q, s, tree, ctx, wood, weight };
}

describe('a personal milestone in an existing hope', () => {
  it('runs after the ordinary life check, survives expiry as a single credit and contributes to the world hash', () => {
    const { w, p } = setup();
    const comparison = deserializeWorld(serializeWorld(w));
    const trace = emotionalTrace(w);
    w.hooks = trace.hooks;
    stepWorld(w);
    stepWorld(comparison);
    const f = p.goal!.fulfilment!;
    expect(f.source).toBe('hope:trade');
    expect(trace.day().events).toContainEqual(expect.objectContaining({ id: f.app, pid: p.id, milestone: true }));
    expect(serializeWorld(w)).toBe(serializeWorld(comparison));
    expect(deepHash(w)).toBe(deepHash(comparison));
    delete p.goal!.fulfilment;
    expect(hashWorld(w)).not.toBe(hashWorld(comparison));
    p.goal!.fulfilment = f;
    w.tick += FULFILMENT_LIFE;
    appraiseHope(w, p);
    expect(p.goal!.fulfilment).toBe(f);
    expect(describeFulfilment(w, p)).toEqual([]);
  });
  it('only credits a contributor who witnessed the finished building', () => {
    const { w, p, s } = setup('respected');
    const store = building(s, 'storehouse', 41, 43);
    store.built = w.tick;
    store.builtBy = [p.id];
    const x = p.x;
    p.x += 30;
    constructionAftermath(w, store);
    expect(p.goal!.fulfilment).toBeUndefined();
    p.x = x;
    constructionAftermath(w, store);
    expect(p.goal!.fulfilment).toMatchObject({ source: 'lift:pride:building', area: 'build' });
    expect(p.goal!.fulfilment?.app).toBe(p.taste?.apps.at(-1)?.id);
  });
  it('one reached trade, one linked appraisal, no added pleasure or skill', () => {
    const { w, p, weight } = setup();
    const skills = { ...p.skills };
    expect(weight()).toBe(0);
    checkHope(w, p);
    const f = p.goal!.fulfilment!;
    expect(f).toMatchObject({ app: 1, hope: 'trade', area: 'wood', source: 'hope:trade', at: w.tick });
    expect(creditFulfilment(w, p, p.taste!.apps[0])).toBe(false);
    appraiseHope(w, p);
    expect(p.taste!.seq).toBe(1);
    expect(p.taste!.areas).toEqual({});
    expect(p.memories?.length ?? 0).toBe(0);
    expect(p.mood!.thoughts.map(t => t.kind)).toEqual(['goal']);
    expect(p.skills).toEqual(skills);
    expect(describePerson(w, p.id)?.fulfilment).toEqual(['Fulfilment · I found my trade in cutting wood (#1).']);
    const first = weight();
    expect(first).toBeGreaterThan(0);
    expect(first).toBeLessThanOrEqual(FULFILMENT_MAX);
    p.traits.diligence = 0;
    expect(weight()).toBeLessThan(first);
    p.traits.diligence = 1;
    recordAppraisal(w, p, 'wood', 'first:wood', 'achievement', 6, 'did', 'I finished');
    expect(weight()).toBeGreaterThan(first);
    p.trade = { key: 'fish', since: w.tick, why: 'changed work' };
    expect(weight()).toBe(0);
  });
  it('retains one credit through a successor, replaces it at the next milestone, and lets its pull expire', () => {
    const { w, p, weight } = setup();
    checkHope(w, p);
    const first = p.goal!.fulfilment!;
    w.tick += 3 * DAY;
    checkHope(w, p);
    expect(p.goal!.previous).toEqual([{ kind: 'trade', done: first.at }]);
    expect(p.goal!.fulfilment).toEqual(first);
    expect(weight()).toBeGreaterThan(0);
    validateFulfilment(w);
    p.goal!.kind = 'stocked';
    sowed(w, p, 987);
    harvested(w, p, 987, w.tick, 4);
    expect(p.goal!.fulfilment).toMatchObject({ hope: 'stocked', area: 'farm', app: 2 });
    expect(creditFulfilment(w, p, p.taste!.apps[0])).toBe(false);
    for (let i = 0; i < 40; i++) recordAppraisal(w, p, 'farm', 'lift:pride:harvest', 'success', 4, 'did', 'grain');
    expect(p.goal!.fulfilment!.app).toBe(2);
    validateFulfilment(w);
    w.tick += FULFILMENT_LIFE;
    expect(describeFulfilment(w, p)).toEqual([]);
    expect(weight()).toBe(0);
  });
  it('requires a personal sighting of a sound home even when life has already marked the hope done', () => {
    const { w, p, s, wood, weight } = setup('home');
    const hut = building(s, 'hut', 45, 45, p.hhId);
    hut.condition = 80;
    p.goal!.done = w.tick;
    appraiseHope(w, p);
    expect(p.goal!.fulfilment).toBeUndefined();
    learn(w, p, hut);
    const b = p.beliefs[hut.id];
    b.src = 'told';
    appraiseHope(w, p);
    expect(p.goal!.fulfilment).toBeUndefined();
    b.src = 'seen';
    b.seen--;
    appraiseHope(w, p);
    expect(p.goal!.fulfilment).toBeUndefined();
    learn(w, p, hut);
    appraiseHope(w, p);
    expect(p.goal!.fulfilment?.source).toBe('hope:home');
    expect(weight({ ...wood, kind: 'repair', targetId: hut.id })).toBeGreaterThan(0);
    expect(weight({ ...wood, kind: 'repair' })).toBe(0);
  });
  it('private opinions and unseen stores earn nothing. Giving, receiving and harvesting have different meanings', () => {
    const { w, p, q } = setup('respected');
    q.goal = { kind: 'respected', since: 0, done: 0, progress: 0 };
    p.goal!.done = w.tick;
    appraiseHope(w, p);
    expect(p.goal!.fulfilment).toBeUndefined();
    usefulGift(w, p, q);
    expect(p.goal!.fulfilment?.source).toBe('lift:bond:giving');
    expect(q.goal.fulfilment).toBeUndefined();
    expect(describeFulfilment(w, p)[0]).not.toMatch(/respected|admired/);
    const other = setup('stocked');
    other.p.goal!.done = other.w.tick;
    appraiseHope(other.w, other.p);
    harvested(other.w, other.p, 123, other.w.tick, 8);
    expect(other.p.goal!.fulfilment).toBeUndefined();
  });
  it('distinguishes family and revised lasting company, and only draws the person to a known companion in sight', () => {
    for (const revised of [false, true]) {
      const { w, p, q, weight, wood } = setup('family');
      const r = relOf(p, q.id);
      r.affinity = 50;
      if (revised) {
        p.goal!.companyHope = { since: 0, from: q.id };
        r.company = { first: 0, last: w.tick, days: 3, helped: 1 };
      } else {
        p.partnerId = q.id;
        p.children.push(1234);
      }
      checkHope(w, p);
      expect(p.goal!.fulfilment?.source).toBe(revised ? 'hope:company' : 'hope:family');
      const chat = { ...wood, kind: 'socialize', targetId: q.id, tag: 'social' } as Option;
      p.seen = [];
      expect(weight(chat)).toBe(0);
      p.seen.push({ ent: 'person', id: q.id, x: q.x, y: q.y } as Person['seen'][number]);
      expect(weight(chat)).toBeGreaterThan(0);
    }
  });
});

describe('choice, survival and compatibility', () => {
  it('yields to hunger, danger, binding care, commitments and distance', () => {
    const { w, p, tree, ctx, weight, wood } = setup();
    checkHope(w, p);
    expect(weight()).toBeGreaterThan(0);
    expect(weight(wood, { criticals: ['hunger'] })).toBe(0);
    expect(weight(wood, { drives: { ...ctx.drives, hunger: 31 } })).toBe(0);
    expect(weight(wood, { dangers: [{}] as Ctx['dangers'] })).toBe(0);
    for (const kind of ['care', 'fulfill', 'drink', 'rest', 'fuel_fire'] as const)
      expect(weight(wood, {}, { ...wood, kind })).toBe(0);
    p.beliefs[tree.id].x += 20;
    expect(weight()).toBe(0);
  });
  it('can change a staged close choice and physically gather the wood with the saved reason', () => {
    const { w, p, tree, wood, ctx } = setup();
    checkHope(w, p);
    const rest = { ...wood, kind: 'alone', key: 'alone', targetId: 0, label: 'quiet', goal: 'time alone',
      make: () => newActivity(w, p, { kind: 'alone', label: 'quiet', goal: 'time alone', need: null,
        tx: 36.5, ty: 40.5, spotX: 36.5, spotY: 40.5, utility: rest.util, minCommit: 80 }) } as Option;
    ctx.options = [wood, rest];
    const off = () => {
      setFulfilment(false);
      try { return rankOptions(ctx)[0]; } finally { setFulfilment(true); }
    };
    // Find the crossover of the staged utility pair. Neither ranking changes the actual score rule.
    for (rest.util = 1; rest.util < 50 && off()?.key !== rest.key; rest.util += 0.1) { /* scan */ }
    expect(off()?.key).toBe(rest.key);
    const ranked = rankOptions(ctx);
    const chosen = ranked[0];
    expect(chosen.key).toBe(wood.key);
    expect(because(chosen)).toContain('(#1)');
    const amount = tree.amount;
    const trace = emotionalTrace(w);
    w.hooks = trace.hooks;
    w.hooks.onLegalRanking!(ctx, ranked, 'staged');
    const act = chosen.make!()!;
    act.data.optKey = chosen.key;
    act.data.why = because(chosen);
    startActivity(w, p, act);
    expect(p.activity?.data.why).toContain('(#1)');
    expect(trace.day().choices).toContainEqual(expect.objectContaining({
      changes: expect.arrayContaining([expect.objectContaining({ stage: 'fulfilment', without: ['alone', wood.key] })]),
      starts: [expect.objectContaining({ key: wood.key, id: act.id })],
    }));
    const outcomes: string[] = [];
    w.hooks = { onActivityEnd: (_, a, result) => { if (a.id === act.id) outcomes.push(result); } };
    for (let i = 0; i < 240 && !outcomes.length; i++) stepWorld(w);
    expect(outcomes).toEqual(['success']);
    expect(tree.amount).toBeLessThan(amount);
    expect(conservationReport(w).ok).toBe(true);
  });
  it('at 331 a quiet break wins after woodcutting but yields to a question about food', () => {
    const { w, p, q, tree, wood } = setup('trade', 331);
    checkHope(w, p);
    const completed: string[] = [];
    const before = tree.amount;
    const details: string[] = [];
    let seated = 0;
    w.hooks = { onActivityEnd: (x, a, result, detail) => {
      if (x !== p) return;
      completed.push(a.kind + ' ' + result);
      details.push(detail);
      if (a.kind === 'alone') seated = a.progress;
    } };
    const run = (o: Option) => {
      expect(p.activity).toBeFalsy();
      const a = o.make!()!;
      a.data.optKey = o.key;
      const prior = completed.length;
      startActivity(w, p, a);
      expect(p.activity?.id).toBe(a.id);
      for (let i = 0; i < 300 && completed.length === prior; i++) stepWorld(w);
    };
    for (let i = 0; i < 3; i++) run(wood);
    expect(completed).toEqual(['gather success', 'gather success', 'gather success']);
    expect(tree.amount).toBeLessThan(before);
    const pref = pullOf(w, p, 'wood')!;
    expect(pref.v).toBeGreaterThan(0);
    expect(pref.fatigue).toBeGreaterThan(0);
    const ctx = generateOptions(w, p, true);
    const quiet = { ...wood, kind: 'alone', key: 'alone', targetId: 0, label: 'quiet', goal: 'time alone',
      make: () => newActivity(w, p, { kind: 'alone', label: 'quiet', goal: 'time alone', need: null,
        tx: 36.5, ty: 40.5, spotX: 36.5, spotY: 40.5, utility: quiet.util, minCommit: 80 }) } as Option;
    ctx.options = [wood, quiet];
    // Locate the boundary for these staged options, then hold their scores fixed in the matched comparison.
    for (quiet.util = 1; quiet.util < 50 && rankOptions(ctx)[0]?.key !== quiet.key; quiet.util += 0.05) { /* scan */ }
    const ranked = rankOptions(ctx);
    expect(ranked[0].key).toBe(quiet.key);
    expect(ranked[1].fulfilmentReason).toContain('less tempting');
    const restore = parseIntervention('rich-no-331').install!();
    try { expect(rankOptions(ctx)[0].key).toBe(wood.key); } finally { restore(); }
    run(ranked[0]);
    // The ordinary review sees another option outside the staged pair. It must remain free to switch.
    expect(seated).toBeGreaterThan(0);
    expect(completed[3]).toBe('alone interrupted');
    expect(details[3]).toBe('something better came up');
    expect(p.activity?.data.optKey).toBe('socialize:' + q.id + ':ask_info:food');
    expect(p.lastDecision?.because).toContain('does not know where to find food');
    expect(p.mood?.thoughts.some(t => t.kind === 'quiet')).toBe(false);
    expect(p.trade?.key).toBe('wood');
    expect(pullOf(w, p, 'wood')!.v).toBeGreaterThan(0);
    expect(conservationReport(w).ok).toBe(true);
  });
  it('leaves no new state at 329, in authored worlds, or under the isolated removal', () => {
    for (const mode of ['old', 'authored', 'removed']) {
      const { w, p, weight } = setup('trade', mode === 'old' ? 329 : 330);
      if (mode === 'authored') w.settings.dynamics = 'authored';
      const restore = mode === 'removed' && parseIntervention('rich-no-330').install!();
      try {
        checkHope(w, p);
        expect(p.goal!.fulfilment).toBeUndefined();
        expect(weight()).toBe(0);
        if (mode === 'removed') expect(p.goal?.done).toBe(w.tick);
      } finally { if (restore) restore(); }
    }
  });
  it('preserves deterministic save and continuation, rejects bad references, earlier and future records', () => {
    const { w, p } = setup();
    checkHope(w, p);
    const saved = serializeWorld(w);
    const back = deserializeWorld(saved);
    expect(serializeWorld(back)).toBe(saved);
    for (let i = 0; i < 130; i++) { stepWorld(w); stepWorld(back); }
    expect(serializeWorld(back)).toBe(serializeWorld(w));
    expect(conservationReport(w).ok).toBe(true);
    const f = p.goal!.fulfilment!;
    for (const corrupt of [{ at: w.tick + 1 }, { app: 0 }, { app: 99999 }, { source: 'unknown' }, { hope: 'respected' }]) {
      Object.assign(p.goal!, { fulfilment: { ...f, ...corrupt } });
      expect(() => deserializeWorld(serializeWorld(w))).toThrow(/fulfilment/);
    }
    p.goal!.fulfilment = f;
    w.settings.rulesVersion = 329;
    expect(() => deserializeWorld(serializeWorld(w))).toThrow(/fulfilment/);
  });
});
