import { createHash } from 'node:crypto';
import { expect, it } from 'vitest';
import { deserializeWorld, serializeWorld } from '../src/app/save';
import { conservationReport } from '../src/sim/economy';
import { createWorld } from '../src/sim/factory';
import { currentWorldSettings } from '../src/sim/profiles';
import { stepWorld } from '../src/sim/world';

// Recorded on the rules 360 change, built on 358. If rules 359 lands first, re-record this once on top of it.
// Never re-record to make a later change pass.
it('continues the recorded rules-360 gen-2 world', () => {
  const w = createWorld({ ...currentWorldSettings('normal', 'gen-2', { immigration: true }), rulesVersion: 360 });
  while (w.tick < 600) stepWorld(w);
  const saved = serializeWorld(w);
  const hash = (s: string) => createHash('sha256').update(s).digest('hex');
  const back = deserializeWorld(saved);
  for (let i = 0; i < 120; i++) { stepWorld(w); stepWorld(back); }
  const at600 = hash(saved);
  const at720 = hash(serializeWorld(w));
  console.log('v360 continuation baseline', JSON.stringify({ at600, at720, conservation: conservationReport(w).ok }));
  expect(at600).toBe('8c564e1a0115636b6622d710f49524df7ea40b286b2c237938452bba821d2efd');
  expect(serializeWorld(back)).toBe(serializeWorld(w));
  expect(at720).toBe('329f50b3fe5ec2786ef4bc288b36673dac10ecefe9e57c587c34186ea2d612bd');
  expect(conservationReport(w).ok).toBe(true);
}, 120000);
