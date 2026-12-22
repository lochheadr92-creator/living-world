import { createHash } from 'node:crypto';
import { expect, it } from 'vitest';
import { deserializeWorld, serializeWorld } from '../src/app/save';
import { conservationReport } from '../src/sim/economy';
import { createWorld } from '../src/sim/factory';
import { currentWorldSettings } from '../src/sim/profiles';
import { stepWorld } from '../src/sim/world';

// Recorded on the rules 348 change before its successor.
// Never re-record to make a later change pass.
it('continues the recorded rules-348 gen-2 world', () => {
  const w = createWorld({ ...currentWorldSettings('normal', 'gen-2', { immigration: true }), rulesVersion: 348 });
  while (w.tick < 600) stepWorld(w);
  const saved = serializeWorld(w);
  const hash = (s: string) => createHash('sha256').update(s).digest('hex');
  const back = deserializeWorld(saved);
  for (let i = 0; i < 120; i++) { stepWorld(w); stepWorld(back); }
  const at600 = hash(saved);
  const at720 = hash(serializeWorld(w));
  console.log('v348 continuation baseline', JSON.stringify({ at600, at720, conservation: conservationReport(w).ok }));
  expect(at600).toBe('3e918a1ea762fa0ba86a33b5feba6287a9754a3e05e1ca6a4a4586a008de7c8e');
  expect(serializeWorld(back)).toBe(serializeWorld(w));
  expect(at720).toBe('7fe1d28ed8a5c1dadca62247f534d7fe3173769f594b862681858ea44be290aa');
  expect(conservationReport(w).ok).toBe(true);
}, 120000);
