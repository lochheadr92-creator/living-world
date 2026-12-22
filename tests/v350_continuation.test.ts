import { createHash } from 'node:crypto';
import { expect, it } from 'vitest';
import { deserializeWorld, serializeWorld } from '../src/app/save';
import { conservationReport } from '../src/sim/economy';
import { createWorld } from '../src/sim/factory';
import { currentWorldSettings } from '../src/sim/profiles';
import { stepWorld } from '../src/sim/world';

// Recorded on the rules 350 change before its successor.
// Never re-record to make a later change pass.
it('continues the recorded rules-350 gen-2 world', () => {
  const w = createWorld({ ...currentWorldSettings('normal', 'gen-2', { immigration: true }), rulesVersion: 350 });
  while (w.tick < 600) stepWorld(w);
  const saved = serializeWorld(w);
  const hash = (s: string) => createHash('sha256').update(s).digest('hex');
  const back = deserializeWorld(saved);
  for (let i = 0; i < 120; i++) { stepWorld(w); stepWorld(back); }
  const at600 = hash(saved);
  const at720 = hash(serializeWorld(w));
  console.log('v350 continuation baseline', JSON.stringify({ at600, at720, conservation: conservationReport(w).ok }));
  expect(at600).toBe('4b54c978e8b141ad1da339631ba1a3839e85c2324d57e8e231ed9e188bb6f77b');
  expect(serializeWorld(back)).toBe(serializeWorld(w));
  expect(at720).toBe('887ac43000f052dc8ca6591a002b004975f49844ea513a4b4b25dfcd439c4639');
  expect(conservationReport(w).ok).toBe(true);
}, 120000);
