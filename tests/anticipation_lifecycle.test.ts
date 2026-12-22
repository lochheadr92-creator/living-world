import { describe, expect, it } from 'vitest';
import { parseIntervention } from '../scripts/lab/lab';
import { addPerson, building, done, learn, stage } from './helpers/kit';
import { deserializeWorld, serializeWorld } from '../src/app/save';
import { handlerOf } from '../src/sim/activities';
import { generateOptions } from '../src/sim/decision';
import { knownGathering, learnGathering } from '../src/sim/gathering_knowledge';
import { thoughtsOf } from '../src/sim/mood';
import { callOccasion } from '../src/sim/occasions';
import { anticipationTick, describeAnticipation, tiltAnticipation } from '../src/sim/rules_329';

// Staged. Use ordinary knowledge, attendance options and the physical admission check.
function scene(age = 35) {
  const s = stage('looking-forward');
  const w = s.w;
  w.settings.dynamics = 'rich';
  w.settings.rulesVersion = 329;
  const fire = building(s, 'fire', 40, 43);
  const p = addPerson(s, 'Ada', 41, 44, { age, hunger: 95, thirst: 95, energy: 95 });
  const q = addPerson(s, 'Bo', 42, 44, { age: 36 });
  done(s);
  learn(w, p, fire);
  p.needs.warmth = p.needs.safety = 95;
  w.tick = 1200;
  const o = callOccasion(w, 'feast', [])!;
  o.at = w.tick + 120;
  o.until = o.at + 600;
  learnGathering(w, p, o, 'told', q.id);
  const lines = () => describeAnticipation(w, p);
  const lifts = () => thoughtsOf(w, p).filter(t => t.why.includes('looking forward'));
  return { w, p, o, lines, lifts };
}

describe('the end of an expectation', () => {
  it('lets a child see a gathering without expecting an attendance action they cannot take', () => {
    const { w, p, o, lines, lifts } = scene(4);
    delete p.knownGatherings;
    w.tick = o.at;
    o.status = 'gathering';
    learnGathering(w, p, o, 'saw');
    expect(knownGathering(p, o.id)?.route).toBe('saw');
    expect(generateOptions(w, p, true, true).options.some(x => x.kind === 'attend')).toBe(false);
    anticipationTick(w, p);
    expect(lines()).toEqual([]);
    expect(lifts()).toEqual([]);
    w.tick = o.until + 1;
    anticipationTick(w, p);
    expect(p.mood?.thoughts.some(t => t.kind === 'missed_gathering') ?? false).toBe(false);
  });

  it('removes only anticipation and leaves the invitation intact on the registered lab arm', () => {
    const { w, p, o, lines } = scene();
    const restore = parseIntervention('rich-no-329').install!();
    try {
      anticipationTick(w, p);
      expect(p.looking).toBeUndefined();
      expect(p.knownGatherings?.[0].id).toBe(o.id);
      expect(generateOptions(w, p, true, true).options.some(x => x.key === 'attend:' + o.id)).toBe(true);
    } finally { restore(); }
    anticipationTick(w, p);
    expect(lines()[0]).toContain('Bo told me');
  });

  it('gives one short, personal lift and never puts a trip ahead of care or a promise', () => {
    const a = scene(), b = scene();
    a.p.traits.sociability = 1;
    b.p.traits.sociability = 0;
    for (const { w, p } of [a, b]) anticipationTick(w, p);
    expect(a.lifts()[0].value).toBeGreaterThan(b.lifts()[0].value);
    const { w, p, o, lifts } = a;
    w.tick += 60;
    anticipationTick(w, p);
    w.tick += 30;
    expect(lifts()).toEqual([]);
    w.tick += 30;
    anticipationTick(w, p);
    expect(lifts()).toEqual([]);
    const ctx = generateOptions(w, p, true, true);
    const opt = ctx.options.find(x => x.key === 'attend:' + o.id)!;
    for (const kind of ['care', 'fulfill'] as const) {
      const ranked = [{ o: opt, s: 10 }, { o: { ...opt, kind }, s: 11 }];
      tiltAnticipation(ctx, ranked);
      expect(ranked[0].s).toBe(10);
    }
  });

  it('can forget and learn the same gathering another way between staggered checks', () => {
    const { w, p, o, lines } = scene();
    anticipationTick(w, p);
    w.tick++;
    delete p.knownGatherings;
    learnGathering(w, p, o, 'invited', w.persons[1].id);
    expect(lines()).toEqual([]);
    const back = deserializeWorld(serializeWorld(w));
    const guest = back.persons.find(x => x.id === p.id)!;
    anticipationTick(back, guest);
    expect(describeAnticipation(back, guest)[0]).toContain('invited');
  });

  it('settles on actual admission and stays settled across a save while the feast is still open', () => {
    const { w, p, o, lines, lifts } = scene();
    anticipationTick(w, p);
    expect(lines()).toHaveLength(1);
    w.tick = o.at;
    o.status = 'gathering';
    anticipationTick(w, p);
    const ctx = generateOptions(w, p, true, true);
    const opt = ctx.options.find(x => x.key === 'attend:' + o.id)!;
    const a = opt.make!()!;
    expect(lines()).toHaveLength(1);
    handlerOf('attend')!.begin!(w, p, a);
    expect(o.attended).toContain(p.id);
    expect(lines()).toEqual([]);
    expect(lifts()).toEqual([]);
    const back = deserializeWorld(serializeWorld(w));
    const guest = back.persons.find(x => x.id === p.id)!;
    back.tick += 60;
    anticipationTick(back, guest);
    expect(describeAnticipation(back, guest)).toEqual([]);
    back.tick = o.until + 1;
    anticipationTick(back, guest);
    expect(guest.mood?.thoughts.some(t => t.kind === 'missed_gathering')).toBe(false);
  });

  it('does not learn early or keep a stale score or inspector line after losing the source', () => {
    const { w, p, o, lines } = scene();
    p.knownGatherings![0].learned++;
    anticipationTick(w, p);
    expect(lines()).toEqual([]);
    w.tick++;
    anticipationTick(w, p);
    const ctx = generateOptions(w, p, true, true);
    const opt = ctx.options.find(x => x.key === 'attend:' + o.id)!;
    expect(opt).toBeDefined();
    delete p.knownGatherings;
    const ranked = [{ o: opt, s: 10 }];
    tiltAnticipation(ctx, ranked);
    expect(ranked[0].s).toBe(10);
    expect(lines()).toEqual([]);
  });

  it('expires exactly at closing, even between the staggered checks', () => {
    const { w, p, o, lifts, lines } = scene();
    w.tick = o.until - 70;
    anticipationTick(w, p);
    w.tick += 60;
    anticipationTick(w, p);
    w.tick = o.until;
    expect(lines()).toEqual([]);
    expect(lifts()).toEqual([]);
    anticipationTick(w, p);
    expect(p.mood?.thoughts.filter(t => t.kind === 'missed_gathering')).toHaveLength(1);
  });

  it('does not turn other people’s private affinity or unseen stores into anticipation', () => {
    for (const kind of ['respected', 'stocked'] as const) {
      const { w, p, lines } = scene();
      delete p.knownGatherings;
      p.goal = { kind, since: 0, progress: 0.85, done: 0 };
      anticipationTick(w, p);
      expect(lines()).toEqual([]);
    }
  });

  it('rejects duplicate, forged or future anticipation in a save', () => {
    const { w, p } = scene();
    anticipationTick(w, p);
    const entry = p.looking![0];
    for (const list of [[entry, entry], [{ ...entry, since: w.tick + 1 }], [{ ...entry, src: 'schedule' }],
      [{ ...entry, about: 'wedding' }], [{ ...entry, until: entry.at - 1 }]]) {
      p.looking = list;
      expect(() => deserializeWorld(serializeWorld(w))).toThrow(/anticipation/i);
    }
  });
});
