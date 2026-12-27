import { createHash } from 'node:crypto';
import { expect, it } from 'vitest';
import { deserializeWorld, serializeWorld } from '../src/app/save';
import { conservationReport } from '../src/sim/economy';
import { createWorld } from '../src/sim/factory';
import { currentWorldSettings } from '../src/sim/profiles';
import { stepWorld } from '../src/sim/world';

// Recorded on the rules 373 change before its successor.
// Never re-record to make a later change pass.
it('continues the recorded rules-373 gen-2 world', () => {
  const w = createWorld({ ...currentWorldSettings('normal', 'gen-2', { immigration: true }), rulesVersion: 373 });
  while (w.tick < 600) stepWorld(w);
  const saved = serializeWorld(w);
  const hash = (s: string) => createHash('sha256').update(s).digest('hex');
  const back = deserializeWorld(saved);
  for (let i = 0; i < 120; i++) { stepWorld(w); stepWorld(back); }
  const at600 = hash(saved);
  const at720 = hash(serializeWorld(w));
  console.log('v373 continuation baseline', JSON.stringify({ at600, at720, conservation: conservationReport(w).ok }));
  expect(at600).toBe('ea64745e0b0eaf93d8bd3d79d9bcc2d5ae030ce01cb9158fe78d0be2654ee0f2');
  expect(serializeWorld(back)).toBe(serializeWorld(w));
  expect(at720).toBe('335809b2ab1075be7cf2047449f0eb42d6d6dcf831e732b2173d26cd36971c64');
  expect(conservationReport(w).ok).toBe(true);
}, 120000);
