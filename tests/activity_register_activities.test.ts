// Separate file so this module graph imports activities.ts before decision.ts or world.ts.
import { handlerOf } from '../src/sim/activities';
import { registerActivities } from '../src/sim/activity_register';
import { describe, expect, it } from 'vitest';

describe('activity registration from activities alone', () => {
  it('registers the handlers a standalone activities import used to miss', () => {
    const kinds = ['gather', 'drink', 'fetch_water', 'sleep', 'till', 'operate', 'build', 'socialize'] as const;
    for (const kind of kinds) expect(handlerOf(kind), kind).toBeTruthy();
    const gather = handlerOf('gather');
    registerActivities();
    expect(handlerOf('gather')).toBe(gather);
  });
});
