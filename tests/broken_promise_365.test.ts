import { afterEach, describe, expect, it } from 'vitest';
import { outcomeReportScene } from './helpers/promise_outcomes';
import { setBrokenPromise, hearLapse, lapseOf, promiseDoubt } from '../src/sim/broken_promise';
import { wantsAmends } from '../src/sim/grievance';
import { adjustRel } from '../src/sim/relations';
import { generateOptions, rankOptions } from '../src/sim/decision';
import { startActivity } from '../src/sim/activities';
import { stepWorld } from '../src/sim/world';
import { setExternalController } from '../src/sim/external';
import { deadlineOutcome } from '../src/sim/promise_outcomes';
import type { Commitment } from '../src/sim/types';

afterEach(() => setBrokenPromise(true));

it('reads what kind of lapse was reported', () => {
  expect(lapseOf('interrupted', 'put aside')).toBe('own needs');
  expect(lapseOf('failed', 'no way to get there')).toBe('tried');
  expect(lapseOf('expired', 'only 25% was done in time')).toBe('part done');
  expect(lapseOf('expired', 'not completed in time; cause not established')).toBe('no cause');
  expect(lapseOf('fulfilled', '')).toBeNull();
});

const scene = () => {
  const f = outcomeReportScene();
  f.w.settings.rulesVersion = 365;
  adjustRel(f.parent, f.helper.id, f.w.tick, { trust: 40 });
  return { ...f, trust: () => f.parent.relations[f.helper.id].trust };
};

it('costs more when no reason is given, and only then leaves something to put right', () => {
  const tried = scene();
  const before = tried.trust();
  hearLapse(tried.w, tried.helper, tried.parent, 'failed', 'no way to get there');
  expect(before - tried.trust()).toBeCloseTo(2);
  expect(wantsAmends(tried.w, tried.helper, tried.parent)).toBe(false);

  const silent = scene();
  const start = silent.trust();
  hearLapse(silent.w, silent.helper, silent.parent, 'expired', 'not completed in time; cause not established');
  expect(start - silent.trust()).toBeCloseTo(6);
  expect(wantsAmends(silent.w, silent.helper, silent.parent)).toBe(true);
  expect(silent.parent.relations[silent.helper.id].grievance).toBeFalsy();
});

describe('why a promise stalled is remembered until the deadline', () => {
  type Stall = Pick<Commitment, 'setAside' | 'blocked' | 'blockedAt' | 'attempt'>;
  /** how it ended, and what the other person's trust lost on hearing of it */
  const ended = (stall: (now: number) => Stall, rules = 365) => {
    const f = scene();
    f.w.settings.rulesVersion = rules;
    const c = { id: 1, requestId: 1, kind: 'deliver', to: f.parent.id, item: 'bread', amount: 2, siteId: 0, made: 0, deadline: f.w.tick, status: 'active', ...stall(f.w.tick) } as Commitment;
    deadlineOutcome(f.w, c, 0);
    f.w.settings.rulesVersion = 365;
    const before = f.trust();
    hearLapse(f.w, f.helper, f.parent, c.status, c.reason!);
    return { status: c.status, lost: Math.round((before - f.trust()) * 100) / 100, owes: wantsAmends(f.w, f.helper, f.parent) };
  };
  const at = (n: number) => [899, 901, 2000].map((ago) => ended((now) => ({ setAside: now - ago }), n));

  it('costs the same however long before the deadline the promise was put aside', () => {
    for (const r of at(365)) expect(r).toEqual({ status: 'interrupted', lost: 1, owes: false });
  });

  it('costs the same however long before the deadline it was found impossible', () => {
    for (const ago of [599, 601, 2000]) expect(ended((now) => ({ blocked: 'no way in', blockedAt: now - ago }))).toEqual({ status: 'failed', lost: 2, owes: false });
  });

  it('goes by the last thing that stopped them', () => {
    expect(ended((now) => ({ setAside: now - 2000, blocked: 'no way in', blockedAt: now - 1000 })).status).toBe('failed');
    expect(ended((now) => ({ setAside: now - 1000, blocked: 'no way in', blockedAt: now - 2000 })).status).toBe('interrupted');
  });

  it('still has no reason to give when nothing ever stopped them', () => {
    expect(ended(() => ({}))).toEqual({ status: 'expired', lost: 6, owes: true });
  });

  it('keeps the old windows below rules 365 and with the switch off', () => {
    expect(at(364).map((r) => r.status)).toEqual(['interrupted', 'expired', 'expired']);
    setBrokenPromise(false);
    expect(at(365).map((r) => r.status)).toEqual(['interrupted', 'expired', 'expired']);
  });
});

it('doubts somebody only after a reported lapse with no reason', () => {
  const f = scene();
  const memory = { requestId: f.request.id, otherId: f.helper.id, role: 'asker', outcome: 'expired', reason: '', tick: f.w.tick } as NonNullable<typeof f.parent.socialMemory>[number];
  (f.parent.socialMemory ??= []).push(memory);
  expect(promiseDoubt(f.w, f.parent, f.helper.id)).toBe(0);
  memory.outcome = 'expired';
  memory.reason = 'Sam reported: not completed in time; cause not established';
  memory.resolution = { source: 'helper report', tick: f.w.tick, from: f.helper.id, resolvedAt: f.w.tick, commitmentId: 1 };
  expect(promiseDoubt(f.w, f.parent, f.helper.id)).toBe(3);
});

it('is felt through the helper report, once', () => {
  const f = scene();
  const before = f.trust();
  const o = rankOptions(generateOptions(f.w, f.helper, true, true)).find((o) => o.tag === 'report')!;
  f.helper.cooldowns.pause = 0;
  startActivity(f.w, f.helper, o.make!()!);
  const restore = setExternalController({ controls: (_w, p) => p.id === f.helper.id, choose: (_w, _p, _c, ranked) => ({ kind: 'pick', key: ranked[0].key }) });
  try { for (let n = 0; n < 400 && !f.parent.socialMemory?.some((m) => m.resolution); n++) stepWorld(f.w); } finally { restore(); }
  expect(f.parent.socialMemory?.find((m) => m.requestId === f.request.id)?.resolution?.source).toBe('helper report');
  expect(f.parent.relations[f.helper.id].history.filter((h) => h.text.includes('did not keep a promise: tried'))).toHaveLength(1);
  expect(before - f.trust()).toBeGreaterThan(0);
});

it('does nothing when switched off or before rules 365', () => {
  for (const off of [true, false]) {
    const f = scene();
    if (off) setBrokenPromise(false); else f.w.settings.rulesVersion = 364;
    const before = f.trust();
    hearLapse(f.w, f.helper, f.parent, 'expired', 'not completed in time; cause not established');
    expect(f.trust()).toBe(before);
    expect(wantsAmends(f.w, f.helper, f.parent)).toBe(false);
    setBrokenPromise(true);
  }
});
