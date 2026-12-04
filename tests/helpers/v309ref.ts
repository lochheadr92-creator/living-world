import { createHash } from 'node:crypto';
import { createWorld } from '../../src/sim/factory';
import { currentWorldSettings } from '../../src/sim/profiles';
import { stepWorld } from '../../src/sim/world';
import { deserializeWorld, serializeWorld } from '../../src/app/save';
import { conservationReport } from '../../src/sim/economy';

export function v309Continuation() {
  const world = createWorld({ ...currentWorldSettings('normal', 'gen-2', { immigration: true }), rulesVersion: 309 });
  while (world.tick < 48000) stepWorld(world);
  const save = serializeWorld(world);
  const copy = deserializeWorld(save);
  for (let i = 0; i < 120; i++) { stepWorld(world); stepWorld(copy); }
  const continued = serializeWorld(world);
  if (continued !== serializeWorld(copy) || !conservationReport(world).ok) throw Error('Rules 309 continuation diverged');
  const hash = (value: string) => createHash('sha256').update(value).digest('hex');
  return { saved: hash(save), continued: hash(continued), tick: world.tick };
}
