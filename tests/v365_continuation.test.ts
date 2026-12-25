import { createHash } from 'node:crypto';
import { expect, it } from 'vitest';
import { deserializeWorld, serializeWorld } from '../src/app/save';
import { conservationReport } from '../src/sim/economy';
import { createWorld } from '../src/sim/factory';
import { currentWorldSettings } from '../src/sim/profiles';
import { stepWorld } from '../src/sim/world';

// Recorded on the rules 365 change before its successor.
// Never re-record to make a later change pass.
it('continues the recorded rules-365 gen-2 world', () => {
  const w = createWorld({ ...currentWorldSettings('normal', 'gen-2', { immigration: true }), rulesVersion: 365 });
  while (w.tick < 600) stepWorld(w);
  const saved = serializeWorld(w);
  const hash = (s: string) => createHash('sha256').update(s).digest('hex');
  const back = deserializeWorld(saved);
  for (let i = 0; i < 120; i++) { stepWorld(w); stepWorld(back); }
  const at600 = hash(saved);
  const at720 = hash(serializeWorld(w));
  console.log('v365 continuation baseline', JSON.stringify({ at600, at720, conservation: conservationReport(w).ok }));
  expect(at600).toBe('4bcb7db903cc8f5d70a3f4d0ad390333487a6f63ad9f5d58cdf488eca190dd6a');
  expect(serializeWorld(back)).toBe(serializeWorld(w));
  expect(at720).toBe('1492fcc0d8ae547b26d3c0297df5d22e05164a6c7be65897343b77626219736c');
  expect(conservationReport(w).ok).toBe(true);
}, 120000);
