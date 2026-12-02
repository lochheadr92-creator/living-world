import { createSceneWorld } from './scenes';
import type { Settings, World } from './types';
import { defaultSettings, generateNatural } from './worldgen';

/** Build a world from settings: the ordinary seeded world, or one of the labelled test scenes. */
export function createWorld(settings: Settings): World {
  if (settings.scene !== 'natural' && settings.experiment !== undefined) throw new Error('Experimental conditions require a natural world.');
  return settings.scene === 'natural' ? generateNatural(settings) : createSceneWorld(settings);
}

export { defaultSettings };
