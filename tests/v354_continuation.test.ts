import { createHash } from 'node:crypto';
import { expect, it } from 'vitest';
import { deserializeWorld, serializeWorld } from '../src/app/save';
import { conservationReport } from '../src/sim/economy';
import { createWorld } from '../src/sim/factory';
import { currentWorldSettings } from '../src/sim/profiles';
import { stepWorld } from '../src/sim/world';

// Recorded on the rules 354 change before its successor.
// Never re-record to make a later change pass.
it('continues the recorded rules-354 gen-2 world', () => {
  const w = createWorld({ ...currentWorldSettings('normal', 'gen-2', { immigration: true }), rulesVersion: 354 });
  while (w.tick < 600) stepWorld(w);
  const saved = serializeWorld(w);
  const hash = (s: string) => createHash('sha256').update(s).digest('hex');
  const back = deserializeWorld(saved);
  for (let i = 0; i < 120; i++) { stepWorld(w); stepWorld(back); }
  const at600 = hash(saved);
  const at720 = hash(serializeWorld(w));
  console.log('v354 continuation baseline', JSON.stringify({ at600, at720, conservation: conservationReport(w).ok }));
  expect(at600).toBe('b001f4d95396e88ce474d17c01ffa6ac987c7c908b9b61c929551dbc5abd8e96');
  expect(serializeWorld(back)).toBe(serializeWorld(w));
  expect(at720).toBe('0885661b7c8982411327babd4cd595eeef3dd661bfa333c93ea214527b8891b7');
  expect(conservationReport(w).ok).toBe(true);
}, 120000);
