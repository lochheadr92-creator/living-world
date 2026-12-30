import { createHash } from 'node:crypto';
import { expect, it } from 'vitest';
import { deserializeWorld, serializeWorld } from '../src/app/save';
import { conservationReport } from '../src/sim/economy';
import { createWorld } from '../src/sim/factory';
import { currentWorldSettings } from '../src/sim/profiles';
import { stepWorld } from '../src/sim/world';

// Recorded on the combined branch at 88fa841c before rules 384.
// Never re-record to make a later change pass.
it('continues the recorded rules-383 gen-2 world', () => {
  const w = createWorld({ ...currentWorldSettings('normal', 'gen-2', { immigration: true }), rulesVersion: 383 });
  while (w.tick < 600) stepWorld(w);
  const saved = serializeWorld(w);
  const hash = (s: string) => createHash('sha256').update(s).digest('hex');
  const back = deserializeWorld(saved);
  for (let i = 0; i < 120; i++) { stepWorld(w); stepWorld(back); }
  const at600 = hash(saved);
  const at720 = hash(serializeWorld(w));
  console.log('v383 continuation baseline', JSON.stringify({ at600, at720, conservation: conservationReport(w).ok }));
  expect(at600).toBe('82da70cf787c18f9bc40bf09b424e52a141d2cc6aa7b42dfaaa563f9ca0985be');
  expect(serializeWorld(back)).toBe(serializeWorld(w));
  expect(at720).toBe('b716a5dd5d64eb7b92ae3680145d91ca62e14913380d2f17b874335dee72b201');
  expect(conservationReport(w).ok).toBe(true);
}, 120000);
