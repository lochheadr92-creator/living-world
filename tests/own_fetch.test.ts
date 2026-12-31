// Lab experiment: fetching the one missing material before making something (src/sim/own_making.ts). Scenes are STAGED.
import { afterEach, describe, expect, it } from 'vitest';
import { addPerson, building, done, learn, stage } from './helpers/kit';
import { deserializeWorld, serializeWorld } from '../src/app/save';
import { abortActivity, startActivity, suspendActivity } from '../src/sim/activities';
import { DAY } from '../src/sim/constants';
import { conservationReport } from '../src/sim/economy';
import { generateOptions } from '../src/sim/decision';
import { freeOf } from '../src/sim/intent';
import { FETCH_KEY, OWN_KEY, ownPull, setOwnDonors, setOwnFetch, setOwnMaking, type FetchEvent } from '../src/sim/own_making';
import { tiltPreferences } from '../src/sim/rules_327';
import { CURRENT_RULES_VERSION } from '../src/sim/rulesversion';
import { makeSource } from '../src/sim/sources';
import { hashWorld, stepWorld } from '../src/sim/world';
import type { Activity, Person, Source, World } from '../src/sim/types';

afterEach(() => { setOwnMaking('off'); setOwnFetch(false); setOwnDonors(null); });

const likes = (w: World, p: Person, e = 0.8) => {
  p.felt = { usual: { e: 0, s: 0, c: 0, n: 3 }, areas: { craft: { e, s: 0, c: 0, n: 10, at: w.tick, pace: 0, seen: 0 } }, last: [] };
};

function setup(opts: { homeWood?: number; tree?: boolean; like?: boolean } = {}) {
  const s = stage('own-fetch'), w = s.w;
  w.settings.rulesVersion = CURRENT_RULES_VERSION;
  w.settings.dynamics = 'rich';
  const traits = { sociability: 0.5, diligence: 0.5, curiosity: 0.5, generosity: 0.5, caution: 0.5 };
  const ana = addPerson(s, 'Ana', 41, 43, { age: 29, traits }), ben = addPerson(s, 'Ben', 60, 43, { age: 30, traits });
  const home = building(s, 'hut', 40, 40, ana.hhId, { wood: opts.homeWood ?? 5 });
  w.households.find((h) => h.id === ana.hhId)!.homeId = home.id;
  let tree: Source | undefined;
  if (opts.tree !== false) tree = makeSource(w, 'tree', 50, 46, 12);
  done(s);
  learn(w, ana, home);
  if (tree) learn(w, ana, tree);
  w.tick = 2 * DAY + 600;
  ana.needs = { hunger: 95, thirst: 95, energy: 95, warmth: 95, safety: 95, social: 100 };
  if (opts.like !== false) likes(w, ana);
  return { w, home, tree: tree!, ana, ben };
}
const on = () => { setOwnMaking('own'); setOwnFetch(true); };
const events = (w: World) => {
  const seen: [FetchEvent, string, number][] = [];
  w.hooks = { onOwnFetch: (_p, e, why, units) => seen.push([e, why, units]) };
  return seen;
};
const ctxOf = (w: World, p: Person) => generateOptions(w, p, true);
const option = (w: World, p: Person, key = FETCH_KEY) => ctxOf(w, p).options.find((o) => o.key === key);
function begin(w: World, p: Person, key = FETCH_KEY): Activity {
  abortActivity(w, p, 'test');
  const a = option(w, p, key)!.make!()!;
  a.data.optKey = key;
  startActivity(w, p, a);
  return a;
}
function finish(w: World, p: Person, a: Activity): void {
  for (let i = 0; i < 3000 && (p.activity === a || p.suspended === a); i++) stepWorld(w);
}

describe('who is offered a fetch', () => {
  it('nobody while the switch is off, and a left-over record holds nothing back', () => {
    setOwnMaking('own');
    const { w, ana } = setup();
    expect(option(w, ana)).toBeUndefined();
    ana.inv.wood = 3;
    ana.making = { item: 'wood', units: 3, source: 1, since: w.tick, until: w.tick + DAY, stage: 'holding', got: 3 };
    expect(freeOf(ana, 'wood')).toBe(3);
  });
  it('somebody who has come to like making, lacks only wood and knows a tree', () => {
    on();
    const { w, ana, tree } = setup();
    const o = option(w, ana)!;
    expect(o.targetId).toBe(tree.id);
    expect(o.parts.map((x) => x[0])).toContain('I like making things');
  });
  it('nobody with no sign of wanting to', () => {
    on();
    const { w, ana } = setup({ like: false });
    const seen = events(w);
    expect(option(w, ana)).toBeUndefined();
    expect(seen).toEqual([]);
    likes(w, ana, -0.5);
    expect(option(w, ana)).toBeUndefined();
  });
  it('not for a tree they do not know of, and it is recorded as wanted but blocked', () => {
    on();
    const { w, ana } = setup({ tree: false });
    const seen = events(w);
    const ctx = ctxOf(w, ana);
    expect(ctx.options.find((o) => o.key === FETCH_KEY)).toBeUndefined();
    expect(seen).toContainEqual(['wanted-blocked', 'knows of no tree with enough wood', 0]);
  });
  it('not while a promise or a plan wants the time or the wood, or with no room', () => {
    on();
    const a = setup();
    a.ana.commitments.push({ id: 1, requestId: 0, kind: 'deliver', to: a.ben.id, item: 'berries', amount: 1, siteId: 0, made: a.w.tick, deadline: a.w.tick + DAY, status: 'active' });
    expect(option(a.w, a.ana)).toBeUndefined();
    const b = setup();
    b.ana.inv.stone = 99;
    expect(option(b.w, b.ana)).toBeUndefined();
  });
  it('not when the wood is already spare', () => {
    on();
    const { w, ana } = setup({ homeWood: 20 });
    expect(option(w, ana)).toBeUndefined();
    expect(option(w, ana, OWN_KEY)).toBeDefined();
  });
});

describe('the trip', () => {
  it('cuts what is missing, keeps the house stock, and the basket is made by the ordinary route and counted once', () => {
    on();
    const { w, ana, home, tree } = setup();
    const seen = events(w);
    const before = tree.amount;
    finish(w, ana, begin(w, ana));
    expect(ana.making).toMatchObject({ stage: 'holding', got: 3 });
    expect(ana.inv.wood).toBeGreaterThanOrEqual(3);
    expect(tree.amount).toBeLessThan(before);
    expect(freeOf(ana, 'wood')).toBe((ana.inv.wood ?? 0) - 3);
    ana.needs = { hunger: 95, thirst: 95, energy: 95, warmth: 95, safety: 95, social: 100 };
    finish(w, ana, begin(w, ana, OWN_KEY));
    expect(home.store.items.basket).toBe(1);
    expect(home.store.items.wood).toBe(5);
    expect(ana.making).toBeUndefined();
    expect(seen.filter((e) => e[0] !== 'wanted-blocked').map((e) => e[0])).toEqual(['start', 'obtained', 'used']);
    expect(conservationReport(w).ok).toBe(true);
  });
  it('holds through being stopped to talk, and is let go when the trip is dropped', () => {
    on();
    const { w, ana } = setup();
    const a = begin(w, ana);
    suspendActivity(w, ana);
    expect(ana.making).toBeDefined();
    const seen = events(w);
    abortActivity(w, ana, 'staged'); // drops the held trip without ending it
    expect(ana.suspended).toBeNull();
    generateOptions(w, ana);
    expect(ana.making).toBeUndefined();
    expect(seen).toContainEqual(['released', 'the trip was lost', 0]);
    expect(a.claims.length).toBe(0);
  });
  it('that finds the tree gone is given up without teaching a dislike', () => {
    on();
    const { w, ana, tree } = setup();
    const seen = events(w);
    const a = begin(w, ana);
    const felt = JSON.stringify(ana.felt!.areas.craft);
    tree.amount = 0;
    finish(w, ana, a);
    expect(ana.making).toBeUndefined();
    expect(seen.some((e) => e[0] === 'abandoned')).toBe(true);
    expect(JSON.stringify(ana.felt!.areas.craft)).toBe(felt);
    expect(ana.taste?.areas.wood?.v ?? 0).toBe(0);
    expect(ana.cooldowns['opt:' + FETCH_KEY]).toBeGreaterThan(w.tick - 80);
    expect(ana.inv.wood ?? 0).toBe(0); // no conservation check here: emptying the tree by hand is staged outside the ledger
  });
  it('is let go when the wish goes, a promise arrives, the wood goes elsewhere, or a day passes', () => {
    on();
    const holding = () => {
      const s = setup();
      s.ana.inv.wood = 3;
      s.ana.making = { item: 'wood', units: 3, source: s.tree.id, since: s.w.tick, until: s.w.tick + DAY, stage: 'holding', got: 3 };
      return s;
    };
    const why = (change: (s: ReturnType<typeof holding>) => void) => {
      const s = holding(), seen = events(s.w);
      change(s);
      generateOptions(s.w, s.ana);
      expect(s.ana.making).toBeUndefined();
      expect(s.ana.inv.wood ?? 0).toBeLessThanOrEqual(3);
      return seen.find((e) => e[0] === 'released')?.[1];
    };
    expect(why((s) => { likes(s.w, s.ana, -0.2); })).toBe('no longer wants to');
    expect(why((s) => { s.ana.commitments.push({ id: 1, requestId: 0, kind: 'deliver', to: s.ben.id, item: 'berries', amount: 1, siteId: 0, made: s.w.tick, deadline: s.w.tick + DAY, status: 'active' }); })).toBe('a promise comes first');
    expect(why((s) => { s.ana.inv.wood = 1; })).toBe('the wood went on something else');
    expect(why((s) => { s.w.tick += DAY + 1; })).toBe('never sat down to it');
  });
  it('a saved world carries on mid-trip exactly as the one that was not saved', () => {
    on();
    const { w, ana } = setup();
    begin(w, ana);
    for (let i = 0; i < 20; i++) stepWorld(w);
    expect(ana.making).toBeDefined();
    const back = deserializeWorld(serializeWorld(w));
    for (let i = 0; i < 600; i++) { stepWorld(w); stepWorld(back); }
    expect(hashWorld(back)).toBe(hashWorld(w));
    expect(serializeWorld(back)).toBe(serializeWorld(w));
  });
});

describe('a dislike of the work still counts', () => {
  it('pulls the trip down in the ordinary ranking and nothing overrides it', () => {
    on();
    const { w, ana } = setup();
    const ctx = ctxOf(w, ana), o = ctx.options.find((x) => x.key === FETCH_KEY)!;
    ana.taste = { seq: 0, areas: { wood: { v: -90, n: 15, at: w.tick, e: 0, et: w.tick, fails: [], causes: [] } }, apps: [], credited: { pref: [] }, done: [] };
    const scored = [{ o, s: o.util }];
    w.settings.rulesVersion = 376; // the learned-taste tilt, without the 378 chooser
    tiltPreferences(ctx, scored);
    expect(scored[0].s).toBeLessThan(o.util);
  });
});

describe('the swapped signal (lab only)', () => {
  it('is read from the donor, gives nothing when the donor is gone, and leaves both records alone', () => {
    on();
    const { w, ana, ben } = setup({ like: false });
    likes(w, ben);
    const own = JSON.stringify(ben.felt);
    expect(ownPull(w, ana)).toBe(0);
    setOwnDonors(new Map([[ana.id, ben.id]]));
    expect(ownPull(w, ana)).toBeGreaterThan(0);
    expect(option(w, ana)).toBeDefined();
    expect(ana.felt).toBeUndefined();
    expect(JSON.stringify(ben.felt)).toBe(own);
    ben.alive = false;
    expect(ownPull(w, ana)).toBe(0);
  });
});
