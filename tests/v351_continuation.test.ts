import { createHash } from 'node:crypto';
import { expect, it } from 'vitest';
import { deserializeWorld, serializeWorld } from '../src/app/save';
import { conservationReport } from '../src/sim/economy';
import { createWorld } from '../src/sim/factory';
import { currentWorldSettings } from '../src/sim/profiles';
import { stepWorld } from '../src/sim/world';

// Recorded on the rules 351 change before its successor.
// Never re-record to make a later change pass.
it('continues the recorded rules-351 gen-2 world', () => {
  const w = createWorld({ ...currentWorldSettings('normal', 'gen-2', { immigration: true }), rulesVersion: 351 });
  while (w.tick < 600) stepWorld(w);
  const saved = serializeWorld(w);
  const hash = (s: string) => createHash('sha256').update(s).digest('hex');
  const back = deserializeWorld(saved);
  for (let i = 0; i < 120; i++) { stepWorld(w); stepWorld(back); }
  const at600 = hash(saved);
  const at720 = hash(serializeWorld(w));
  console.log('v351 continuation baseline', JSON.stringify({ at600, at720, conservation: conservationReport(w).ok }));
  expect(at600).toBe('3d7b84e93ee8a46eb7d369bd432cbb670638699c0ef391712eb2d0779fa0413c');
  expect(serializeWorld(back)).toBe(serializeWorld(w));
  expect(at720).toBe('eb36cc1673fae11a48b4a11c1655c42a85493caa21539818a2e5d4813f060301');
  expect(conservationReport(w).ok).toBe(true);
}, 120000);
