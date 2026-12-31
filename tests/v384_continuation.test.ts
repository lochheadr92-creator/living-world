import { createHash } from 'node:crypto';
import { expect, it } from 'vitest';
import { deserializeWorld, serializeWorld } from '../src/app/save';
import { conservationReport } from '../src/sim/economy';
import { createWorld } from '../src/sim/factory';
import { currentWorldSettings } from '../src/sim/profiles';
import { stepWorld } from '../src/sim/world';

// Recorded on the combined branch at bad942cb before rules 385.
// Never re-record to make a later change pass.
it('continues the recorded rules-384 gen-2 world', () => {
  const w = createWorld({ ...currentWorldSettings('normal', 'gen-2', { immigration: true }), rulesVersion: 384 });
  while (w.tick < 600) stepWorld(w);
  const saved = serializeWorld(w);
  const hash = (s: string) => createHash('sha256').update(s).digest('hex');
  const back = deserializeWorld(saved);
  for (let i = 0; i < 120; i++) { stepWorld(w); stepWorld(back); }
  const at600 = hash(saved);
  const at720 = hash(serializeWorld(w));
  console.log('v384 continuation baseline', JSON.stringify({ at600, at720, conservation: conservationReport(w).ok }));
  expect(at600).toBe('a77a995a304509144eed19389c874aa3b987e575ab48992d08b69d6ab630a55a');
  expect(at720).toBe('d3306a66085f51ba8bac7f03d6c6a193505fd2eaa84e8876fb3802c9c6064f71');
  expect(serializeWorld(back)).toBe(serializeWorld(w));
  expect(conservationReport(w).ok).toBe(true);
}, 120000);
