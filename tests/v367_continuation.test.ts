import { createHash } from 'node:crypto';
import { expect, it } from 'vitest';
import { deserializeWorld, serializeWorld } from '../src/app/save';
import { conservationReport } from '../src/sim/economy';
import { createWorld } from '../src/sim/factory';
import { currentWorldSettings } from '../src/sim/profiles';
import { stepWorld } from '../src/sim/world';

// Recorded on the rules 367 change before its successor.
// Never re-record to make a later change pass.
it('continues the recorded rules-367 gen-2 world', () => {
  const w = createWorld({ ...currentWorldSettings('normal', 'gen-2', { immigration: true }), rulesVersion: 367 });
  while (w.tick < 600) stepWorld(w);
  const saved = serializeWorld(w);
  const hash = (s: string) => createHash('sha256').update(s).digest('hex');
  const back = deserializeWorld(saved);
  for (let i = 0; i < 120; i++) { stepWorld(w); stepWorld(back); }
  const at600 = hash(saved);
  const at720 = hash(serializeWorld(w));
  console.log('v367 continuation baseline', JSON.stringify({ at600, at720, conservation: conservationReport(w).ok }));
  expect(at600).toBe('caae25c698c64f8f7b9e6c26219d154e1e93a4f0a42053250fec28b4ca6ac99b');
  expect(serializeWorld(back)).toBe(serializeWorld(w));
  expect(at720).toBe('41965ca84ee7a8c3f5342f5b55f8222585b75d0a727fecd887885260a820c2b9');
  expect(conservationReport(w).ok).toBe(true);
}, 120000);
