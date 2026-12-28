import { createHash } from 'node:crypto';
import { expect, it } from 'vitest';
import { deserializeWorld, serializeWorld } from '../src/app/save';
import { conservationReport } from '../src/sim/economy';
import { createWorld } from '../src/sim/factory';
import { currentWorldSettings } from '../src/sim/profiles';
import { stepWorld } from '../src/sim/world';

// Recorded on the rules 375 change before its successor.
// Never re-record to make a later change pass.
it('continues the recorded rules-375 gen-2 world', () => {
  const w = createWorld({ ...currentWorldSettings('normal', 'gen-2', { immigration: true }), rulesVersion: 375 });
  while (w.tick < 600) stepWorld(w);
  const saved = serializeWorld(w);
  const hash = (s: string) => createHash('sha256').update(s).digest('hex');
  const back = deserializeWorld(saved);
  for (let i = 0; i < 120; i++) { stepWorld(w); stepWorld(back); }
  const at600 = hash(saved);
  const at720 = hash(serializeWorld(w));
  console.log('v375 continuation baseline', JSON.stringify({ at600, at720, conservation: conservationReport(w).ok }));
  expect(at600).toBe('b1b070cbf53697019f055204d78da6586769ecea25f1667f5d848320a2e2d73b');
  expect(serializeWorld(back)).toBe(serializeWorld(w));
  expect(at720).toBe('ff4d546e2a87edd5b7e05d9ff25e4b88fadd06ac6cc5e1179e93043c83eb622a');
  expect(conservationReport(w).ok).toBe(true);
}, 120000);
