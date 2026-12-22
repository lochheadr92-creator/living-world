import { createHash } from 'node:crypto';
import { expect, it } from 'vitest';
import { deserializeWorld, serializeWorld } from '../src/app/save';
import { conservationReport } from '../src/sim/economy';
import { createWorld } from '../src/sim/factory';
import { currentWorldSettings } from '../src/sim/profiles';
import { stepWorld } from '../src/sim/world';

// Captured on 19 December 2026 from main ec615344 with the uncommitted rules 325 to 328 work, before rules 329
// (anticipation) was written. Never re-record it to make a later change pass.
it('continues the recorded rules-328 gen-2 world', () => {
  const w = createWorld({ ...currentWorldSettings('normal', 'gen-2', { immigration: true }), rulesVersion: 328 });
  while (w.tick < 600) stepWorld(w);
  const saved = serializeWorld(w);
  const hash = (s: string) => createHash('sha256').update(s).digest('hex');
  const back = deserializeWorld(saved);
  for (let i = 0; i < 120; i++) { stepWorld(w); stepWorld(back); }
  const at600 = hash(saved);
  const at720 = hash(serializeWorld(w));
  console.log('v328 continuation baseline', JSON.stringify({ at600, at720, conservation: conservationReport(w).ok }));
  expect(at600).toBe('743a98fb42d5f83c0e49ce3f8b9502ae3ed1c953a25c1a68a30c0e0c225112e8');
  expect(serializeWorld(back)).toBe(serializeWorld(w));
  expect(at720).toBe('7af6e3699387c2dea1acfaa4bd29871ebcb6cf1cec21c09b9369aebe8c15e99a');
  expect(conservationReport(w).ok).toBe(true);
}, 120000);
