import { createHash } from 'node:crypto';
import { expect, it } from 'vitest';
import { deserializeWorld, serializeWorld } from '../src/app/save';
import { conservationReport } from '../src/sim/economy';
import { createWorld } from '../src/sim/factory';
import { currentWorldSettings } from '../src/sim/profiles';
import { stepWorld } from '../src/sim/world';

// Recorded on the rules 364 change before its successor.
// Never re-record to make a later change pass.
it('continues the recorded rules-364 gen-2 world', () => {
  const w = createWorld({ ...currentWorldSettings('normal', 'gen-2', { immigration: true }), rulesVersion: 364 });
  while (w.tick < 600) stepWorld(w);
  const saved = serializeWorld(w);
  const hash = (s: string) => createHash('sha256').update(s).digest('hex');
  const back = deserializeWorld(saved);
  for (let i = 0; i < 120; i++) { stepWorld(w); stepWorld(back); }
  const at600 = hash(saved);
  const at720 = hash(serializeWorld(w));
  console.log('v364 continuation baseline', JSON.stringify({ at600, at720, conservation: conservationReport(w).ok }));
  expect(at600).toBe('5230f7bf7744a2b5a4a6b069636019ae07378ab2c97bf9b4dd58f5053680d631');
  expect(serializeWorld(back)).toBe(serializeWorld(w));
  expect(at720).toBe('4555d6886d1bbc182a6f04b1514192871ae07e9b2f19ab485a1ab39c400a863f');
  expect(conservationReport(w).ok).toBe(true);
}, 120000);
