import { createHash } from 'node:crypto';
import { expect, it } from 'vitest';
import { deserializeWorld, serializeWorld } from '../src/app/save';
import { conservationReport } from '../src/sim/economy';
import { createWorld } from '../src/sim/factory';
import { currentWorldSettings } from '../src/sim/profiles';
import { stepWorld } from '../src/sim/world';

// Recorded on the rules 355 change before its successor.
// Never re-record to make a later change pass.
it('continues the recorded rules-355 gen-2 world', () => {
  const w = createWorld({ ...currentWorldSettings('normal', 'gen-2', { immigration: true }), rulesVersion: 355 });
  while (w.tick < 600) stepWorld(w);
  const saved = serializeWorld(w);
  const hash = (s: string) => createHash('sha256').update(s).digest('hex');
  const back = deserializeWorld(saved);
  for (let i = 0; i < 120; i++) { stepWorld(w); stepWorld(back); }
  const at600 = hash(saved);
  const at720 = hash(serializeWorld(w));
  console.log('v355 continuation baseline', JSON.stringify({ at600, at720, conservation: conservationReport(w).ok }));
  expect(at600).toBe('eb6ca5bb86c3c14be4a0ecf7306550c468f54735d4bef056b5fc6fa021f2afcb');
  expect(serializeWorld(back)).toBe(serializeWorld(w));
  expect(at720).toBe('a218f32527d6865d909d7a71d5e2e6a8e60e8654fb091e53c38c82464c59de64');
  expect(conservationReport(w).ok).toBe(true);
}, 120000);
