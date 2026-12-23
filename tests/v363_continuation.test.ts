import { createHash } from 'node:crypto';
import { expect, it } from 'vitest';
import { deserializeWorld, serializeWorld } from '../src/app/save';
import { conservationReport } from '../src/sim/economy';
import { createWorld } from '../src/sim/factory';
import { currentWorldSettings } from '../src/sim/profiles';
import { stepWorld } from '../src/sim/world';

// Recorded on the rules 363 change before its successor.
// Never re-record to make a later change pass.
it('continues the recorded rules-363 gen-2 world', () => {
  const w = createWorld({ ...currentWorldSettings('normal', 'gen-2', { immigration: true }), rulesVersion: 363 });
  while (w.tick < 600) stepWorld(w);
  const saved = serializeWorld(w);
  const hash = (s: string) => createHash('sha256').update(s).digest('hex');
  const back = deserializeWorld(saved);
  for (let i = 0; i < 120; i++) { stepWorld(w); stepWorld(back); }
  const at600 = hash(saved);
  const at720 = hash(serializeWorld(w));
  console.log('v363 continuation baseline', JSON.stringify({ at600, at720, conservation: conservationReport(w).ok }));
  expect(at600).toBe('651c5c6e64494bad806c06811524d3bd2c8a2df1fd92176c541eeb34e44d53e0');
  expect(serializeWorld(back)).toBe(serializeWorld(w));
  expect(at720).toBe('ceb92cdc7ccb5e38463bf4855d66dd4ed4e085e76ffaa1ff994363ef324c2591');
  expect(conservationReport(w).ok).toBe(true);
}, 120000);
