import { createHash } from 'node:crypto';
import { expect, it } from 'vitest';
import { deserializeWorld, serializeWorld } from '../src/app/save';
import { conservationReport } from '../src/sim/economy';
import { createWorld } from '../src/sim/factory';
import { currentWorldSettings } from '../src/sim/profiles';
import { stepWorld } from '../src/sim/world';

// Recorded on the rules 358 change before its successor.
// Never re-record to make a later change pass.
it('continues the recorded rules-358 gen-2 world', () => {
  const w = createWorld({ ...currentWorldSettings('normal', 'gen-2', { immigration: true }), rulesVersion: 358 });
  while (w.tick < 600) stepWorld(w);
  const saved = serializeWorld(w);
  const hash = (s: string) => createHash('sha256').update(s).digest('hex');
  const back = deserializeWorld(saved);
  for (let i = 0; i < 120; i++) { stepWorld(w); stepWorld(back); }
  const at600 = hash(saved);
  const at720 = hash(serializeWorld(w));
  console.log('v358 continuation baseline', JSON.stringify({ at600, at720, conservation: conservationReport(w).ok }));
  expect(at600).toBe('19928386d4bc74bd4ed7db31bb014c9e7931a3c343bfaa992b4c57bf94eeae69');
  expect(serializeWorld(back)).toBe(serializeWorld(w));
  expect(at720).toBe('3b0037074a81fe3b692e66ea5257ee49e3a7bdca408d472e097b799122813af4');
  expect(conservationReport(w).ok).toBe(true);
}, 120000);
