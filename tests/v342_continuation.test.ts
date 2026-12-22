import { createHash } from 'node:crypto';
import { expect, it } from 'vitest';
import { deserializeWorld, serializeWorld } from '../src/app/save';
import { conservationReport } from '../src/sim/economy';
import { createWorld } from '../src/sim/factory';
import { currentWorldSettings } from '../src/sim/profiles';
import { stepWorld } from '../src/sim/world';

// Recorded on the rules 342 change before its successor.
// Never re-record to make a later change pass.
it('continues the recorded rules-342 gen-2 world', () => {
  const w = createWorld({ ...currentWorldSettings('normal', 'gen-2', { immigration: true }), rulesVersion: 342 });
  while (w.tick < 600) stepWorld(w);
  const saved = serializeWorld(w);
  const hash = (s: string) => createHash('sha256').update(s).digest('hex');
  const back = deserializeWorld(saved);
  for (let i = 0; i < 120; i++) { stepWorld(w); stepWorld(back); }
  const at600 = hash(saved);
  const at720 = hash(serializeWorld(w));
  console.log('v342 continuation baseline', JSON.stringify({ at600, at720, conservation: conservationReport(w).ok }));
  expect(at600).toBe('d27ccef4d9d5b7414c8dfd4c67ad33634f79a59deced5611b90e363ee103d660');
  expect(serializeWorld(back)).toBe(serializeWorld(w));
  expect(at720).toBe('063ddd36b7012ce78d549db292a92ea6394ce4618a93cbcd1c9c2d173ba2a6c1');
  expect(conservationReport(w).ok).toBe(true);
}, 120000);
