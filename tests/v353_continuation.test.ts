import { createHash } from 'node:crypto';
import { expect, it } from 'vitest';
import { deserializeWorld, serializeWorld } from '../src/app/save';
import { conservationReport } from '../src/sim/economy';
import { createWorld } from '../src/sim/factory';
import { currentWorldSettings } from '../src/sim/profiles';
import { stepWorld } from '../src/sim/world';

// Recorded on the rules 353 change before its successor.
// Never re-record to make a later change pass.
it('continues the recorded rules-353 gen-2 world', () => {
  const w = createWorld({ ...currentWorldSettings('normal', 'gen-2', { immigration: true }), rulesVersion: 353 });
  while (w.tick < 600) stepWorld(w);
  const saved = serializeWorld(w);
  const hash = (s: string) => createHash('sha256').update(s).digest('hex');
  const back = deserializeWorld(saved);
  for (let i = 0; i < 120; i++) { stepWorld(w); stepWorld(back); }
  const at600 = hash(saved);
  const at720 = hash(serializeWorld(w));
  console.log('v353 continuation baseline', JSON.stringify({ at600, at720, conservation: conservationReport(w).ok }));
  expect(at600).toBe('2b8cf5f7c2909924a74ee383e014ea2f2eb555149b6dc4574a03366b41ac5813');
  expect(serializeWorld(back)).toBe(serializeWorld(w));
  expect(at720).toBe('57ddcd1074b44816a42b68636b8eba1a6e3d1da2c5ecb404e7b89006bf1e8ca8');
  expect(conservationReport(w).ok).toBe(true);
}, 120000);
