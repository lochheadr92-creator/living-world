import { deepHash } from './helpers/golden';
import { describe, expect, it } from 'vitest';
import { deserializeWorld, serializeWorld } from '../src/app/save';
import { conservationReport } from '../src/sim/economy';
import { createExperiment, type ExperimentInput } from '../src/sim/experiment';
import { createWorld } from '../src/sim/factory';
import { currentWorldSettings } from '../src/sim/profiles';
import { isWalkable } from '../src/sim/registry';
import { nearestHub } from '../src/sim/settlements';
import { ageYears } from '../src/sim/people';
import { toolReport } from '../src/sim/toolreg';
import { T } from '../src/sim/types';
import { hashWorld, stepWorld } from '../src/sim/world';

function founded(initial?: ExperimentInput['initial'], seed = 'conditions') {
  const settings = { ...currentWorldSettings('normal', seed), population: 10 };
  return createWorld(initial ? { ...settings, experiment: createExperiment({ initial }) } : settings);
}

describe('starting landscapes', () => {
  it.each(['meadow','river','conditions'])('produces distinct, reproducible physical terrain on seed %s', seed => {
    const ordinary = founded(undefined, seed);
    const count = (terrain: Uint8Array, tile: number) => terrain.filter(v => v === tile).length;
    for (const landscape of ['open-plains','woodlands','rocky-ridges','lake-country'] as const) {
      const world = founded({ landscape }, seed);
      expect(world.terrain).toEqual(founded({ landscape },seed).terrain);
      if (landscape === 'open-plains') expect(count(world.terrain,T.GRASS)).toBeGreaterThan(count(ordinary.terrain,T.GRASS));
      if (landscape === 'woodlands') expect(count(world.terrain,T.FOREST)).toBeGreaterThan(count(ordinary.terrain,T.FOREST));
      if (landscape === 'rocky-ridges') expect(count(world.terrain,T.STONY)).toBeGreaterThan(count(ordinary.terrain,T.STONY));
      if (landscape === 'lake-country') expect(count(world.terrain,T.DEEP)).toBeGreaterThan(count(ordinary.terrain,T.DEEP));
      expect(world.persons.every(p => isWalkable(world, Math.floor(p.x), Math.floor(p.y)))).toBe(true);
      const restored = deserializeWorld(serializeWorld(world));
      for (let tick = 0; tick < 40; tick++) { stepWorld(world); stepWorld(restored); }
      expect(deepHash(restored)).toEqual(deepHash(world));
      expect(conservationReport(world).ok).toBe(true);
    }
  });

  it('loads early experimental saves with their ordinary landscape and replay hash', () => {
    const world = founded({ abundance: 2 });
    const save = JSON.parse(serializeWorld(world));
    delete save.world.settings.experiment.initial.landscape;
    const restored = deserializeWorld(JSON.stringify(save));
    expect(restored.settings.experiment?.initial.landscape).toBe('ordinary');
    expect(deepHash(restored)).toEqual(deepHash(world));
    expect(restored.terrain).toEqual(founded(undefined).terrain);
  });
});

describe('founding resource, possession and personality conditions', () => {
  it('fills existing mature nodes within capacity, preserves source identity and accounts for each added unit', () => {
    const before = founded(), after = founded({ abundance: 2 });
    let added = 0;
    for (const [index, node] of after.sources.entries()) {
      const original = before.sources[index];
      expect([node.id, node.x, node.y, node.max, node.regrowEvery]).toEqual([original.id, original.x, original.y, original.max, original.regrowEvery]);
      expect(node.amount).toBe(original.growth === 1 ? Math.max(original.amount, Math.min(original.max, original.amount * 2)) : original.amount);
      added += node.amount - original.amount;
    }
    expect(added).toBeGreaterThan(0);
    expect(conservationReport(after).ok).toBe(true);
    expect(after.persons.map(p => p.traits)).toEqual(before.persons.map(p => p.traits));
  });

  it('places the entire stockpile on land and in initial inventory, independently of production', () => {
    const before = founded(), after = founded({ stockpileItem: 'workshop', stockpileUnits: 8 });
    const pile = after.piles.find(p => p.note === 'Founding stockpile')!;
    expect(pile.items).toEqual({ wood: 3, stone: 3, clay: 2 });
    expect(isWalkable(after, pile.x, pile.y)).toBe(true);
    expect(after.ledger.initial.wood).toBe(before.ledger.initial.wood! + 3);
    expect(after.ledger.created).toEqual(before.ledger.created);
    const products = founded({ stockpileItem: 'bricks', stockpileUnits: 7 });
    expect(products.ledger.initial.bricks).toBe(7);
    expect(conservationReport(after).ok).toBe(true);
  });

  it('scales the ordinary draw, clamps a single trait and varies needs within bounds without changing founder identities', () => {
    const before = founded();
    const blank = founded({ traitSpread: 0 });
    expect(blank.persons.every(p => Object.values(p.traits).every(v => v === 0.5))).toBe(true);
    const diverse = founded({ traitSpread: 2, biasTrait: 'generosity', traitBias: 0.35, needVariation: 40 });
    for (const [index, p] of diverse.persons.entries()) {
      const ordinary = before.persons[index];
      expect([p.id, p.look, p.skills]).toEqual([ordinary.id, ordinary.look, ordinary.skills]);
      expect(p.traits.curiosity).toBeCloseTo(Math.min(.96, Math.max(.06, .5 + 2 * (ordinary.traits.curiosity - .5))));
      expect(p.traits.generosity).toBeCloseTo(Math.min(.96, Math.max(.06, .85 + 2 * (ordinary.traits.generosity - .5))));
      expect(p.needs).not.toEqual(ordinary.needs);
      expect(Object.values(p.needs).every(v => v >= 0 && v <= 100)).toBe(true);
    }
    const repeat = founded({ traitSpread: 2, biasTrait: 'generosity', traitBias: 0.35, needVariation: 40 });
    for (let tick = 0; tick < 200; tick++) { stepWorld(diverse); stepWorld(repeat); }
    expect(deepHash(diverse)).toBe(deepHash(repeat));
    expect(conservationReport(diverse).ok).toBe(true);
  });
});

describe('founder experience, households and inherited material', () => {
  it('establishes reciprocal kin, keeping each family local even across multiple camps', () => {
    const w = founded({relationships:'families',settlementPattern:'divided'});
    expect(w.households.every(h => h.members.length >= 2)).toBe(true);
    expect(w.persons.filter(p => p.parents.length === 2)).toHaveLength(2);
    for (const p of w.persons) for (const id of p.parents) {
      const parent = w.persons.find(q => q.id === id)!;
      expect(parent.children).toContain(p.id);
      expect(parent.hhId).toBe(p.hhId);
      expect(p.relations[id].kin).toBe('parent');
    }
  });
  it('seeds skill independently of procedure knowledge and distributes existing specialties', () => {
    const baseline = founded(), skilled = founded({expertise:'specialist',specialistSkill:'smith',specialistCount:2});
    for (const [index,p] of skilled.persons.entries()) {
      expect(p.techniques).toEqual(baseline.persons[index].techniques);
      expect(p.skills.smith).toBe(index < 2 ? 1.8 : baseline.persons[index].skills.smith);
    }
    const distributed = founded({expertise:'distributed',population:11});
    expect(new Set(distributed.persons.map(p => p.background!.specialty)).size).toBe(11);
    expect(distributed.persons.find(p=>p.background!.specialty==='smith')!.techniques).toMatchObject({
      charcoal:{source:'initial'}, smelting:{source:'initial'}, forging:{source:'initial'},
    });
    expect(founded({expertise:'experienced'}).persons.every(p => Object.values(p.skills).every(v => v >= 1.4))).toBe(true);
  });
  it('starts primitive founders without advanced skills, procedures or migrant memories while preserving physical sight', () => {
    const w = founded({expertise:'primitive'});
    for (const p of w.persons) {
      expect(Object.values(p.skills).every(v => v === .2)).toBe(true);
      expect(p.techniques).toEqual({});
      expect(Object.values(p.beliefs).every(b => b.seen >= 0)).toBe(true);
      expect(Object.keys(p.beliefs).length).toBeGreaterThan(0);
    }
  });
  it('removes initial carried/stored supplies, tool mirrors, fire fuel and owned livestock coherently', () => {
    const w = founded({supplies:'none'});
    expect(w.persons.every(p=>!Object.keys(p.inv).length)).toBe(true);
    expect(w.buildings.every(b=>!Object.keys(b.store.items).length && b.fuel===0)).toBe(true);
    expect(w.tools).toHaveLength(0);
    expect(w.animals.every(a=>!a.sheep?.hhId)).toBe(true);
    expect(w.sources.length).toBeGreaterThan(0);
    expect(toolReport(w).ok && conservationReport(w).ok).toBe(true);
  });
  it.each(['unfinished','village','storehouse-only'] as const)('runs actual registered %s construction through save/load and normal stepping', infrastructure => {
    const world = founded({infrastructure,stockpileItem:'workshop',stockpileUnits:35});
    if (infrastructure === 'village') {
      expect(world.buildings.filter(b => b.type==='timber_yard' || b.type==='storehouse').map(b=>[b.type,b.hhId])).toEqual([['storehouse',0],['timber_yard',0]]);
      expect(world.buildings.find(b=>b.type==='timber_yard')!.ops!.job).toBeNull();
    } else if (infrastructure === 'storehouse-only') {
      const village = founded({infrastructure:'village',stockpileItem:'workshop',stockpileUnits:35});
      expect(world.buildings.filter(b=>b.type==='storehouse')).toEqual(village.buildings.filter(b=>b.type==='storehouse'));
      expect(world.buildings.some(b=>b.type==='timber_yard')).toBe(false);
      expect(world.ledger.initial).toEqual(village.ledger.initial);
    } else expect(world.sites[0]).toMatchObject({type:'storehouse',creatorId:0,delivered:{wood:3},work:0,used:{}});
    const restored = deserializeWorld(serializeWorld(world,5));
    for (let i = 0; i < 400; i++) { stepWorld(world); stepWorld(restored); }
    expect(deepHash(world)).toBe(deepHash(restored));
    expect(conservationReport(world).ok && toolReport(world).ok).toBe(true);
  });
});

describe('founding groups and regions', () => {
  it.each(['edge2','edge39'])('keeps later minerals and shelters off dense founder tiles, preserving neutral geometry on %s', seed => {
    const settings = {...currentWorldSettings('town',seed),population:250};
    const baseline = createWorld(settings);
    const neutral = createWorld({...settings,experiment:createExperiment()});
    expect(neutral.sources.map(s => [s.id,s.x,s.y])).toEqual(baseline.sources.map(s => [s.id,s.x,s.y]));
    for (const initial of [{population:250}, {settlementPattern:'divided',relationships:'strangers'}] as const) {
      const world = createWorld({...settings,experiment:createExperiment({initial})});
      expect(world.persons).toHaveLength(250);
      expect(world.persons.every(p => isWalkable(world,Math.floor(p.x),Math.floor(p.y)))).toBe(true);
    }
  });
  it.each(['conditions','meadow'])('keeps divided founders and their initial remembered places local on %s', seed => {
    const world = founded({ settlementPattern: 'divided' }, seed);
    const home = (p: {x: number; y: number}) => nearestHub(world, p.x, p.y);
    expect(world.persons.filter(p => home(p) === world.camp)).toHaveLength(5);
    const second = world.extraSettlements![0];
    expect(Math.hypot(second.x - world.camp.x, second.y - world.camp.y)).toBeGreaterThan(38);
    for (const person of world.persons) {
      const others = world.persons.filter(other => home(person) !== home(other));
      expect(others.every(other => !person.relations[other.id] && !person.whereabouts[other.id] && !person.seen.some(s => s.id === other.id))).toBe(true);
      expect(Object.values(person.beliefs).filter(b => b.seen < 0).every(b => home(b) === home(person))).toBe(true);
    }
    for (let i = 0; i < 200; i++) stepWorld(world);
    expect(conservationReport(world).ok).toBe(true);
  });

  it('creates the exact outsider group and independent starting ages and strangers', () => {
    const world = founded({settlementPattern:'outsider', outsiderCount:2, demographics:'older', relationships:'strangers'});
    expect(world.persons.filter(p => nearestHub(world,p.x,p.y) !== world.camp)).toHaveLength(2);
    expect(world.households.every(h => h.members.length === 1)).toBe(true);
    for (const person of world.persons) {
      expect(ageYears(world,person)).toBeGreaterThanOrEqual(64);
      expect(person.relations).toEqual({});
      expect([...person.parents,...person.children]).toEqual([]);
    }
    const working = founded({demographics:'working-age'});
    expect(working.persons.every(p => ageYears(working,p) >= 20 && ageYears(working,p) <= 48)).toBe(true);
    expect(working.households.map(h=>h.members.length)).toEqual(founded().households.map(h=>h.members.length));
  });

  it.each(['islands','unequal'] as const)('changes local material amounts on existing valid terrain for %s', geography => {
    const before = founded({settlementPattern:'divided'});
    const after = founded({settlementPattern:'divided',geography});
    let richer = 0, poorer = 0;
    for (const [index,s] of after.sources.entries()) {
      const original = before.sources[index];
      expect([s.id,s.type,s.x,s.y]).toEqual([original.id,original.type,original.x,original.y]);
      if (s.amount > original.amount) richer++;
      if (s.amount < original.amount) poorer++;
      if (geography === 'unequal' && s.growth >= 1)
        expect(nearestHub(after,s.x+.5,s.y+.5) === after.camp ? s.amount >= original.amount : s.amount <= original.amount).toBe(true);
    }
    expect(richer).toBeGreaterThan(0);
    expect(poorer).toBeGreaterThan(0);
    expect(conservationReport(after).ok).toBe(true);
  });

  it('increases local food while preserving distant source stocks for camp gardens', () => {
    const before = founded(), after = founded({geography:'camp-gardens',abundance:3});
    let extraFood = 0;
    for (const [i,s] of after.sources.entries()) {
      if (Math.hypot(s.x+.5-after.camp.x,s.y+.5-after.camp.y)>16) expect(s.amount).toBe(before.sources[i].amount);
      else if (['berries','fruit','fish','grain'].includes(s.item)) {
        expect(s.amount).toBe(Math.min(s.max, before.sources[i].amount*3));
        extraFood += s.amount-before.sources[i].amount;
      }
    }
    expect(extraFood).toBeGreaterThan(0);
    expect(conservationReport(after).ok).toBe(true);
  });
});
