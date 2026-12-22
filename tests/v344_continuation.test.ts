import { createHash } from 'node:crypto';
import { expect, it } from 'vitest';
import { deserializeWorld, serializeWorld } from '../src/app/save';
import { conservationReport } from '../src/sim/economy';
import { createWorld } from '../src/sim/factory';
import { currentWorldSettings } from '../src/sim/profiles';
import { stepWorld } from '../src/sim/world';

// Recorded on the rules 344 change before its successor.
// Never re-record to make a later change pass.
it('continues the recorded rules-344 gen-2 world', () => {
  const w = createWorld({ ...currentWorldSettings('normal', 'gen-2', { immigration: true }), rulesVersion: 344 });
  while (w.tick < 600) stepWorld(w);
  const saved = serializeWorld(w);
  const hash = (s: string) => createHash('sha256').update(s).digest('hex');
  const back = deserializeWorld(saved);
  for (let i = 0; i < 120; i++) { stepWorld(w); stepWorld(back); }
  const at600 = hash(saved);
  const at720 = hash(serializeWorld(w));
  console.log('v344 continuation baseline', JSON.stringify({ at600, at720, conservation: conservationReport(w).ok }));
  expect(at600).toBe('899c9f388bed39ca42a7d2d365508eef608bbe2208c444d3a3d7f085cba1962e');
  expect(serializeWorld(back)).toBe(serializeWorld(w));
  expect(at720).toBe('b95c89a5de7fefb971b158124af4be837b32d4e63a746c9222d76995e9686d8e');
  expect(conservationReport(w).ok).toBe(true);
}, 120000);
