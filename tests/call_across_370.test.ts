// Rules 370: people call across before walking over to somebody. Staged checks, not a spontaneous run.
import { afterEach, describe, expect, it } from 'vitest';
import { parseIntervention } from '../scripts/lab/lab';
import { deserializeWorld, serializeWorld } from '../src/app/save';
import { newActivity, startActivity } from '../src/sim/activities';
import { CALL_REACH, nod, nodded, setCallAcross } from '../src/sim/call_across';
import { perceive } from '../src/sim/perception';
import { callAcross } from '../src/sim/social';
import type { ConvPurpose, Person, World } from '../src/sim/types';
import { stepWorld } from '../src/sim/world';
import { addPerson, done, stage } from './helpers/kit';

afterEach(() => setCallAcross(true));

/** Ada sets out for a word with Bo, `gap` tiles away. Bo is easy or hard to stop. */
function meet(o: { version?: number; gap?: number; willing?: boolean; purpose?: ConvPurpose; hunger?: number } = {}) {
  const s = stage('call-across');
  s.w.settings = { ...s.w.settings, dynamics: 'rich', rulesVersion: o.version ?? 370 };
  const ada = addPerson(s, 'Ada', 30, 40, { hunger: o.hunger ?? 90, thirst: 90, energy: 90 });
  const bo = addPerson(s, 'Bo', 30 + (o.gap ?? 6), 40, { hunger: 90, thirst: 90, energy: 90, traits: { sociability: o.willing === false ? 0 : 1 } });
  const w = done(s);
  w.animals.length = 0;
  w.tick = 1200;
  bo.activity = newActivity(w, bo, { kind: o.willing === false ? 'sleep' : 'wander', label: 'At something', goal: 'a stage', here: true, maxTicks: 4000, minCommit: 4000 });
  bo.activity.phase = 'work';
  if (o.willing === false) bo.activity.kind = 'defend';
  perceive(w, ada);
  startActivity(w, ada, newActivity(w, ada, { kind: 'socialize', label: 'Going to talk', goal: 'a chat', targetId: bo.id, targetType: 'person', tx: bo.x, ty: bo.y, spotX: bo.x - 1.35, spotY: bo.y, maxTicks: 600, minCommit: 200, data: { purpose: o.purpose ?? 'chat', conv: {} } }));
  return { w, ada, bo };
}
const setOut = (p: Person): boolean => p.activity?.kind === 'socialize';
/** the answer turns on a draw that changes every 16 ticks: call at one that gives the answer wanted */
function until(want: 'yes' | 'no', o: Parameters<typeof meet>[0] = {}) {
  for (let i = 0; i < 400; i++) {
    const m = meet({ ...o, willing: want === 'yes' ? o.willing ?? true : false });
    m.w.tick += i * 16;
    callAcross(m.w, m.ada);
    if (want === 'yes' ? nodded(m.w, m.ada, m.bo) : !nodded(m.w, m.ada, m.bo)) return m;
  }
  throw new Error('no such answer in 400 draws');
}
const steps = (w: World, n: number, stop: () => boolean): number => { for (let i = 0; i < n; i++) { if (stop()) return i; stepWorld(w); } return n; };

describe('rules 370: calling across', () => {
  it('a shake of the head ends it where they stand, and the same person is let be for a while', () => {
    const { w, ada, bo } = until('no');
    expect(setOut(ada)).toBe(false);
    expect([ada.x, ada.y]).toEqual([30, 40]);
    expect(ada.wave).toBeGreaterThan(w.tick);
    expect(ada.cooldowns['talk' + bo.id]).toBeGreaterThan(w.tick);
    expect(ada.log.some((l) => /^Wanted a word with Bo, who /.test(l.text))).toBe(true);
  });

  it('a nod is kept: both raise a hand, and the talk is held on arrival without a second answer', () => {
    const { w, ada, bo } = until('yes');
    expect([ada.wave > w.tick, bo.wave > w.tick, setOut(ada)]).toEqual([true, true, true]);
    bo.traits.sociability = 0; // asked again now, he would be hard to stop
    steps(w, 200, () => !!ada.convId);
    expect(ada.convId).toBeGreaterThan(0);
    expect(ada.convId).toBe(bo.convId);
    expect(nodded(w, ada, bo)).toBe(false);
  });

  it('a warning and somebody plainly starving go over whatever the answer', () => {
    for (const o of [{ purpose: 'warn' as const }, { hunger: 20 }]) {
      const { ada } = until('no', o);
      expect(setOut(ada)).toBe(true);
      expect(ada.activity!.data.called).toBeDefined();
    }
  });

  it('nobody calls to somebody out of sight or hearing, or right beside them, or twice', () => {
    for (const gap of [CALL_REACH + 1, 2]) {
      const { w, ada } = meet({ gap });
      callAcross(w, ada);
      expect(ada.activity!.data.called).toBeUndefined();
    }
    const { w, ada, bo } = meet();
    ada.seen = [];
    callAcross(w, ada);
    expect(ada.activity!.data.called).toBeUndefined();
    const again = until('yes');
    const at = again.ada.activity!.data.called;
    again.w.tick += 5;
    callAcross(again.w, again.ada);
    expect(again.ada.activity!.data.called).toBe(at);
    expect(bo.wave).toBeLessThanOrEqual(w.tick);
  });

  it('somebody walking past close by waits for the one they nodded to', () => {
    for (let i = 0; i < 400; i++) {
      const { w, ada, bo } = meet({ gap: 3.5 });
      bo.activity!.phase = 'travel';
      w.tick += i * 16;
      callAcross(w, ada);
      if (!nodded(w, ada, bo)) continue;
      expect(bo.cooldowns.pause).toBeGreaterThan(w.tick);
      return;
    }
    throw new Error('never nodded');
  });

  it('does nothing below 370 or with the switch off, and an unkept nod runs out', () => {
    for (const version of [369, 370]) {
      if (version === 370) setCallAcross(false);
      const { w, ada } = meet({ version });
      callAcross(w, ada);
      expect([setOut(ada), ada.activity!.data.called]).toEqual([true, undefined]);
      setCallAcross(true);
    }
    const { w, ada, bo } = meet();
    nod(w, ada, bo, 10);
    expect(nodded(w, ada, bo)).toBe(true);
    w.tick += 10;
    expect(nodded(w, ada, bo)).toBe(false);
  });

  it('a reload with a nod outstanding carries on the same', () => {
    const { w } = until('yes');
    const back = deserializeWorld(serializeWorld(w));
    for (let i = 0; i < 200; i++) { stepWorld(w); stepWorld(back); }
    expect(serializeWorld(back)).toBe(serializeWorld(w));
  });

  it('has a removal arm', () => expect(parseIntervention('rich-no-call-across').spec).toBe('rich-no-call-across'));
});
