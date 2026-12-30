import { createHash } from 'node:crypto';
import { expect, it } from 'vitest';
import { deserializeWorld, serializeWorld } from '../src/app/save';
import { conservationReport } from '../src/sim/economy';
import { createWorld } from '../src/sim/factory';
import { currentWorldSettings } from '../src/sim/profiles';
import { stepWorld } from '../src/sim/world';

// Recorded on the rules 382 change before its successor.
// Never re-record to make a later change pass.
it('continues the recorded rules-382 gen-2 world', () => {
  const w = createWorld({ ...currentWorldSettings('normal', 'gen-2', { immigration: true }), rulesVersion: 382 });
  while (w.tick < 600) stepWorld(w);
  const saved = serializeWorld(w);
  const hash = (s: string) => createHash('sha256').update(s).digest('hex');
  const back = deserializeWorld(saved);
  for (let i = 0; i < 120; i++) { stepWorld(w); stepWorld(back); }
  const at600 = hash(saved);
  const at720 = hash(serializeWorld(w));
  console.log('v382 continuation baseline', JSON.stringify({ at600, at720, conservation: conservationReport(w).ok }));
  expect(at600).toBe('a229224b1555316a9a96255e4728740e86cbe1972eb86401f64a45a3fbb9a648');
  expect(serializeWorld(back)).toBe(serializeWorld(w));
  expect(at720).toBe('af507ff1e963099b1fd819fdd870cd6dfa7d76e867dedfd0079c63e8fbade162');
  expect(conservationReport(w).ok).toBe(true);
}, 120000);
