import { createHash } from 'node:crypto';
import { expect, it } from 'vitest';
import { deserializeWorld, serializeWorld } from '../src/app/save';
import { conservationReport } from '../src/sim/economy';
import { createWorld } from '../src/sim/factory';
import { currentWorldSettings } from '../src/sim/profiles';
import { stepWorld } from '../src/sim/world';

// Recorded on the rules 357 change before its successor.
// Never re-record to make a later change pass.
it('continues the recorded rules-357 gen-2 world', () => {
  const w = createWorld({ ...currentWorldSettings('normal', 'gen-2', { immigration: true }), rulesVersion: 357 });
  while (w.tick < 600) stepWorld(w);
  const saved = serializeWorld(w);
  const hash = (s: string) => createHash('sha256').update(s).digest('hex');
  const back = deserializeWorld(saved);
  for (let i = 0; i < 120; i++) { stepWorld(w); stepWorld(back); }
  const at600 = hash(saved);
  const at720 = hash(serializeWorld(w));
  console.log('v357 continuation baseline', JSON.stringify({ at600, at720, conservation: conservationReport(w).ok }));
  expect(at600).toBe('4cb8e2740297f0ea9b13891f11c29d01fb55adfc3bc6ad0a6220fc4d45802b27');
  expect(serializeWorld(back)).toBe(serializeWorld(w));
  expect(at720).toBe('eca9c57a4eb6061a300e435541ed48542bda26686fc470e92bd9fbcea949cebb');
  expect(conservationReport(w).ok).toBe(true);
}, 120000);
