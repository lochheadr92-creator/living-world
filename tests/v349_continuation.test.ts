import { createHash } from 'node:crypto';
import { expect, it } from 'vitest';
import { deserializeWorld, serializeWorld } from '../src/app/save';
import { conservationReport } from '../src/sim/economy';
import { createWorld } from '../src/sim/factory';
import { currentWorldSettings } from '../src/sim/profiles';
import { stepWorld } from '../src/sim/world';

// Recorded on the rules 349 change before its successor.
// Never re-record to make a later change pass.
it('continues the recorded rules-349 gen-2 world', () => {
  const w = createWorld({ ...currentWorldSettings('normal', 'gen-2', { immigration: true }), rulesVersion: 349 });
  while (w.tick < 600) stepWorld(w);
  const saved = serializeWorld(w);
  const hash = (s: string) => createHash('sha256').update(s).digest('hex');
  const back = deserializeWorld(saved);
  for (let i = 0; i < 120; i++) { stepWorld(w); stepWorld(back); }
  const at600 = hash(saved);
  const at720 = hash(serializeWorld(w));
  console.log('v349 continuation baseline', JSON.stringify({ at600, at720, conservation: conservationReport(w).ok }));
  expect(at600).toBe('c310cff543dc49da062016436a8f127b5f48f779926ff6c83d9074f9bc9e0983');
  expect(serializeWorld(back)).toBe(serializeWorld(w));
  expect(at720).toBe('457dbbfdb5301b1b5f0bff6ac27bcced653dc22ca04c004c9f2be16d1a289b95');
  expect(conservationReport(w).ok).toBe(true);
}, 120000);
