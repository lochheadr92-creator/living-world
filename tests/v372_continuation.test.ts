import { createHash } from 'node:crypto';
import { expect, it } from 'vitest';
import { deserializeWorld, serializeWorld } from '../src/app/save';
import { conservationReport } from '../src/sim/economy';
import { createWorld } from '../src/sim/factory';
import { currentWorldSettings } from '../src/sim/profiles';
import { stepWorld } from '../src/sim/world';

// Recorded on the rules 372 change before its successor.
// Never re-record to make a later change pass.
it('continues the recorded rules-372 gen-2 world', () => {
  const w = createWorld({ ...currentWorldSettings('normal', 'gen-2', { immigration: true }), rulesVersion: 372 });
  while (w.tick < 600) stepWorld(w);
  const saved = serializeWorld(w);
  const hash = (s: string) => createHash('sha256').update(s).digest('hex');
  const back = deserializeWorld(saved);
  for (let i = 0; i < 120; i++) { stepWorld(w); stepWorld(back); }
  const at600 = hash(saved);
  const at720 = hash(serializeWorld(w));
  console.log('v372 continuation baseline', JSON.stringify({ at600, at720, conservation: conservationReport(w).ok }));
  expect(at600).toBe('22c6336e7f745e097cc815866f942b6081301ee2c59a967e6e006b278c836eee');
  expect(serializeWorld(back)).toBe(serializeWorld(w));
  expect(at720).toBe('c097b79e8035f2f78fd1098494b582e1ec3f5cfaae460608dbf9c914779fe70f');
  expect(conservationReport(w).ok).toBe(true);
}, 120000);
