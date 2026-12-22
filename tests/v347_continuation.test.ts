import { createHash } from 'node:crypto';
import { expect, it } from 'vitest';
import { deserializeWorld, serializeWorld } from '../src/app/save';
import { conservationReport } from '../src/sim/economy';
import { createWorld } from '../src/sim/factory';
import { currentWorldSettings } from '../src/sim/profiles';
import { stepWorld } from '../src/sim/world';

// Recorded on the rules 347 change before its successor.
// Never re-record to make a later change pass.
it('continues the recorded rules-347 gen-2 world', () => {
  const w = createWorld({ ...currentWorldSettings('normal', 'gen-2', { immigration: true }), rulesVersion: 347 });
  while (w.tick < 600) stepWorld(w);
  const saved = serializeWorld(w);
  const hash = (s: string) => createHash('sha256').update(s).digest('hex');
  const back = deserializeWorld(saved);
  for (let i = 0; i < 120; i++) { stepWorld(w); stepWorld(back); }
  const at600 = hash(saved);
  const at720 = hash(serializeWorld(w));
  console.log('v347 continuation baseline', JSON.stringify({ at600, at720, conservation: conservationReport(w).ok }));
  expect(at600).toBe('a5ff79683e7d3682fcff54fc0eed93093c34381d649c89a70ebba68172120057');
  expect(serializeWorld(back)).toBe(serializeWorld(w));
  expect(at720).toBe('6b510d4235dc4df78dcfde70e01623ca01b121bc28e2e2bbe943126b1cc7501a');
  expect(conservationReport(w).ok).toBe(true);
}, 120000);
