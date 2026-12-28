// The faults an adversarial review found on 28 December 2026 (works list batches R4 to R6). Staged checks, not a spontaneous run.
import { afterEach, describe, expect, it } from 'vitest';
import { guardOption } from '../src/sim/relief';
import type { Ctx, Option } from '../src/sim/optutil';
import { escapeTo } from '../src/sim/escape';
import { REVIEW_FIX_PARTS, setReviewFix } from '../src/sim/review_fixes';
import { suspendActivity, newActivity, startActivity } from '../src/sim/activities';
import { suspendedView } from '../src/sim/inspect_observer';
import { T } from '../src/sim/types';
import type { Meal } from '../src/sim/types';
import { addPerson, building, done, site, stage } from './helpers/kit';
import { openGrievance } from '../src/sim/grievance';
import { mediate, quarrelsFor } from '../src/sim/mediation';
import { noteDeed } from '../src/sim/reputation';
import { snapshotEntity } from '../src/sim/knowledge';
import { pickNews, tellBelief } from '../src/sim/news';
import { shareConcerns } from '../src/sim/welfare';
import { mealTick } from '../src/sim/meals';
import { resetTransmissionProbe, setTransmissionProbe, teardownTransmissionProbe, transmissionData } from '../src/sim/transmission';
import { hallNewsPhase } from '../src/sim/hall_repair';
import type { Belief, Person, World } from '../src/sim/types';
import { ProjectTally } from '../scripts/lab/lab';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

afterEach(() => { for (const p of REVIEW_FIX_PARTS) setReviewFix(p, true); });
const rich = (name: string, version: number) => { const s = stage(name); s.w.settings = { ...s.w.settings, dynamics: 'rich', rulesVersion: version }; return s; };

describe('escape (R12)', () => {
  it('goes to open ground when the refuge cannot be reached, and says so when there is none', () => {
    const s = rich('escape', 374);
    const p = addPerson(s, 'Isla', 40, 40);
    const w = done(s);
    const threat = { x: 36, y: 40 };
    const open = escapeTo(w, p, threat, [{ x: 60, y: 40, score: 1, what: 'home' }], () => null);
    expect(open.what).toBe('away from it');
    expect(Math.hypot(open.x - threat.x, open.y - threat.y)).toBeGreaterThan(4);
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) if (Math.max(Math.abs(dx), Math.abs(dy)) === 1) w.terrain[(40 + dy) * w.W + 40 + dx] = T.DEEP;
    (w as unknown as { navVersion: number }).navVersion++;
    expect(escapeTo(w, p, threat, [], () => null).cornered).toBe(true);
  });
});

describe('meal (R13): a laid table is food', () => {
  function at(version = 374) {
    const s = rich('meal', version);
    const host = addPerson(s, 'Ada', 40, 40), guest = addPerson(s, 'Ben', 44, 40, { hunger: 20 });
    const w = done(s);
    const m = { id: 9001, host: host.id, placeId: 0, placeName: 'the fire', x: 41, y: 40, created: 0, at: 0, invited: [guest.id], accepted: [guest.id], arrived: [], ate: [], missed: {}, table: { bread: 1 }, servings: 1, reserved: 1, status: 'eating', end: '',
      heard: { [guest.id]: { hostName: 'Ada', placeId: 0, placeName: 'the fire', x: 41, y: 40, at: 0, heardAt: 0, from: host.id, reply: 'accepted', invited: [], accepted: [] } } } as unknown as Meal;
    w.meals.push(m);
    const ctx = { world: w, p: guest, dangers: [], collect: false } as unknown as Ctx;
    const o = { kind: 'attend_meal', key: 'attend_meal:9001', need: null, eta: 120 } as unknown as Option;
    return { w, m, ctx, o };
  }
  it('lets a hungry guest with no store go to the loaf, but not to a cancelled meal or an empty table', () => {
    const f = at();
    expect(guardOption(f.ctx, f.o, null, null)).toMatchObject({ why: expect.not.stringContaining('food') });
    const empty = at(); empty.m.table = {};
    expect(guardOption(empty.ctx, empty.o, null, null).ok).toBe(false);
    const off = at(); off.m.status = 'cancelled';
    expect(guardOption(off.ctx, off.o, null, null).ok).toBe(false);
    const old = at(373);
    expect(guardOption(old.ctx, old.o, null, null).ok).toBe(false);
  });
});

describe('work put aside (R16)', () => {
  it('shows what was kept and when it stopped', () => {
    const s = rich('aside', 374);
    const p = addPerson(s, 'Cara', 40, 40);
    const w = done(s);
    w.tick = 100;
    startActivity(w, p, newActivity(w, p, { kind: 'rest', label: 'Resting', goal: 'to rest', need: 'energy', spotX: p.x, spotY: p.y, here: true, utility: 1, maxTicks: 900 }));
    p.activity!.duration = 34; p.activity!.progress = 31;
    w.tick = 700;
    suspendActivity(w, p);
    const view = suspendedView(w, p)!;
    expect(view.progress).toBeCloseTo(31 / 34);
    expect(view.since).toMatch(/^Put aside /);
  });
});

const like = (a: Person, b: Person, aff: number, trust = 20) => { a.relations[b.id] = { affinity: aff, trust, familiarity: 20, lastMet: 0, kin: '', avoidUntil: 0, debt: 0, history: [], grievance: null, settledAt: 0 }; };

describe('mediator (R17)', () => {
  function scene(version = 375) {
    const s = rich('mediator', version);
    const c = addPerson(s, 'Cy', 40, 40), a = addPerson(s, 'Ann', 41, 40), b = addPerson(s, 'Bo', 70, 40), d = addPerson(s, 'Dee', 44, 40);
    const w = done(s);
    for (const [x, y] of [[c, a], [c, b], [a, c], [b, c]] as const) like(x, y, 40, 40);
    openGrievance(w, a, b, 'refusal', 'we argued', 30);
    openGrievance(w, b, a, 'refusal', 'we argued', 30);
    w.tick += 500;
    return { w, a, b, c, d };
  }
  it('needs to have heard of this quarrel, not of another one, and kinship alone tells nothing', () => {
    const r = scene();
    r.c.relations[r.a.id].kin = 'sibling';
    expect(quarrelsFor(r.w, r.c)).toEqual([]);
    noteDeed(r.w, r.c, r.a, 'quarrelsome', 'another row', true, undefined, undefined, r.d.id);
    expect(quarrelsFor(r.w, r.c)).toEqual([]);
    noteDeed(r.w, r.c, r.a, 'quarrelsome', 'this row', true, undefined, undefined, r.b.id);
    expect(quarrelsFor(r.w, r.c).map((q) => [q.a.id, q.b.id])).toContainEqual([r.a.id, r.b.id]);
    const old = scene(374);
    old.c.relations[old.a.id].kin = 'sibling';
    expect(quarrelsFor(old.w, old.c).length).toBeGreaterThan(0);
  });
  it('does not move the grievance of somebody who is not there', () => {
    for (let seed = 0; seed < 60; seed++) {
      const r = scene();
      r.w.tick += seed * 16;
      const before = r.b.relations[r.a.id].grievance!.weight;
      const out = mediate(r.w, r.c, r.a, r.b);
      expect(r.b.relations[r.a.id].grievance!.weight).toBe(before);
      expect(out).not.toBe('peace');
    }
  });
});

describe('site wait (R18)', () => {
  it('remembers when a site had been worked as of the sighting', () => {
    const s = rich('wait', 375);
    const p = addPerson(s, 'Ed', 40, 40);
    const st = site(s, 'hut', 45, 45, p.hhId, p.id);
    const w = done(s);
    w.tick = 5000; st.createdTick = 100; st.lastWorkTick = 900;
    expect(snapshotEntity(w, st, w.tick)!.worked).toBe(900);
  });
});

describe('hall talk (R19)', () => {
  const run = (version: number, indoors: number) => {
    const s = rich('hall', version);
    const S = addPerson(s, 'Fay', 41, 41), L = addPerson(s, 'Gil', 42, 41);
    const h = building(s, 'hall', 40, 40);
    const w = done(s);
    S.x = h.x + h.w / 2; S.y = h.y + h.h / 2; L.x = S.x + 1; L.y = S.y;
    if (indoors) L.indoors = indoors;
    resetTransmissionProbe(); setTransmissionProbe(true);
    w.tick = hallNewsPhase(w) + 90 * 5;
    mealTick(w);
    const met = transmissionData().contacts.filter((c) => c.channel === 'hall').length;
    teardownTransmissionProbe();
    return met;
  };
  it('does not reach through a closed door', () => {
    expect(run(374, 999)).toBeGreaterThan(0);
    expect(run(375, 999)).toBe(0);
    expect(run(375, 0)).toBeGreaterThan(0);
  });
});

describe('worse water (R20)', () => {
  it('gets past the repeat filter once, and an unchanged report does not', () => {
    const s = rich('water', 375);
    const S = addPerson(s, 'Hal', 40, 40), L = addPerson(s, 'Ivy', 41, 40);
    const w = done(s);
    w.tick = 3000;
    const shore = { id: 7000001, kind: 'water', x: 70, y: 70, amount: 1, max: 1, seen: 2990, src: 'seen', from: S.id, learned: 2990, waterSupply: 'low' } as unknown as Belief;
    S.beliefs[shore.id] = shore; (S.bykind.water ??= []).push(shore.id);
    expect(pickNews(w, S, L, 3).map((b) => b.id)).toContain(shore.id);
    tellBelief(w, S, L, shore);
    w.tick += 50;
    expect(pickNews(w, S, L, 3).map((b) => b.id)).not.toContain(shore.id);
    shore.waterSupply = 'dry'; shore.seen = w.tick;
    expect(pickNews(w, S, L, 3).map((b) => b.id)).toContain(shore.id);
    tellBelief(w, S, L, shore);
    w.tick += 50; shore.seen = w.tick;
    expect(pickNews(w, S, L, 3).map((b) => b.id)).not.toContain(shore.id);
  });
});

describe('first witness (R21)', () => {
  it('stays with a worry passed on twice', () => {
    const s = rich('witness', 375);
    const A = addPerson(s, 'Jo', 40, 40), B = addPerson(s, 'Kit', 41, 40), C = addPerson(s, 'Lu', 42, 40), who = addPerson(s, 'Mo', 60, 60);
    const w = done(s);
    w.tick = 500;
    for (const x of [B, C]) like(x, who, 40);
    A.concerns.push({ about: who.id, kind: 'hungry', seen: 490, src: 'seen', from: A.id, checked: -99999 });
    who.needs.hunger = 10;
    expect(shareConcerns(w, A, B)).toBe(1);
    expect(shareConcerns(w, B, C)).toBe(1);
    expect(C.concerns[0]).toMatchObject({ from: B.id, first: A.id });
  });
});

describe('the lab counts one world once', () => {
  it('refuses a copy of a save under another name (R23)', () => {
    const dir = mkdtempSync(join(tmpdir(), 'lw-copy-'));
    for (const n of ['a', 'b']) writeFileSync(join(dir, n + '.save.json'), '{}');
    const r = spawnSync(process.execPath, ['scripts/lab.mjs', '--saves', `${join(dir, 'a.save.json')},${join(dir, 'b.save.json')}`, '--out', join(dir, 'out')], { encoding: 'utf8' });
    expect(r.status).not.toBe(0);
    expect(r.stderr).toContain('is the same save as');
  });
  it('does not count requests a loaded world already had (R24)', () => {
    const s = rich('tally', 375);
    const p = addPerson(s, 'Nia', 40, 40);
    const w = done(s);
    w.requests.push({ id: 1, from: p.id, to: 0, planId: 3, delivered: 4 } as unknown as World['requests'][number]);
    const t2 = new ProjectTally();
    t2.skipExisting(w);
    t2.tick(w);
    expect([t2.asks, t2.units]).toEqual([0, 0]);
    w.requests.push({ id: 2, from: p.id, to: 0, planId: 3, delivered: 2 } as unknown as World['requests'][number]);
    t2.tick(w);
    expect([t2.asks, t2.units]).toEqual([1, 2]);
  });
});

it('the lab can remove the review fixes, together or one part at a time', async () => {
  const { parseIntervention } = await import('../scripts/lab/lab');
  const { REVIEW_FIX_PARTS } = await import('../src/sim/review_fixes');
  for (const arm of ['rich-no-review-fixes', ...REVIEW_FIX_PARTS.map((k) => 'rich-no-review-fixes-' + k)]) expect(parseIntervention(arm).spec).toBe(arm);
});
