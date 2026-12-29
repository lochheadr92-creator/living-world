import { createHash } from 'node:crypto';
import { expect, it } from 'vitest';
import { deserializeWorld, serializeWorld } from '../src/app/save';
import { conservationReport } from '../src/sim/economy';
import { createWorld } from '../src/sim/factory';
import { currentWorldSettings } from '../src/sim/profiles';
import { stepWorld } from '../src/sim/world';

// Recorded on the rules 380 change before its successor.
// Never re-record to make a later change pass.
it('continues the recorded rules-380 gen-2 world', () => {
  const w = createWorld({ ...currentWorldSettings('normal', 'gen-2', { immigration: true }), rulesVersion: 380 });
  while (w.tick < 600) stepWorld(w);
  const saved = serializeWorld(w);
  const hash = (s: string) => createHash('sha256').update(s).digest('hex');
  const back = deserializeWorld(saved);
  for (let i = 0; i < 120; i++) { stepWorld(w); stepWorld(back); }
  const at600 = hash(saved);
  const at720 = hash(serializeWorld(w));
  console.log('v380 continuation baseline', JSON.stringify({ at600, at720, conservation: conservationReport(w).ok }));
  expect(at600).toBe('dcaee749338814d7109ec35ed4a15174db1d80da0bb7a725766b341dd12c8bdc');
  expect(serializeWorld(back)).toBe(serializeWorld(w));
  expect(at720).toBe('67a3832a6bb78ada379e95332c891cff16575fec96eea63c1db460eb7fa6f23e');
  expect(conservationReport(w).ok).toBe(true);
}, 120000);
