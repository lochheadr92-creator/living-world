import { createHash } from 'node:crypto';
import { expect, it } from 'vitest';
import { deserializeWorld, serializeWorld } from '../src/app/save';
import { conservationReport } from '../src/sim/economy';
import { createWorld } from '../src/sim/factory';
import { currentWorldSettings } from '../src/sim/profiles';
import { stepWorld } from '../src/sim/world';

// Recorded on the rules 361 change before its successor.
// Never re-record to make a later change pass.
it('continues the recorded rules-361 gen-2 world', () => {
  const w = createWorld({ ...currentWorldSettings('normal', 'gen-2', { immigration: true }), rulesVersion: 361 });
  while (w.tick < 600) stepWorld(w);
  const saved = serializeWorld(w);
  const hash = (s: string) => createHash('sha256').update(s).digest('hex');
  const back = deserializeWorld(saved);
  for (let i = 0; i < 120; i++) { stepWorld(w); stepWorld(back); }
  const at600 = hash(saved);
  const at720 = hash(serializeWorld(w));
  console.log('v361 continuation baseline', JSON.stringify({ at600, at720, conservation: conservationReport(w).ok }));
  expect(at600).toBe('b0b6e00079df6d009f58bd4ae34e8141aa0ca9e03c02eb05a04e8bc86df3c8af');
  expect(serializeWorld(back)).toBe(serializeWorld(w));
  expect(at720).toBe('1fb892fc1618a4373b351cbdf5069aaf3462e8a515fb94f4f6283f6acbc632c5');
  expect(conservationReport(w).ok).toBe(true);
}, 120000);
