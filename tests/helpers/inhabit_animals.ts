// Conserving staged perception fixture; no final/manual life is loaded.
import { currentWorldSettings } from '../../src/sim/profiles';
import { testKit } from '../../src/sim/scenes';
import { RNG } from '../../src/sim/rng';
import { makeWolf } from '../../src/sim/wildlife';
import { makeFarmAnimal } from '../../src/sim/livestock';
import { perceive } from '../../src/sim/perception';
import type { FarmSpecies } from '../../src/sim/types';

export function animalFixture(mode: 'deer' | 'livestock' | 'mixed' = 'deer', rulesVersion = 358) {
  const w = testKit.flatWorld({ ...currentWorldSettings('normal', 'meadow'), seed: 'inhabit-animal-observation', scene: 'help', rulesVersion });
  w.tick = 1200; w.light = 1;
  Object.assign(w.weather, { temp: 16, rain: 0, storm: 0, kind: 'clear', nextChange: 6000 });
  const rng = new RNG(7);
  const p = testKit.addPerson(w, rng, { name: 'Reader', x: 40.5, y: 40.5, sex: 'f', age: 30, hunger: 50, thirst: 85, energy: 85 });
  const peer = testKit.addPerson(w, rng, { name: 'Companion', x: 41.5, y: 40.5, sex: 'm', age: 30, hunger: 85, thirst: 85, energy: 85 });
  const deer = mode !== 'livestock' ? makeWolf(w, 44.5, 40.5, 'deer') : undefined;
  const wolf = mode === 'mixed' ? makeWolf(w, 45.5, 42.5) : undefined;
  const animals = (mode === 'deer' ? [] : ['sheep', 'cow', 'goat', 'pig', 'chicken'] as FarmSpecies[]).map((species, i) => makeFarmAnimal(w, 40.5 + i, 43.5, species, 'f'));
  testKit.finish(w, 'help');
  perceive(w, p);
  return { w, p, peer, deer, wolf, animals };
}
