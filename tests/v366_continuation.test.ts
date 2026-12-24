import { createHash } from 'node:crypto';
import { expect, it } from 'vitest';
import { deserializeWorld, serializeWorld } from '../src/app/save';
import { conservationReport } from '../src/sim/economy';
import { createWorld } from '../src/sim/factory';
import { currentWorldSettings } from '../src/sim/profiles';
import { stepWorld } from '../src/sim/world';

// Recorded on the rules 366 change before its successor.
// Never re-record to make a later change pass.
it('continues the recorded rules-366 gen-2 world', () => {
  const w = createWorld({ ...currentWorldSettings('normal', 'gen-2', { immigration: true }), rulesVersion: 366 });
  while (w.tick < 600) stepWorld(w);
  const saved = serializeWorld(w);
  const hash = (s: string) => createHash('sha256').update(s).digest('hex');
  const back = deserializeWorld(saved);
  for (let i = 0; i < 120; i++) { stepWorld(w); stepWorld(back); }
  const at600 = hash(saved);
  const at720 = hash(serializeWorld(w));
  console.log('v366 continuation baseline', JSON.stringify({ at600, at720, conservation: conservationReport(w).ok }));
  expect(at600).toBe('12b617bb098628be7e2479fbfa0ac8f697b637e6af52671bfa378688f27c86fc');
  expect(serializeWorld(back)).toBe(serializeWorld(w));
  expect(at720).toBe('77c9bc4054fb4590ee34cda20da14559387bca8ad5cd74f604401b38a29e8bbe');
  expect(conservationReport(w).ok).toBe(true);
}, 120000);
