// Rules 304 (the next granary): src/sim/next_granary.ts, read in production.ts optGranaryStore.
// Every situation here is STAGED. It shows the mechanism (what the person remembers, which granary is offered, what the switches and the older
// rules do). It is not evidence that the change helps; that is the measured experiment (`docs/NEXT_GRANARY.md`).
import { afterEach, describe, expect, it } from 'vitest';
import { parseIntervention } from '../scripts/lab/lab';
import { startActivity, stepActivity } from '../src/sim/activities';
import { generateOptions } from '../src/sim/decision';
import { conservationReport, roomFor, snapshotInitial, weightOf } from '../src/sim/economy';
import { storeCapOf } from '../src/sim/farm_scale';
import { observe } from '../src/sim/knowledge';
import { granaryToOffer, hasNextGranary, nextGranaryOn, rememberedFull, setNextGranary } from '../src/sim/next_granary';
import { CURRENT_RULES_VERSION, SUPPORTED_RULES_VERSIONS } from '../src/sim/rulesversion';
import type { Belief, Building, Person, World } from '../src/sim/types';
import { addPerson, building, done, stage } from './helpers/kit';

afterEach(() => setNextGranary(true));

/** Hana, fed and carrying grain, a granary A near her and a granary B farther away, both of which she has been to (staged). */
function scene(version = CURRENT_RULES_VERSION, o: { fillNear?: boolean; fillFar?: boolean; seeNearFull?: boolean } = {}) {
  const s = stage('next-granary'), w = s.w;
  w.settings.dynamics = 'rich';
  w.settings.rulesVersion = version;
  const p = addPerson(s, 'Hana', 40.5, 40.5, { age: 32, hunger: 100, thirst: 100, energy: 100, traits: { diligence: 0.5, generosity: 0.4, curiosity: 0.2, sociability: 0.5 }, inv: { grain: 10 } });
  const home = building(s, 'hut', 36, 36, p.hhId, {});
  w.households.find((h) => h.id === p.hhId)!.homeId = home.id;
  const near = building(s, 'granary', 44, 40, 0, {});
  const far = building(s, 'granary', 30, 40, 0, {});
  if (o.fillNear) fill(near);
  if (o.fillFar) fill(far);
  done(s);
  w.tick = 1000;
  for (const e of [home, near, far]) observe(w, p, e);
  return { s, w, p, home, near, far };
}
function fill(b: Building): void { b.store.items.grain = (b.store.items.grain ?? 0) + roomFor(b.store.items, b.store.cap, 'grain'); }
const beliefOf = (p: Person, b: Building): Belief => p.beliefs[b.id];
const depositTarget = (w: World, p: Person): number | undefined => generateOptions(w, p, true, true).options.find((o) => o.kind === 'deposit' && /granary/.test(o.label) && /grain/.test(o.label))?.targetId;
function finish(w: World, p: Person, limit = 2500): void { for (let n = 0; n < limit && p.activity; n++) { w.tick++; stepActivity(w, p); } }

describe('rules 304: the next granary', () => {
  it('is a supported current version and has a lab arm', () => {
    expect(SUPPORTED_RULES_VERSIONS).toContain(304);
    expect(CURRENT_RULES_VERSION).toBeGreaterThanOrEqual(304);
    expect(parseIntervention('rich-no-next-granary').spec).toBe('rich-no-next-granary');
  });

  it('a granary is remembered as full when the weight remembered of it meets its capacity, and not before', () => {
    const x = scene(CURRENT_RULES_VERSION, { fillNear: true });
    const cap = storeCapOf(x.w, 'granary');
    expect(weightOf(x.near.store.items)).toBe(cap);
    expect(rememberedFull(x.w, beliefOf(x.p, x.near)), 'looked full when she saw it').toBe(true);
    expect(rememberedFull(x.w, beliefOf(x.p, x.far)), 'looked empty').toBe(false);
    // nearly full is not full: one unit short of the cap the glance does not raise the remembered weight
    x.far.store.items.grain = cap - 1;
    observe(x.w, x.p, x.far);
    expect(rememberedFull(x.w, beliefOf(x.p, x.far))).toBe(false);
    // the same granary seen again with a unit of room read as full no more
    x.near.store.items.grain = (x.near.store.items.grain ?? 0) - 5;
    observe(x.w, x.p, x.near);
    expect(rememberedFull(x.w, beliefOf(x.p, x.near))).toBe(false);
  });

  it('chooses the nearest granary not remembered as full; if every one is remembered full, the nearest, as before', () => {
    const x = scene(CURRENT_RULES_VERSION, { fillNear: true });
    const facs = [{ b: beliefOf(x.p, x.near) }, { b: beliefOf(x.p, x.far) }]; // nearest first
    expect(granaryToOffer(x.w, facs)).toBe(facs[1]);
    fill(x.far); observe(x.w, x.p, x.far);
    const both = [{ b: beliefOf(x.p, x.near) }, { b: beliefOf(x.p, x.far) }]; // a sight replaces the belief
    expect(granaryToOffer(x.w, both), 'both remembered full').toBe(both[0]);
    const roomy = scene();
    const rf = [{ b: beliefOf(roomy.p, roomy.near) }, { b: beliefOf(roomy.p, roomy.far) }];
    expect(granaryToOffer(roomy.w, rf), 'neither full').toBe(rf[0]);
    expect(granaryToOffer(roomy.w, [])).toBeUndefined();
  });

  it('offers the farther granary when the nearest one is remembered as full, and the nearest otherwise', () => {
    const x = scene(CURRENT_RULES_VERSION, { fillNear: true });
    expect(hasNextGranary(x.w)).toBe(true);
    expect(depositTarget(x.w, x.p)).toBe(x.far.id);
    const open = scene();
    expect(depositTarget(open.w, open.p), 'no granary remembered as full: the nearest').toBe(open.near.id);
  });

  it('does nothing in a world below 304, with the switch thrown, or in an authored world', () => {
    const old = scene(303, { fillNear: true });
    expect(hasNextGranary(old.w)).toBe(false);
    expect(depositTarget(old.w, old.p), 'as before 304: the full nearest one').toBe(old.near.id);
    setNextGranary(false);
    expect(nextGranaryOn()).toBe(false);
    const off = scene(CURRENT_RULES_VERSION, { fillNear: true });
    expect(depositTarget(off.w, off.p)).toBe(off.near.id);
    setNextGranary(true);
    const auth = scene(CURRENT_RULES_VERSION, { fillNear: true });
    auth.w.settings.dynamics = 'authored';
    expect(hasNextGranary(auth.w)).toBe(false);
  });

  it('the first visit to a full granary is still refused; the next offer is the other granary, which takes the grain', () => {
    // she has not seen the nearest one full: her belief says it has room (it was empty when she saw it), and then it filled
    const x = scene();
    snapshotInitial(x.w);
    fill(x.near);
    snapshotInitial(x.w); // the accounting starts from the staged state
    expect(rememberedFull(x.w, beliefOf(x.p, x.near))).toBe(false);
    expect(depositTarget(x.w, x.p), 'she believes the nearest has room').toBe(x.near.id);
    const first = generateOptions(x.w, x.p, true, true).options.find((o) => o.kind === 'deposit' && o.targetId === x.near.id)!;
    startActivity(x.w, x.p, first.make!()!);
    finish(x.w, x.p);
    expect(x.p.lastResult?.outcome).toBe('failed');
    expect(x.p.lastResult?.detail).toBe('no room');
    expect(rememberedFull(x.w, beliefOf(x.p, x.near)), 'standing at its door she saw it full').toBe(true);
    x.p.cooldowns = {};
    expect(depositTarget(x.w, x.p), 'now the other one').toBe(x.far.id);
    const second = generateOptions(x.w, x.p, true, true).options.find((o) => o.kind === 'deposit' && o.targetId === x.far.id)!;
    startActivity(x.w, x.p, second.make!()!);
    finish(x.w, x.p);
    expect(x.p.lastResult?.outcome).toMatch(/success|partial/);
    expect(x.far.store.items.grain ?? 0).toBeGreaterThan(0);
    expect(conservationReport(x.w).ok).toBe(true);
  });

  it('a granary remembered as full that has been drawn down is offered again once she has seen it again', () => {
    const x = scene(CURRENT_RULES_VERSION, { fillNear: true });
    expect(depositTarget(x.w, x.p)).toBe(x.far.id);
    x.near.store.items.grain = 100; // drawn down while she was away: she cannot know it
    expect(depositTarget(x.w, x.p), 'she still remembers it full').toBe(x.far.id);
    observe(x.w, x.p, x.near); // she passes close enough to see it
    expect(depositTarget(x.w, x.p), 'seen again with room: the nearest once more').toBe(x.near.id);
  });

  it('the choice reads only what she remembers: a far granary that has since filled is still offered', () => {
    const x = scene(CURRENT_RULES_VERSION, { fillNear: true });
    fill(x.far); // filled after she saw it empty: nothing tells her
    expect(depositTarget(x.w, x.p)).toBe(x.far.id);
  });
});
