import { RULES_346_FROM, runsRulesVersion } from './rulesversion';
import type { Person, World } from './types';

let enabled = true;
export const coldWakingOn = () => enabled;
export function setColdWaking(on: boolean): void { enabled = on; }
const supported = (w: World) => w.settings.dynamics === 'rich' && runsRulesVersion(w, RULES_346_FROM);
export const hasColdWaking = (w: World) => enabled && supported(w);

/** The existing sleep handler's physical limit, also used to recognise recovery. */
export const SLEEP_WARMTH = 20;
export const AWAKE_REST = 'rest:awake';

export function wokeFromCold(w: World, p: Person): void {
  if (!hasColdWaking(w)) return;
  const memory = p.taskExperience ??= { failures: [], successes: [] };
  memory.coldWake = w.tick;
}

/** The person has actually woken and can still feel the same cold. */
export const stillTooCold = (w: World, p: Person) =>
  p.taskExperience?.coldWake !== undefined && p.needs.warmth < SLEEP_WARMTH && hasColdWaking(w);

export function validateColdWake(w: World, p: Person): void {
  const tick = p.taskExperience?.coldWake;
  if (tick !== undefined && (!supported(w) || !Number.isSafeInteger(tick) || tick < 0 || tick > w.tick))
    throw new Error('invalid save: cold waking time');
}
