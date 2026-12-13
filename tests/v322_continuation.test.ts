import { createHash } from 'node:crypto';
import { expect, it } from 'vitest';
import { deserializeWorld, serializeWorld } from '../src/app/save';
import { conservationReport } from '../src/sim/economy';
import { createWorld } from '../src/sim/factory';
import { currentWorldSettings } from '../src/sim/profiles';
import { stepWorld } from '../src/sim/world';

// Captured from HEAD 6c77d8d, before rules-323 cart patience.
it('continues the recorded rules-322 gen-2 world', () => {
  const w = createWorld({ ...currentWorldSettings('normal', 'gen-2', { immigration: true }), rulesVersion: 322 });
  while (w.tick < 600) stepWorld(w);
  const saved = serializeWorld(w);
  const hash = (s: string) => createHash('sha256').update(s).digest('hex');
  const back = deserializeWorld(saved);
  for (let i = 0; i < 120; i++) { stepWorld(w); stepWorld(back); }
  const at600 = hash(saved);
  const at720 = hash(serializeWorld(w));
  console.log('v322 continuation baseline', JSON.stringify({ at600, at720, conservation: conservationReport(w).ok }));
  expect(at600).toBe('41ff2cb34b068d6af234c4e8138b4d6dc9cb7240e92ddd11c8421bd2843c6b7d');
  expect(serializeWorld(back)).toBe(serializeWorld(w));
  expect(at720).toBe('180cc036293a3d6398694d02609f57e8484a5ef11d940a704577c33caae4119c');
  expect(conservationReport(w).ok).toBe(true);
}, 120000);