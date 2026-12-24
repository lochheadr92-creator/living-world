import { createHash } from 'node:crypto';
import { expect, it } from 'vitest';
import { deserializeWorld, serializeWorld } from '../src/app/save';
import { conservationReport } from '../src/sim/economy';
import { createWorld } from '../src/sim/factory';
import { currentWorldSettings } from '../src/sim/profiles';
import { stepWorld } from '../src/sim/world';

// Recorded on the rules 362 change before its successor.
// Never re-record to make a later change pass.
it('continues the recorded rules-362 gen-2 world', () => {
  const w = createWorld({ ...currentWorldSettings('normal', 'gen-2', { immigration: true }), rulesVersion: 362 });
  while (w.tick < 600) stepWorld(w);
  const saved = serializeWorld(w);
  const hash = (s: string) => createHash('sha256').update(s).digest('hex');
  const back = deserializeWorld(saved);
  for (let i = 0; i < 120; i++) { stepWorld(w); stepWorld(back); }
  const at600 = hash(saved);
  const at720 = hash(serializeWorld(w));
  console.log('v362 continuation baseline', JSON.stringify({ at600, at720, conservation: conservationReport(w).ok }));
  expect(at600).toBe('4bb8ce450231642519d7269f80601d24ad7207818736d68d6fbba363fa3e88ef');
  expect(serializeWorld(back)).toBe(serializeWorld(w));
  expect(at720).toBe('5571bc1a177bdd8fe857b3ac3a1e48dadac1a502066413fe0be84062a053ca77');
  expect(conservationReport(w).ok).toBe(true);
}, 120000);
