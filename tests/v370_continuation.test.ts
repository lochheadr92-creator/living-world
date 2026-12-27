import { createHash } from 'node:crypto';
import { expect, it } from 'vitest';
import { deserializeWorld, serializeWorld } from '../src/app/save';
import { conservationReport } from '../src/sim/economy';
import { createWorld } from '../src/sim/factory';
import { currentWorldSettings } from '../src/sim/profiles';
import { stepWorld } from '../src/sim/world';

// Recorded on the rules 370 change before its successor.
// Never re-record to make a later change pass.
it('continues the recorded rules-370 gen-2 world', () => {
  const w = createWorld({ ...currentWorldSettings('normal', 'gen-2', { immigration: true }), rulesVersion: 370 });
  while (w.tick < 600) stepWorld(w);
  const saved = serializeWorld(w);
  const hash = (s: string) => createHash('sha256').update(s).digest('hex');
  const back = deserializeWorld(saved);
  for (let i = 0; i < 120; i++) { stepWorld(w); stepWorld(back); }
  const at600 = hash(saved);
  const at720 = hash(serializeWorld(w));
  console.log('v370 continuation baseline', JSON.stringify({ at600, at720, conservation: conservationReport(w).ok }));
  expect(at600).toBe('3bf2d6d8c9e73b033445810ccc96675606f8f8e52541aaf19fa8b2f3a54be63f');
  expect(serializeWorld(back)).toBe(serializeWorld(w));
  expect(at720).toBe('99676b529b8b5df60aa5674976d10ca37c53733859235a7f9587cb38f147b7db');
  expect(conservationReport(w).ok).toBe(true);
}, 120000);
