import { createHash } from 'node:crypto';
import { expect, it } from 'vitest';
import { deserializeWorld, serializeWorld } from '../src/app/save';
import { conservationReport } from '../src/sim/economy';
import { createWorld } from '../src/sim/factory';
import { currentWorldSettings } from '../src/sim/profiles';
import { stepWorld } from '../src/sim/world';

// Recorded on the rules 378 change before its successor.
// Never re-record to make a later change pass.
it('continues the recorded rules-378 gen-2 world', () => {
  const w = createWorld({ ...currentWorldSettings('normal', 'gen-2', { immigration: true }), rulesVersion: 378 });
  while (w.tick < 600) stepWorld(w);
  const saved = serializeWorld(w);
  const hash = (s: string) => createHash('sha256').update(s).digest('hex');
  const back = deserializeWorld(saved);
  for (let i = 0; i < 120; i++) { stepWorld(w); stepWorld(back); }
  const at600 = hash(saved);
  const at720 = hash(serializeWorld(w));
  console.log('v378 continuation baseline', JSON.stringify({ at600, at720, conservation: conservationReport(w).ok }));
  expect(at600).toBe('3bc0a5afa2e13035dfd7889e6135dc74fea56e1c34dd3d71dd46f6a96d18043c');
  expect(serializeWorld(back)).toBe(serializeWorld(w));
  expect(at720).toBe('39cd643e36a45ca7357ca69b41c24019e44e601d8a93e02ec0ee564a18f28bcb');
  expect(conservationReport(w).ok).toBe(true);
}, 120000);
