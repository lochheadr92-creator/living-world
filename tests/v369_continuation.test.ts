import { createHash } from 'node:crypto';
import { expect, it } from 'vitest';
import { deserializeWorld, serializeWorld } from '../src/app/save';
import { conservationReport } from '../src/sim/economy';
import { createWorld } from '../src/sim/factory';
import { currentWorldSettings } from '../src/sim/profiles';
import { stepWorld } from '../src/sim/world';

// Recorded on the rules 369 change before its successor.
// Never re-record to make a later change pass.
it('continues the recorded rules-369 gen-2 world', () => {
  const w = createWorld({ ...currentWorldSettings('normal', 'gen-2', { immigration: true }), rulesVersion: 369 });
  while (w.tick < 600) stepWorld(w);
  const saved = serializeWorld(w);
  const hash = (s: string) => createHash('sha256').update(s).digest('hex');
  const back = deserializeWorld(saved);
  for (let i = 0; i < 120; i++) { stepWorld(w); stepWorld(back); }
  const at600 = hash(saved);
  const at720 = hash(serializeWorld(w));
  console.log('v369 continuation baseline', JSON.stringify({ at600, at720, conservation: conservationReport(w).ok }));
  expect(at600).toBe('2f17bab2cf3fff284fbf94bc55d34dff463bee03a38c5cc73fafccf94cf47429');
  expect(serializeWorld(back)).toBe(serializeWorld(w));
  expect(at720).toBe('52acfb6dc2db4a647d6b95174dc1859305c1ebcb19d20910dfe4537a88c6e8ec');
  expect(conservationReport(w).ok).toBe(true);
}, 120000);
