import { createHash } from 'node:crypto';
import { expect, it } from 'vitest';
import { deserializeWorld, serializeWorld } from '../src/app/save';
import { conservationReport } from '../src/sim/economy';
import { createWorld } from '../src/sim/factory';
import { currentWorldSettings } from '../src/sim/profiles';
import { stepWorld } from '../src/sim/world';

// Captured on 19 December 2026 from main ec615344 with the uncommitted rules 325, 326 and 327 work, before rules 328
// (emotional memories) was written. Never re-record it to make a later change pass.
it('continues the recorded rules-327 gen-2 world', () => {
  const w = createWorld({ ...currentWorldSettings('normal', 'gen-2', { immigration: true }), rulesVersion: 327 });
  while (w.tick < 600) stepWorld(w);
  const saved = serializeWorld(w);
  const hash = (s: string) => createHash('sha256').update(s).digest('hex');
  const back = deserializeWorld(saved);
  for (let i = 0; i < 120; i++) { stepWorld(w); stepWorld(back); }
  const at600 = hash(saved);
  const at720 = hash(serializeWorld(w));
  console.log('v327 continuation baseline', JSON.stringify({ at600, at720, conservation: conservationReport(w).ok }));
  expect(at600).toBe('dc4eefb50864024906247adf11343bc6853d17b7a800be94de5fc20e11b2b7cf');
  expect(serializeWorld(back)).toBe(serializeWorld(w));
  expect(at720).toBe('4ccc298e4c0cf930145c9dced7298ec5c695905f3fcd53fa8d5a3555a01550b3');
  expect(conservationReport(w).ok).toBe(true);
}, 120000);
