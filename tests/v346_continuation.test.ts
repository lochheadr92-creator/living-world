import { createHash } from 'node:crypto';
import { expect, it } from 'vitest';
import { deserializeWorld, serializeWorld } from '../src/app/save';
import { conservationReport } from '../src/sim/economy';
import { createWorld } from '../src/sim/factory';
import { currentWorldSettings } from '../src/sim/profiles';
import { stepWorld } from '../src/sim/world';

// Recorded on the rules 346 change before its successor.
// Never re-record to make a later change pass.
it('continues the recorded rules-346 gen-2 world', () => {
  const w = createWorld({ ...currentWorldSettings('normal', 'gen-2', { immigration: true }), rulesVersion: 346 });
  while (w.tick < 600) stepWorld(w);
  const saved = serializeWorld(w);
  const hash = (s: string) => createHash('sha256').update(s).digest('hex');
  const back = deserializeWorld(saved);
  for (let i = 0; i < 120; i++) { stepWorld(w); stepWorld(back); }
  const at600 = hash(saved);
  const at720 = hash(serializeWorld(w));
  console.log('v346 continuation baseline', JSON.stringify({ at600, at720, conservation: conservationReport(w).ok }));
  expect(at600).toBe('83ad0a2385d9ee2d5fc2ac10fccc0cdf97f416de38740ed74459f5629b7bc847');
  expect(serializeWorld(back)).toBe(serializeWorld(w));
  expect(at720).toBe('4c1106c9b73f39ce4894defd73302190c1ecdf7ba28aaf9337c2ac4b8b7af7c4');
  expect(conservationReport(w).ok).toBe(true);
}, 120000);
