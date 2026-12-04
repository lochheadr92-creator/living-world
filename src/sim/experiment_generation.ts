import { createBuilding, createSite, findBuildSpot, makeHousePile } from './buildings';
import { SKILL_MAX } from './constants';
import { NOVICE_SKILL } from './development';
import type { ExperimentConfig } from './experiment';
import { isFreeLand } from './registry';
import { hashString, hashUnit } from './rng';
import { nearestHub } from './settlements';
import type { Items, NeedKey, Person, SkillKey, TraitKey, World } from './types';
import { clamp } from './util';

type Initial = ExperimentConfig['initial'];

function foundInfrastructure(world: World, initial: Initial): void {
  if (initial.infrastructure === 'ordinary') return;
  const kinds = initial.infrastructure === 'village' ? ['storehouse','timber_yard'] as const : ['storehouse'] as const;
  for (const kind of kinds) {
    const spot = findBuildSpot(world, null, kind, world.camp.x, world.camp.y, 3, 25, 10);
    if (!spot) throw new Error('No accessible location for founding ' + kind + '.');
    if (initial.infrastructure !== 'unfinished') createBuilding(world, kind, spot.x, spot.y, 0, {condition: 75});
    else {
      const site = createSite(world, kind, spot.x, spot.y, world.persons[0].hhId, 0);
      if (initial.supplies !== 'none') site.delivered.wood = 3;
    }
  }
}

function setFounderExpertise(person: Person, index: number, initial: Initial): void {
  if (initial.expertise === 'ordinary') return;
  const keys = Object.keys(person.skills) as SkillKey[];
  if (initial.expertise === 'primitive') {
    for (const skill of keys) person.skills[skill] = NOVICE_SKILL;
    person.background = {kind:'inexperienced', specialty:null};
    person.techniques = {};
  } else if (initial.expertise === 'experienced') {
    for (const skill of keys) person.skills[skill] = Math.max(person.skills[skill], 1.4);
    person.background = {kind:'experienced', specialty:null};
  } else if (initial.expertise === 'distributed' || index < initial.specialistCount) {
    const specialty = initial.expertise === 'distributed' ? keys[index % keys.length] : initial.specialistSkill;
    person.skills[specialty] = SKILL_MAX;
    person.background = {kind:'specialist', specialty};
    // Distributed founders have different practical specialties. Explicit
    // procedure knowledge belongs only to relevant specialists; ability in a
    // single specified skill, on its own, never conveys a recipe or location.
    if (initial.expertise === 'distributed' && (specialty === 'kiln' || specialty === 'smith')) {
      const techniques = person.techniques ??= {};
      techniques.charcoal = {source:'initial', learned:0, teacher:0};
      if (specialty === 'smith') {
        techniques.smelting = {source:'initial', learned:0, teacher:0};
        techniques.forging = {source:'initial', learned:0, teacher:0};
      }
    }
  }
}

function placeStockpile(world: World, initial: Initial): void {
  if (!initial.stockpileUnits) return;
  const items: Items = {};
  if (initial.stockpileItem === 'workshop') {
    const kinds = ['wood', 'stone', 'clay'] as const;
    for (const [index, kind] of kinds.entries()) {
      const units = Math.floor((initial.stockpileUnits + 2 - index) / 3);
      if (units) items[kind] = units;
    }
  } else items[initial.stockpileItem] = initial.stockpileUnits;

  // A real pile on dry land beside the founding fire, discoverable by ordinary sight.
  const cx = Math.floor(world.camp.x), cy = Math.floor(world.camp.y);
  for (let radius = 1; radius < Math.max(world.W, world.H); radius++) {
    for (let dy = -radius; dy <= radius; dy++) for (let dx = -radius; dx <= radius; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) !== radius || !isFreeLand(world, cx + dx, cy + dy)) continue;
      makeHousePile(world, cx + dx, cy + dy, items, 'Founding stockpile');
      return;
    }
  }
  throw new Error('No dry land available for the founding stockpile.');
}

/** Founder-only changes, before the first look and initial material accounting. */
export function applyInitialConditions(world: World): void {
  const initial = world.settings.experiment?.initial;
  if (!initial) return;
  if (initial.abundance !== 1 || initial.geography !== 'ordinary') for (const source of world.sources) {
    // Young timber remains limited by its growth stage. Mature nodes keep their
    // own capacity and refill rates, including depleted non-renewable deposits.
    if (source.growth < 1 || source.amount <= 0) continue;
    let density = 1;
    if (initial.geography === 'camp-gardens') {
      const hub = nearestHub(world, source.x + .5, source.y + .5);
      if (Math.hypot(source.x + .5 - hub.x, source.y + .5 - hub.y) > 16) continue;
    } else if (initial.geography === 'unequal') {
      density = nearestHub(world, source.x + .5, source.y + .5) === world.camp ? 2 : .25;
    } else if (initial.geography === 'islands') {
      // Two separated resource-rich zones on the existing terrain. No fish,
      // trees or deposits move onto a tile where their species cannot occur.
      const near = [.26, .74].some(fraction =>
        Math.hypot(source.x - world.W * fraction, source.y - world.H * .5) <= Math.min(world.W, world.H) * .19);
      density = near ? 2 : .2;
    }
    source.amount = Math.min(Math.max(source.amount, source.max), Math.max(1, Math.round(source.amount * initial.abundance * density)));
  }
  if (initial.supplies === 'none') {
    for (const p of world.persons) p.inv = {};
    for (const building of world.buildings) {
      building.store.items = {};
      building.fuel = 0;
    }
    world.tools.length = 0;
  }
  foundInfrastructure(world, initial);
  placeStockpile(world, initial);
  const needSeed = hashString(world.seed + '|founder-needs');
  for (const [index, person] of world.persons.entries()) {
    setFounderExpertise(person, index, initial);
    if (initial.traitSpread !== 1 || initial.traitBias !== 0) {
      for (const key of Object.keys(person.traits) as TraitKey[]) {
        const bias = initial.biasTrait === key ? initial.traitBias : 0;
        person.traits[key] = clamp(0.5 + (person.traits[key] - 0.5) * initial.traitSpread + bias, 0.06, 0.96);
      }
    }
    if (initial.needVariation) for (const [index, key] of (Object.keys(person.needs) as NeedKey[]).entries()) {
      const offset = (2 * hashUnit(needSeed, person.id, index) - 1) * initial.needVariation;
      person.needs[key] = clamp(person.needs[key] + offset, 0, 100);
    }
  }
}
