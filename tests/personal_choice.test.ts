import { expect, it } from 'vitest';
import { stage, addPerson, done } from './helpers/kit';
import { makeCtx, type Option } from '../src/sim/optutil';
import { personalChoice, choiceOf } from '../src/sim/personal_choice';
import { launch, rankOptions } from '../src/sim/decision';
import { newActivity, endActivity } from '../src/sim/activities';
import { DAY } from '../src/sim/constants';
import { boredom, describePreferences, noteExposure, recordAppraisal } from '../src/sim/rules_327';
import { killPerson } from '../src/sim/lifecycle';
import { injure } from '../src/sim/life';
import { relOf } from '../src/sim/relations';
import { personalWorkTaste } from '../src/sim/temperament';
import { parseIntervention } from '../scripts/lab/lab';
import { serializeWorld, deserializeWorld } from '../src/app/save';
import { traceChoices } from '../scripts/lab/choice_trace';
import { stepWorld } from '../src/sim/world';

function setup(version = 378) {
  const s = stage('personal-choice');
  const w = s.w;
  w.settings.rulesVersion = version;
  w.settings.dynamics = 'rich';
  const p = addPerson(s, 'Jo', 40, 40, { age: 29 });
  const q = addPerson(s, 'May', 42, 40, { age: 29 });
  done(s);
  w.tick = DAY;
  for (const k of Object.keys(p.needs) as (keyof typeof p.needs)[]) p.needs[k] = 95;
  const ctx = makeCtx(w, p, true);
  const option = (kind: 'explore' | 'alone' | 'till', util: number): Option => ({
    kind, key: kind, label: kind, goal: 'test', need: null, util, parts: [], eta: 10, targetId: 0,
    make: () => newActivity(w, p, { kind, label: kind, goal: 'test', tx: 43, ty: 40, utility: util }),
  });
  const a = option('explore', 30), b = option('alone', 27), farm = option('till', 28);
  ctx.options = [a, b];
  const set = (area: 'exploring' | 'solitude' | 'farm', v: number) => {
    recordAppraisal(w, p, area, 'fixture', 'success', 1, 'did', 'fixture');
    p.taste!.areas[area]!.v = v;
  };
  const pick = (gap = 6) => personalChoice(ctx, [{ o: a, s: 30 }, { o: b, s: 30 - gap }], [a, b])[0];
  return { w, p, q, ctx, a, b, farm, set, pick };
}

it('keeps the inclusive boundary and stable practical order without a clear difference', () => {
  const { a, b, set, pick, ctx } = setup();
  expect(pick()).toBe(a);
  set('solitude', 3.9); expect(pick()).toBe(a);
  set('solitude', 20); expect(pick()).toBe(b);
  expect(pick(6.001)).toBe(a);
  set('exploring', 20); expect(pick()).toBe(a);
  set('exploring', 17); expect(pick()).toBe(a);
  set('exploring', -15); set('solitude', -6); expect(pick()).toBe(b);
  set('solitude', 0); expect(pick()).toBe(b);
  ctx.options = [a]; expect(rankOptions(ctx)[0]).toBe(a);
});

it('starts the preferred legal action, records only real starts and falls back honestly', () => {
  for (const fails of [true, false]) {
    const { w, p, ctx, b, set } = setup();
    set('solitude', 50);
    if (fails) b.make = () => null;
    let starts = 0;
    w.hooks = { onPersonalStart: () => { starts++; } };
    expect(choiceOf(rankOptions(ctx))?.cause).toBe('like');
    expect(starts).toBe(0);
    expect(launch(w, p, ctx, 'test', true)).toBe(true);
    expect(p.activity?.kind).toBe(fails ? 'explore' : 'alone');
    expect(p.lastDecision?.because.includes('Chose')).toBe(!fails);
    expect(starts).toBe(fails ? 0 : 1);
  }
});

it('cannot promote unavailable, distant or blocked choices, or count enjoyment twice', () => {
  const { ctx, p, a, b, set } = setup();
  set('solitude', 100);
  b.util = 22; expect(rankOptions(ctx)[0]).toBe(a);
  b.util = 27; b.targetId = 999;
  p.beliefs[999] = { x: 70, y: 70 } as typeof p.beliefs[number];
  expect(rankOptions(ctx)[0]).toBe(a);
  b.targetId = 0; b.blocked = 'unreachable'; expect(rankOptions(ctx)[0]).toBe(a);
  delete b.make; expect(rankOptions(ctx)).toEqual([a]);
});

it.each(['hunger', 'thirst', 'warmth', 'energy', 'danger', 'health', 'promise', 'fire', 'care', 'site', 'repair-duty', 'home'])('protects %s against attraction and avoidance', key => {
  const { ctx, a, p, set, pick } = setup();
  if (key === 'health') p.health = 20;
  else if (key === 'danger') ctx.dangers.push({} as typeof ctx.dangers[number]);
  else if (key in ctx.drives) ctx.drives[key as keyof typeof ctx.drives] = 70;
  else { a.kind = 'gather'; a.tag = key; }
  set('solitude', 50); expect(pick()).toBe(a);
  set('exploring', -50); set('solitude', 0); expect(pick()).toBe(a);
});

it.each([0, 5])('separates heavy days and recovers after reload, initial value %i', v => {
  const { w, p, ctx, farm, a, set } = setup();
  set('farm', v);
  const act = p.activity = farm.make!()!;
  const work = () => noteExposure(w, p, act, 'success');
  const pick = () => personalChoice(ctx, [{o:farm,s:30},{o:a,s:28}], [farm,a]);
  for (let i = 0; i < 12; i++) work();
  expect(pick()[0]).toBe(farm);
  w.tick += DAY;
  work(); work(); noteExposure(w,p,act,'failed'); expect(pick()[0]).toBe(farm);
  work(); expect(choiceOf(pick())?.cause).toBe('boredom');
  expect(describePreferences(w,p).join()).toContain('Had enough');
  const back = deserializeWorld(serializeWorld(w, 6));
  const pref = back.persons.find(x => x.id === p.id)!.taste!.areas.farm!;
  expect(boredom(back,pref)).toBe(10);
  back.tick += DAY; w.tick += DAY;
  expect(boredom(back,pref)).toBe(0); expect(pref.v).toBe(v);
  expect(pick()[0]).toBe(farm);
});

it('credits first achievement, then company separately, and actual injury once even on failure', () => {
  const { w, p, q, farm } = setup();
  p.activity = farm.make!()!; endActivity(w,p,'success','done');
  const first = p.taste!.areas.farm!.v;
  expect(first).toBeGreaterThan(0);
  relOf(p,q.id).affinity = 80;
  p.seen.push({ ent:'person', id:q.id, x:q.x, y:q.y, work:'farm' } as typeof p.seen[number]);
  p.activity = farm.make!()!; endActivity(w,p,'success','done');
  expect(p.taste!.areas.farm!.v).toBe(first);
  expect(p.taste!.areas.socialising!.v).toBeGreaterThan(0);
  const wood = () => newActivity(w,p,{kind:'gather',label:'wood',goal:'wood',data:{stype:'tree'}});
  p.activity = wood(); endActivity(w,p,'failed','empty');
  expect(p.taste!.areas.wood).toBeUndefined();
  p.activity = wood(); injure(w,p,'cut','felling a tree'); endActivity(w,p,'failed','stopped');
  expect(p.taste!.areas.wood!.v).toBeLessThan(-4);
  expect(p.taste!.areas.wood!.causes).toHaveLength(1);
});

it.each(['selection','experience','boredom'])('removes only %s', part => {
  const restore = parseIntervention('rich-no-378-' + part).install!();
  try {
    const { w,p,farm,set,pick,b } = setup();
    set('solitude',20); set('farm',0);
    expect(pick() === b).toBe(part !== 'selection');
    expect(!!personalWorkTaste(w,p)).toBe(part === 'experience');
    p.activity = farm.make!()!;
    noteExposure(w,p,p.activity,'success');
    expect(!!p.taste!.areas.farm!.workDays).toBe(part !== 'boredom');
  } finally { restore(); }
});

it('restores 376 behaviour with all three removed', () => {
  const run = (v: number) => {
    const {w,p} = setup(v);
    expect(personalWorkTaste(w,p)).toBeTruthy();
    for (let i=0;i<300;i++) stepWorld(w);
    w.settings.rulesVersion = 376;
    return serializeWorld(w);
  };
  const before = run(376);
  const restore = parseIntervention('rich-no-378').install!();
  try { expect(run(378)).toBe(before); } finally { restore(); }
});

it('captures a reloadable choice and leaves continuation unchanged', () => {
  const run = (record: boolean) => {
    const {w,p,ctx,set} = setup();
    set('solitude',20);
    let saved = '';
    const trace = record ? traceChoices(w, () => { saved = serializeWorld(w,6); }) : undefined;
    launch(w,p,ctx,'test',true);
    trace?.sample();
    if (trace) {
      expect(trace.result().totals.like).toBe(1);
      expect(deserializeWorld(saved).persons[0].lastDecision?.because).toContain('Chose');
    }
    for (let i=0;i<180;i++) { stepWorld(w); trace?.sample(); }
    return serializeWorld(w);
  };
  expect(run(true)).toBe(run(false));
});

it('records refusal to avoid a necessary task, plus a death after roster removal', () => {
  const {w,p,q,ctx,a,set} = setup();
  set('exploring',-20);
  a.tag = 'care'; a.goal = 'to get help';
  const trace = traceChoices(w, () => {});
  launch(w,p,ctx,'test',true);
  expect(p.lastDecision?.because).toContain('this comes first');
  expect(trace.result().totals.protected).toBe(1);
  expect(trace.result().totals.dislike).toBe(0);
  killPerson(w,q,'fixture');
  trace.sample();
  expect(trace.result().deaths).toEqual({fixture:1});
});

it('keeps actual garden work on a duty and allows a return to liked work after a break', () => {
  const { w,p,ctx,farm,a,set } = setup();
  set('farm', 6);
  const choose = () => personalChoice(ctx, [{o:a,s:30},{o:farm,s:26}], [a,farm])[0];
  expect(choose()).toBe(farm);
  p.activity = farm.make!()!;
  for (let day=0;day<2;day++) {
    w.tick += DAY;
    for (let i=0;i<3;i++) noteExposure(w,p,p.activity,'success');
  }
  expect(choose()).toBe(a);
  farm.tag = 'promise';
  expect(personalChoice(ctx,[{o:farm,s:30},{o:a,s:29}],[farm,a])[0]).toBe(farm);
  delete farm.tag;
  w.tick += DAY;
  expect(choose()).toBe(farm);
});
