import { createHash } from 'node:crypto';
import { expect, it } from 'vitest';
import { deserializeWorld, serializeWorld } from '../src/app/save';
import { conservationReport } from '../src/sim/economy';
import { createWorld } from '../src/sim/factory';
import { currentWorldSettings } from '../src/sim/profiles';
import { stepWorld } from '../src/sim/world';

// Recorded on the rules 381 change before its successor.
// Never re-record to make a later change pass.
it('continues the recorded rules-381 gen-2 world', () => {
  const w = createWorld({ ...currentWorldSettings('normal', 'gen-2', { immigration: true }), rulesVersion: 381 });
  while (w.tick < 600) stepWorld(w);
  const saved = serializeWorld(w);
  const hash = (s: string) => createHash('sha256').update(s).digest('hex');
  const back = deserializeWorld(saved);
  for (let i = 0; i < 120; i++) { stepWorld(w); stepWorld(back); }
  const at600 = hash(saved);
  const at720 = hash(serializeWorld(w));
  console.log('v381 continuation baseline', JSON.stringify({ at600, at720, conservation: conservationReport(w).ok }));
  expect(at600).toBe('09dbbac001a8a0aeb52a7d3b89f68ba0d4f08950a09f0828a83c255a8d6bef8b');
  expect(serializeWorld(back)).toBe(serializeWorld(w));
  expect(at720).toBe('ae13c1296e9d258b155dd485d137f2c20c36b100b3169218395509faab0db722');
  expect(conservationReport(w).ok).toBe(true);
}, 120000);
