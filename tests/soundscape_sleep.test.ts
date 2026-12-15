// Village chatter follows people who are awake. Sleepers lying outdoors (a lean-to, the open ground) make no crowd sound.
import { describe, expect, it } from 'vitest';
import { layerGains, sampleSound } from '../src/audio/soundscape';
import type { World } from '../src/sim/types';

function worldOf(poses: Array<string | undefined>): World {
  return {
    light: 0.1, weather: { rain: 0 }, settings: { dynamics: 'authored', rulesVersion: 322 },
    persons: poses.map((pose, i) => ({ id: i + 1, alive: true, x: i * 0.2, y: 0, pose })),
  } as unknown as World;
}

describe('soundscape and sleep', () => {
  it('does not count sleepers', () => {
    const heard = sampleSound(worldOf(['sleep', 'sleep', 'sleep', 'sleep']), { x: 0, y: 0, zoom: 2 }, { w: 800, h: 600 });
    expect(heard.visiblePeople).toBe(0);
    expect(layerGains(heard, false).settlement).toBe(0);
  });

  it('counts only the awake ones when most are asleep', () => {
    const heard = sampleSound(worldOf(['sleep', 'sleep', 'sleep', 'stand', 'sleep']), { x: 0, y: 0, zoom: 2 }, { w: 800, h: 600 });
    expect(heard.visiblePeople).toBe(1);
  });

  it('still counts people whose pose is anything else', () => {
    const heard = sampleSound(worldOf(['stand', 'walk', undefined]), { x: 0, y: 0, zoom: 2 }, { w: 800, h: 600 });
    expect(heard.visiblePeople).toBe(3);
  });
});
