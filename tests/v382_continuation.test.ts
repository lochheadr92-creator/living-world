import { createHash } from 'node:crypto';
import { expect, it } from 'vitest';
import { deserializeWorld, serializeWorld } from '../src/app/save';
import { conservationReport } from '../src/sim/economy';
import { createWorld } from '../src/sim/factory';
import { currentWorldSettings } from '../src/sim/profiles';
import { stepWorld } from '../src/sim/world';

// Provisional 382 pin recorded at d65b3ba6 after composing 378-381 under 382.
// The isolated conversation baseline is preserved at 41847296.
// Never re-record to make a later change pass.
it('continues the recorded rules-382 gen-2 world', () => {
  const w = createWorld({ ...currentWorldSettings('normal', 'gen-2', { immigration: true }), rulesVersion: 382 });
  while (w.tick < 600) stepWorld(w);
  const saved = serializeWorld(w);
  const hash = (s: string) => createHash('sha256').update(s).digest('hex');
  const back = deserializeWorld(saved);
  for (let i = 0; i < 120; i++) { stepWorld(w); stepWorld(back); }
  const at600 = hash(saved);
  const at720 = hash(serializeWorld(w));
  console.log('v382 continuation baseline', JSON.stringify({ at600, at720, conservation: conservationReport(w).ok }));
  expect(at600).toBe('aa9ff44967f2062bf904b629154bbccd3f3f0946c499c17b328ef515510d2342');
  expect(serializeWorld(back)).toBe(serializeWorld(w));
  expect(at720).toBe('c477d67299d29606ea08ef818c76013686c7f8f499a70cd283d653920651c2f9');
  expect(conservationReport(w).ok).toBe(true);
}, 120000);
