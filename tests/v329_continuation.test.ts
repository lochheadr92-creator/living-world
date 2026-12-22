import { createHash } from 'node:crypto';
import { expect, it } from 'vitest';
import { deserializeWorld, serializeWorld } from '../src/app/save';
import { conservationReport } from '../src/sim/economy';
import { createWorld } from '../src/sim/factory';
import { currentWorldSettings } from '../src/sim/profiles';
import { stepWorld } from '../src/sim/world';

// Recorded before writing rules 330 from main ec615344 with the uncommitted rules 325 through 329 work.
// Never re-record to make a later change pass.
it('continues the recorded rules-329 gen-2 world', () => {
  const w = createWorld({ ...currentWorldSettings('normal', 'gen-2', { immigration: true }), rulesVersion: 329 });
  while (w.tick < 600) stepWorld(w);
  const saved = serializeWorld(w);
  const hash = (s: string) => createHash('sha256').update(s).digest('hex');
  const back = deserializeWorld(saved);
  for (let i = 0; i < 120; i++) { stepWorld(w); stepWorld(back); }
  const at600 = hash(saved);
  const at720 = hash(serializeWorld(w));
  console.log('v329 continuation baseline', JSON.stringify({ at600, at720, conservation: conservationReport(w).ok }));
  expect(at600).toBe('614ebf95901608f427d0c33e1f4db68e2eefbe959e487cbd539bd1e66d81839b');
  expect(serializeWorld(back)).toBe(serializeWorld(w));
  expect(at720).toBe('3400ed947b96dacad94bac5fbb498d9b5cefd92e8d88d8f2aafde52787dc8bce');
  expect(conservationReport(w).ok).toBe(true);
}, 120000);
