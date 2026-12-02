import { it, expect } from 'vitest';
import { createExperiment } from '../src/sim/experiment';
import { createWorld } from '../src/sim/factory';
import { currentWorldSettings } from '../src/sim/profiles';
import { ageYears, createPerson } from '../src/sim/people';
import { TICKS_PER_YEAR } from '../src/sim/constants';
import { finishSoloPlay, SOLO_SEED } from '../src/sim/play';
import { deserializeWorld, serializeWorld } from '../src/app/save';
import { stepWorld } from '../src/sim/world';

it.each([0,0.5,1,4])('preserves entry age and scales elapsed biological time at %s', rate => {
  const w = createWorld({...currentWorldSettings('normal','age'),experiment:createExperiment({runtime:{ageing:rate}})});
  const founder = w.persons[0];
  const baseline = ageYears(w,founder);
  for(let i=0;i<70;i++) stepWorld(w);
  expect(ageYears(w,founder)).toBeCloseTo(baseline + rate*70/TICKS_PER_YEAR,10);
  for(const startingAge of [0,35]) {
    const person = createPerson(w,w.rng,{age:startingAge,x:founder.x,y:founder.y,hhId:founder.hhId});
    expect(ageYears(w,person)).toBe(startingAge);
    expect(ageYears(w,person,w.tick+TICKS_PER_YEAR)).toBe(startingAge+rate);
  }
  const loaded = deserializeWorld(serializeWorld(w,5));
  expect(ageYears(loaded,loaded.persons[0])).toBe(ageYears(w,founder));
});

it.each([0,0.5,1,4])('scales skill earned at completion while leaving the completed activity and its costs intact (%s)', rate => {
  const w = createWorld({...currentWorldSettings('normal','practice'),experiment:createExperiment({runtime:{skillProgression:rate}})});
  const p = w.persons[0];
  p.skills.build = 0.8;
  finishSoloPlay(w,p,'sticks');
  expect(p.skills.build).toBeCloseTo(0.8+SOLO_SEED*rate,10);
  expect(p.cooldowns['play:sticks']).toBeGreaterThan(w.tick);
});

it.each([0,0.5,4])('records a completed 180-tick lesson truthfully at progression %s', async rate => {
  const {coachingFixture,startCoaching,coachingTick} = await import('./helpers/skill_coaching');
  const {COACH_TICKS,validateCoaching} = await import('../src/sim/skill_coaching');
  const f = coachingFixture();
  f.w.settings.experiment = createExperiment({runtime:{skillProgression:rate}});
  const lesson = startCoaching(f);
  for (let i=0; i<COACH_TICKS; i++) coachingTick(f);
  const gained = Math.min(0.04,0.04*rate);
  expect(f.p.skills.wood).toBeCloseTo(0.7+gained,10);
  expect(lesson.skillLesson?.gain).toBeCloseTo(gained);
  expect(lesson.skillLesson?.outcome).toBe(rate ? 'learned' : 'practised');
  expect(() => validateCoaching(f.w)).not.toThrow();
});
