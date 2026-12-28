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
import { addPerson, done, stage } from './helpers/kit';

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
    w.navVersion++;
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
