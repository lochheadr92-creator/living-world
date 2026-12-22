import { expect, it } from 'vitest';
import { parseIntervention } from '../scripts/lab/lab';
import { lifeTrace } from '../scripts/lab/life_trace';
import { deserializeWorld, serializeWorld } from '../src/app/save';
import { endActivity, newActivity, startActivity, stepActivity } from '../src/sim/activities';
import { DAY } from '../src/sim/constants';
import { conservationReport } from '../src/sim/economy';
import { think } from '../src/sim/mood';
import { makeCtx, type Option } from '../src/sim/optutil';
import { creditPreference, describePreferences, PREF_STEP_MAX, pullOf, recordAppraisal, tiltPreferences } from '../src/sim/rules_327';
import { creditMemory } from '../src/sim/rules_328';
import type { Person, World } from '../src/sim/types';
import { toolRecipe } from '../src/sim/wooden_spear';
import { addPerson, building, done, stage } from './helpers/kit';

function bench(version = 351) {
  const s = stage('learning-credit'), w = s.w;
  w.settings.rulesVersion = version;
  w.settings.dynamics = 'rich';
  const b = building(s, 'fire', 40, 43);
  const r = toolRecipe(w, 'axe');
  const p = addPerson(s, 'Ada', 41, 44, { age: 30, inv: { wood: r.wood, stone: r.stone }, hunger: 95, energy: 95, thirst: 95 });
  p.traits.diligence = 0.5;
  p.needs.warmth = 90;
  done(s);
  w.tick = DAY + 720;
  const a = newActivity(w, p, { kind: 'craft', here: true, label: 'Make an axe', goal: 'chopping', targetId: b.id,
    targetType: 'building', data: { tool: 'axe' } });
  return { w, p, b, a };
}
function finish(w: World, p: Person) {
  for (let i = 0; i < 900 && p.activity; i++) {
    w.tick++;
    stepActivity(w, p);
  }
  expect(p.lastResult?.outcome).toBe('success');
  expect(p.inv.axe).toBe(1);
  expect(p.inv.wood ?? 0).toBe(0);
  expect(p.inv.stone ?? 0).toBe(0);
  expect(conservationReport(w).ok).toBe(true);
}

it.each([350, 351])('gives the first paid axe its correct credit at %i', v => {
  const { w, p, a, b } = bench(v);
  const trace = lifeTrace(w);
  w.hooks = { ...trace.hooks, onActivityEnd: trace.end };
  startActivity(w, p, a);
  expect(p.taste?.areas.craft).toBeUndefined();
  finish(w, p);
  const apps = p.taste!.apps.filter(x => x.area === 'craft');
  const expected = v === 351 ? ['lift:pride:first'] : ['lift:pride:first', 'first:craft'];
  expect(apps.map(x => x.cause)).toEqual(expected);
  expect(apps[0].toolActivity).toBe(v === 351 ? a.id : undefined);
  expect(p.memories?.filter(m => m.area === 'craft').map(m => m.app)).toEqual(apps.map(x => x.id));
  expect(p.taste!.areas.craft).toMatchObject({ n: expected.length, e: 1 });
  expect(p.taste!.done.filter(x => x === 'craft')).toHaveLength(1);
  expect(p.taste!.areas.craft!.causes.map(c => c.id)).toEqual(apps.map(x => x.id));
  expect(creditPreference(w, p, apps[0], 'repeated')).toBe(false);
  expect(creditMemory(w, p, apps[0], 'repeated')).toBe(false);
  expect(p.mood?.thoughts.some(t => t.kind === 'lift:pride:first')).toBe(true);
  expect(describePreferences(w, p).join(' ')).toContain('first axe');
  const sample = trace.day();
  expect(sample.counts[v === 351 ? 'learn.single' : 'learn.double']).toBe(1);
  const o: Option = { kind: 'craft', targetId: b.id, key: 'craft:basket', need: null, label: 'Make a basket',
    goal: 'carrying', util: 20, parts: [], eta: 80 };
  const ranked = [{ o, s: o.util }];
  tiltPreferences(makeCtx(w, p, true), ranked);
  expect(ranked[0].o.preferenceReason).toContain('enjoy');
  expect(ranked[0].s).toBeCloseTo(20 + pullOf(w, p, 'craft')!.pull);
  expect(ranked[0].s).toBeGreaterThan(20);
  p.needs.thirst = 3;
  const thirsty = [{ o, s: o.util }];
  tiltPreferences(makeCtx(w, p, true), thirsty);
  expect(thirsty[0].s).toBe(20);
});

it.each([-1, 1])('bounds the final step after scaling in direction %i and records the applied change', direction => {
  for (const v of [350, 351]) {
    const { w, p } = bench(v);
    for (let i = 0; i < 4; i++)
      recordAppraisal(w, p, 'craft', 'old', 'success', -direction * 10, 'did', 'old experience');
    const area = p.taste!.areas.craft!, previous = area.v;
    const trace = lifeTrace(w);
    w.hooks = trace.hooks;
    recordAppraisal(w, p, 'craft', 'changed', 'achievement', direction * 10, 'did', 'different experience');
    const step = direction * (area.v - previous);
    if (v === 351) expect(step).toBeCloseTo(PREF_STEP_MAX);
    else expect(step).toBeGreaterThan(PREF_STEP_MAX);
    expect(area.causes.at(-1)!.w).toBeCloseTo(direction * step, 1);
    expect(trace.day().counts[v === 351 ? 'learn.limit' : 'learn.excess']).toBe(1);
    expect(Math.abs(pullOf(w, p, 'craft')!.pull)).toBeLessThanOrEqual(6);
  }
});

it('retains the first craft when the tool thought was not admitted', () => {
  const { w, p, a } = bench();
  p.cooldowns['lift:pride:first'] = w.tick + DAY;
  startActivity(w, p, a);
  finish(w, p);
  expect(p.taste?.apps.filter(x => x.area === 'craft').map(x => x.cause)).toEqual(['first:craft']);
});

it('a different activity on the same tick cannot absorb the craft or a separate experience', () => {
  const { w, p, a } = bench();
  startActivity(w, p, a);
  think(w, p, 'lift:pride:first', 5, DAY, 'Earlier job');
  endActivity(w, p, 'interrupted', 'put aside');
  expect(p.taste!.done).not.toContain('craft');
  const other = newActivity(w, p, { kind: 'craft', here: true, label: 'Carving', goal: 'making', targetId: a.targetId, data: { tool: 'axe' } });
  startActivity(w, p, other);
  think(w, p, 'lift:recognition:craft', 5, DAY, 'Someone noticed');
  endActivity(w, p, 'success', 'staged finish');
  expect(p.taste!.apps.map(x => x.cause)).toEqual(['lift:pride:first', 'lift:recognition:craft', 'first:craft']);
});

it.each([4, 5] as const)('continues the actual job in format %i and refuses a forged or earlier tool link', format => {
  const { w, p, a } = bench();
  startActivity(w, p, a);
  w.tick++;
  stepActivity(w, p);
  const copy = deserializeWorld(serializeWorld(w, format));
  finish(w, p);
  finish(copy, copy.byId.get(p.id) as Person);
  const saved = serializeWorld(w, format);
  expect(serializeWorld(copy, format)).toBe(saved);
  expect(serializeWorld(deserializeWorld(saved), format)).toBe(saved);
  const app = p.taste!.apps.find(x => x.cause === 'lift:pride:first')!;
  app.toolActivity = w.nextId;
  expect(() => deserializeWorld(serializeWorld(w, format))).toThrow(/first tool activity/);
  app.toolActivity = a.id;
  w.settings.rulesVersion = 350;
  expect(() => deserializeWorld(serializeWorld(w, format))).toThrow(/first tool activity/);
});

it('isolated removal restores both credits and the earlier step', () => {
  const undo = parseIntervention('rich-no-351').install!();
  try {
    const { w, p, a } = bench();
    startActivity(w, p, a);
    finish(w, p);
    expect(p.taste!.apps.map(x => x.cause)).toEqual(['lift:pride:first', 'first:craft']);
    const old = p.taste!.areas.craft!.v;
    recordAppraisal(w, p, 'craft', 'changed', 'success', -10, 'did', 'another experience');
    expect(old - p.taste!.areas.craft!.v).toBeGreaterThan(PREF_STEP_MAX);
    expect(p.taste!.apps[0]).not.toHaveProperty('toolActivity');
  } finally { undo(); }
});
