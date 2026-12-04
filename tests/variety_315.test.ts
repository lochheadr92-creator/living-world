// Rules 315 (src/sim/variety_315.ts, docs/VARIETY_315.md).
// The worldgen hashes were recorded on this tree before the rules 315 code existed.
import { afterEach, expect, it } from 'vitest';
import { parseIntervention } from '../scripts/lab/lab';
import { apprenticeTick } from '../src/sim/apprentice';
import { createWorld } from '../src/sim/factory';
import { DAY } from '../src/sim/constants';
import { generateOptions } from '../src/sim/decision';
import { conservationReport } from '../src/sim/economy';
import { createExperiment } from '../src/sim/experiment';
import { callOccasion, noteCraftRecognition, occasionsTick } from '../src/sim/occasions';
import { finishVarietyPlay } from '../src/sim/play';
import { currentWorldSettings } from '../src/sim/profiles';
import { noteOccasionOver } from '../src/sim/traditions';
import type { Occasion, World } from '../src/sim/types';
import { T } from '../src/sim/types';
import { setVariety } from '../src/sim/variety_315';
import { hashWorld, stepWorld } from '../src/sim/world';
import { addPerson, building, done, learn, stage } from './helpers/kit';

afterEach(() => setVariety(true));

function counts(w: World) {
  const n = (t: string) => w.sources.filter((s) => s.type === t).length;
  return { trees: n('tree'), rocks: n('rock'), ore: n('ore_vein'), fish: n('fish_spot'), grain: n('wild_grain') };
}

function land(version: number, landscape: 'ordinary' | 'woodlands' | 'rocky-ridges' | 'lake-country') {
  const settings = currentWorldSettings('normal', 'variety-land-' + landscape);
  settings.rulesVersion = version;
  settings.experiment = createExperiment({ initial: { landscape } });
  return createWorld(settings);
}

function rich(name: string, version: number) {
  const s = stage(name);
  s.w.settings = { ...s.w.settings, dynamics: 'rich', rulesVersion: version };
  return s;
}

it('rules 314 worldgen and a short run stay byte-for-byte the same', () => {
  const settings = currentWorldSettings('normal', 'variety-314-pin');
  settings.rulesVersion = 314;
  const w = createWorld(settings);
  expect(hashWorld(w)).toBe('adca89a6');
  expect(conservationReport(w).ok).toBe(true);
  for (let i = 0; i < 40; i++) stepWorld(w);
  expect(w.tick).toBe(40);
  expect(hashWorld(w)).toBe('5ad9315d');
  expect(conservationReport(w).ok).toBe(true);
  expect(counts(land(314, 'woodlands'))).toEqual({ trees: 787, rocks: 73, ore: 2, fish: 11, grain: 15 });
  expect(hashWorld(land(314, 'woodlands'))).toBe('fecf5005');
  expect(counts(land(314, 'rocky-ridges'))).toEqual({ trees: 713, rocks: 120, ore: 2, fish: 11, grain: 21 });
  expect(hashWorld(land(314, 'rocky-ridges'))).toBe('2cec257f');
  expect(counts(land(314, 'lake-country'))).toEqual({ trees: 687, rocks: 82, ore: 2, fish: 11, grain: 21 });
  expect(hashWorld(land(314, 'lake-country'))).toBe('76d00648');
  expect(counts(land(314, 'ordinary'))).toEqual({ trees: 708, rocks: 67, ore: 2, fish: 11, grain: 18 });
  expect(hashWorld(land(314, 'ordinary'))).toBe('f83c717c');
});

it('rules 315 sharpens the non-default maps and keeps the ordinary one and the ledger', () => {
  const ordinary = land(315, 'ordinary');
  expect(counts(ordinary)).toEqual({ trees: 708, rocks: 67, ore: 2, fish: 11, grain: 18 });
  expect(conservationReport(ordinary).ok).toBe(true);
  const wood = land(315, 'woodlands');
  const ridge = land(315, 'rocky-ridges');
  const lake = land(315, 'lake-country');
  expect(counts(wood).trees).toBeGreaterThan(787);
  expect(counts(ridge).rocks).toBeGreaterThan(120);
  expect(counts(lake).fish).toBeGreaterThan(11);
  expect(counts(lake).grain).toBeGreaterThanOrEqual(21);
  for (const w of [wood, ridge, lake]) expect(conservationReport(w).ok).toBe(true);
  for (let i = 0; i < 40; i++) stepWorld(ordinary);
  expect(conservationReport(ordinary).ok).toBe(true);
  const arm = parseIntervention('rich-no-variety');
  if (!arm.install) throw new Error('rich-no-variety has no install');
  const restore = arm.install();
  try {
    expect(counts(land(315, 'woodlands')).trees).toBe(787);
  } finally {
    restore();
  }
});

it('a supper and a frost gathering are called only from 315 and spend nothing', () => {
  const supperAt = (version: number) => {
    const s = rich('supper-' + version, version);
    const hall = building(s, 'hall', 12, 12, 0, { grain: 4 });
    done(s);
    s.w.tick = 6 * DAY + 11;
    occasionsTick(s.w);
    return { w: s.w, grain: hall.store.items.grain ?? 0 };
  };
  const at315 = supperAt(315);
  const at314 = supperAt(314);
  expect(at315.w.occasions?.some((o) => o.kind === 'supper')).toBe(true);
  expect(at315.grain).toBe(4);
  expect(conservationReport(at315.w).ok).toBe(true);
  expect(at314.w.occasions?.some((o) => o.kind === 'supper')).toBeFalsy();
  expect(at314.grain).toBe(4);
  const frost = rich('frost', 315);
  building(frost, 'hall', 12, 12);
  done(frost);
  frost.w.tick = 8 * DAY + 11;
  occasionsTick(frost.w);
  expect(frost.w.occasions?.some((o) => o.kind === 'frost')).toBe(true);
  expect(conservationReport(frost.w).ok).toBe(true);
});

it('a well-attended supper founds its own tradition and not the harvest feast', () => {
  const s = rich('supper-tradition', 315);
  building(s, 'hall', 12, 12, 0, { grain: 2 });
  done(s);
  const o = callOccasion(s.w, 'supper', [], 0.62);
  expect(o).not.toBeNull();
  o!.attended = [1, 2, 3, 4, 5, 6, 7, 8];
  o!.status = 'done';
  noteOccasionOver(s.w, o as Occasion);
  expect(s.w.traditions?.some((t) => t.kind === 'supper')).toBe(true);
  expect(s.w.traditions?.some((t) => t.kind === 'harvest')).toBeFalsy();
});

it('a finished apprenticeship is recognised only from 315', () => {
  const run = (version: number) => {
    const s = rich('craft-' + version, version);
    building(s, 'fire', 10, 10);
    const pupil = addPerson(s, 'Pupil', 12, 12, { age: 20 });
    const master = addPerson(s, 'Master', 14, 12, { age: 40 });
    done(s);
    pupil.apprentice = { master: master.id, key: 'craft', since: 0, practised: 0 };
    pupil.skills.craft = 2;
    master.skills.craft = 2;
    let tick = 0;
    while ((tick + pupil.id * 37) % (DAY / 2) !== 0) tick++;
    s.w.tick = tick;
    apprenticeTick(s.w, pupil);
    return s.w;
  };
  expect(run(315).occasions?.some((o) => o.kind === 'craft')).toBe(true);
  expect(run(314).occasions?.some((o) => o.kind === 'craft')).toBeFalsy();
  const quiet = rich('craft-direct', 314);
  const pupil = addPerson(quiet, 'Pupil', 12, 12, { age: 20 });
  done(quiet);
  noteCraftRecognition(quiet.w, pupil, null);
  expect(quiet.w.occasions).toBeUndefined();
});

it('tag, stone-skipping and a fireside story are offered from 315 and move no goods', () => {
  const s = rich('plays', 315);
  const a = addPerson(s, 'Ann', 20, 20, { age: 8, hunger: 90, thirst: 90, energy: 90 });
  const b = addPerson(s, 'Bea', 21, 20, { age: 7, hunger: 90, thirst: 90, energy: 90 });
  const c = addPerson(s, 'Cal', 30.5, 30.5, { age: 30, hunger: 90, thirst: 90, energy: 90 });
  const elder = addPerson(s, 'Eden', 40, 40, { age: 70, hunger: 90, thirst: 90, energy: 90 });
  const hearer = addPerson(s, 'Hal', 41, 40, { age: 30, hunger: 90, thirst: 90, energy: 90 });
  const fire = building(s, 'fire', 42, 40);
  done(s);
  fire.fuel = 800;
  const shore = 29 * s.w.W + 30;
  s.w.terrain[shore] = T.SAND;
  s.w.waterDist[shore] = 2;
  s.w.solid[shore] = 0;
  s.w.light = 1;
  s.w.tick = 480;
  const tag = generateOptions(s.w, a).options.find((o) => o.key === 'play:tag');
  const skip = generateOptions(s.w, c).options.find((o) => o.key === 'play:skip');
  expect(tag).toBeTruthy();
  expect(skip).toBeTruthy();
  s.w.light = 0.9;
  s.w.tick = 960;
  const story = generateOptions(s.w, elder).options.find((o) => o.key === 'play:story');
  expect(story).toBeTruthy();
  const before = JSON.stringify(a.inv) + JSON.stringify(b.inv);
  if (!tag?.make) throw new Error('tag has no make');
  const made = tag.make();
  expect(made?.data.play).toBe('tag');
  finishVarietyPlay(s.w, a, 'tag', b.id);
  expect(JSON.stringify(a.inv) + JSON.stringify(b.inv)).toBe(before);
  expect(conservationReport(s.w).ok).toBe(true);
  s.w.settings = { ...s.w.settings, rulesVersion: 314 };
  s.w.light = 1;
  s.w.tick = 480;
  expect(generateOptions(s.w, a).options.some((o) => o.key === 'play:tag')).toBe(false);
});

it('a hungry person is not offered the supper', () => {
  const s = rich('supper-hunger', 315);
  const hall = building(s, 'hall', 10, 10, 0, { grain: 3 });
  const p = addPerson(s, 'Nia', 12, 12, { age: 30, hunger: 40, thirst: 90, energy: 90 });
  done(s);
  learn(s.w, p, hall);
  s.w.light = 1;
  s.w.tick = 480;
  const called = callOccasion(s.w, 'supper', [], 0.5);
  expect(called).not.toBeNull();
  called!.status = 'gathering';
  called!.at = s.w.tick;
  expect(generateOptions(s.w, p).options.some((o) => o.key === `attend:${called!.id}`)).toBe(false);
  p.needs.hunger = 90;
  const going = generateOptions(s.w, p).options.find((o) => o.key === `attend:${called!.id}`);
  expect(going).toBeTruthy();
  expect(going!.util).toBeLessThan(50);
  expect(conservationReport(s.w).ok).toBe(true);
});
