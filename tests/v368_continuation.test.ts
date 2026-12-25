import { createHash } from 'node:crypto';
import { expect, it } from 'vitest';
import { deserializeWorld, serializeWorld } from '../src/app/save';
import { conservationReport } from '../src/sim/economy';
import { createWorld } from '../src/sim/factory';
import { currentWorldSettings } from '../src/sim/profiles';
import { stepWorld } from '../src/sim/world';

// Recorded on the rules 368 change before its successor.
// Never re-record to make a later change pass.
it('continues the recorded rules-368 gen-2 world', () => {
  const w = createWorld({ ...currentWorldSettings('normal', 'gen-2', { immigration: true }), rulesVersion: 368 });
  while (w.tick < 600) stepWorld(w);
  const saved = serializeWorld(w);
  const hash = (s: string) => createHash('sha256').update(s).digest('hex');
  const back = deserializeWorld(saved);
  for (let i = 0; i < 120; i++) { stepWorld(w); stepWorld(back); }
  const at600 = hash(saved);
  const at720 = hash(serializeWorld(w));
  console.log('v368 continuation baseline', JSON.stringify({ at600, at720, conservation: conservationReport(w).ok }));
  expect(at600).toBe('36e890b9ef4d21174d66b8d86be0d5695602ebde3e7085be1953ecc2101e8f79');
  expect(serializeWorld(back)).toBe(serializeWorld(w));
  expect(at720).toBe('81d05606bc68b574d941f48619e2b8289d4f86f373fa8a1f2d1885b35252b92b');
  expect(conservationReport(w).ok).toBe(true);
}, 120000);
