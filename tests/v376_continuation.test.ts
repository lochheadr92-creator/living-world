import { createHash } from 'node:crypto';
import { expect, it } from 'vitest';
import { deserializeWorld, serializeWorld } from '../src/app/save';
import { conservationReport } from '../src/sim/economy';
import { createWorld } from '../src/sim/factory';
import { currentWorldSettings } from '../src/sim/profiles';
import { stepWorld } from '../src/sim/world';

// Recorded on the rules 376 change before its successor.
// Never re-record to make a later change pass.
it('continues the recorded rules-376 gen-2 world', () => {
  const w = createWorld({ ...currentWorldSettings('normal', 'gen-2', { immigration: true }), rulesVersion: 376 });
  while (w.tick < 600) stepWorld(w);
  const saved = serializeWorld(w);
  const hash = (s: string) => createHash('sha256').update(s).digest('hex');
  const back = deserializeWorld(saved);
  for (let i = 0; i < 120; i++) { stepWorld(w); stepWorld(back); }
  const at600 = hash(saved);
  const at720 = hash(serializeWorld(w));
  console.log('v376 continuation baseline', JSON.stringify({ at600, at720, conservation: conservationReport(w).ok }));
  expect(at600).toBe('e0f4c499a3d23799b25a0f74e14601a57fd23c54b57ce1aa134f9273e6349cbb');
  expect(serializeWorld(back)).toBe(serializeWorld(w));
  expect(at720).toBe('9ce89b787734a584aa641faa65d23beb2f0ac9b48cfa9bbe46a845d540fdead1');
  expect(conservationReport(w).ok).toBe(true);
}, 120000);
