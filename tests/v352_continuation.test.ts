import { createHash } from 'node:crypto';
import { expect, it } from 'vitest';
import { deserializeWorld, serializeWorld } from '../src/app/save';
import { conservationReport } from '../src/sim/economy';
import { createWorld } from '../src/sim/factory';
import { currentWorldSettings } from '../src/sim/profiles';
import { stepWorld } from '../src/sim/world';

// Recorded on the rules 352 change before its successor.
// Never re-record to make a later change pass.
it('continues the recorded rules-352 gen-2 world', () => {
  const w = createWorld({ ...currentWorldSettings('normal', 'gen-2', { immigration: true }), rulesVersion: 352 });
  while (w.tick < 600) stepWorld(w);
  const saved = serializeWorld(w);
  const hash = (s: string) => createHash('sha256').update(s).digest('hex');
  const back = deserializeWorld(saved);
  for (let i = 0; i < 120; i++) { stepWorld(w); stepWorld(back); }
  const at600 = hash(saved);
  const at720 = hash(serializeWorld(w));
  console.log('v352 continuation baseline', JSON.stringify({ at600, at720, conservation: conservationReport(w).ok }));
  expect(at600).toBe('a47531a52ba21b265bc2786679d0e5e418573e9ae0ada95d18e9be9f92768afa');
  expect(serializeWorld(back)).toBe(serializeWorld(w));
  expect(at720).toBe('5db21d10b6a0032e602f24e0035ec1eab58c434bc0a71e417ac6a7f89b6c154e');
  expect(conservationReport(w).ok).toBe(true);
}, 120000);
