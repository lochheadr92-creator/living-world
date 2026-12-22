import { createHash } from 'node:crypto';
import { expect, it } from 'vitest';
import { deserializeWorld, serializeWorld } from '../src/app/save';
import { conservationReport } from '../src/sim/economy';
import { createWorld } from '../src/sim/factory';
import { currentWorldSettings } from '../src/sim/profiles';
import { stepWorld } from '../src/sim/world';

// Recorded on the rules 356 change before its successor.
// Never re-record to make a later change pass.
it('continues the recorded rules-356 gen-2 world', () => {
  const w = createWorld({ ...currentWorldSettings('normal', 'gen-2', { immigration: true }), rulesVersion: 356 });
  while (w.tick < 600) stepWorld(w);
  const saved = serializeWorld(w);
  const hash = (s: string) => createHash('sha256').update(s).digest('hex');
  const back = deserializeWorld(saved);
  for (let i = 0; i < 120; i++) { stepWorld(w); stepWorld(back); }
  const at600 = hash(saved);
  const at720 = hash(serializeWorld(w));
  console.log('v356 continuation baseline', JSON.stringify({ at600, at720, conservation: conservationReport(w).ok }));
  expect(at600).toBe('93bd6c97def1a1dc9ac023a6314c89ab97f46fba20e963926d4dd534ea9adb18');
  expect(serializeWorld(back)).toBe(serializeWorld(w));
  expect(at720).toBe('467f5d9c4f2c30ebf9901f01d514f0914769a73016e5837404c1e73f2da758cf');
  expect(conservationReport(w).ok).toBe(true);
}, 120000);
