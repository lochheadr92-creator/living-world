import { createHash } from 'node:crypto';
import { expect, it } from 'vitest';
import { deserializeWorld, serializeWorld } from '../src/app/save';
import { conservationReport } from '../src/sim/economy';
import { createWorld } from '../src/sim/factory';
import { currentWorldSettings } from '../src/sim/profiles';
import { stepWorld } from '../src/sim/world';

// Recorded on the rules 379 change before its successor.
// Never re-record to make a later change pass.
it('continues the recorded rules-379 gen-2 world', () => {
  const w = createWorld({ ...currentWorldSettings('normal', 'gen-2', { immigration: true }), rulesVersion: 379 });
  while (w.tick < 600) stepWorld(w);
  const saved = serializeWorld(w);
  const hash = (s: string) => createHash('sha256').update(s).digest('hex');
  const back = deserializeWorld(saved);
  for (let i = 0; i < 120; i++) { stepWorld(w); stepWorld(back); }
  const at600 = hash(saved);
  const at720 = hash(serializeWorld(w));
  console.log('v379 continuation baseline', JSON.stringify({ at600, at720, conservation: conservationReport(w).ok }));
  expect(at600).toBe('482b4c78088dfade9dd7a5055a3d262f715a742269b04ba770e48e22836eab40');
  expect(serializeWorld(back)).toBe(serializeWorld(w));
  expect(at720).toBe('3679549c2b93547aaca86f9d2883f3d59068cb4998a2a29533663d14b3dd3d67');
  expect(conservationReport(w).ok).toBe(true);
}, 120000);
