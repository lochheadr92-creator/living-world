import { createHash } from 'node:crypto';
import { expect, it } from 'vitest';
import { deserializeWorld, serializeWorld } from '../src/app/save';
import { conservationReport } from '../src/sim/economy';
import { createWorld } from '../src/sim/factory';
import { currentWorldSettings } from '../src/sim/profiles';
import { stepWorld } from '../src/sim/world';

// Captured from unmodified 559a451a, before the rules-322 corrections.
it('continues the recorded rules-321 gen-2 world', () => {
  const w = createWorld({ ...currentWorldSettings('normal', 'gen-2', { immigration: true }), rulesVersion: 321 });
  while (w.tick < 600) stepWorld(w);
  const saved = serializeWorld(w);
  const hash = (s: string) => createHash('sha256').update(s).digest('hex');
  expect(hash(saved)).toBe('8e4d8c213d0bfbdc19395ac31bb44e1fc8a874802e9593bc5fb8bddecfcc6ea0');
  const back = deserializeWorld(saved);
  for (let i = 0; i < 120; i++) { stepWorld(w); stepWorld(back); }
  expect(serializeWorld(back)).toBe(serializeWorld(w));
  expect(hash(serializeWorld(w))).toBe('5acc646f2ab1db81ae281552769d847fea1af7ad23ca55c0a5058e560fff580b');
  expect(conservationReport(w).ok).toBe(true);
}, 120000);
