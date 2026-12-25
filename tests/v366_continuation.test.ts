import { createHash } from 'node:crypto';
import { expect, it } from 'vitest';
import { deserializeWorld, serializeWorld } from '../src/app/save';
import { conservationReport } from '../src/sim/economy';
import { createWorld } from '../src/sim/factory';
import { currentWorldSettings } from '../src/sim/profiles';
import { stepWorld } from '../src/sim/world';

// Recorded on the rules 366 change, and again on 24 December 2026 with its repair, before 366 landed and before its successor.
// Never re-record to make a later change pass.
it('continues the recorded rules-366 gen-2 world', () => {
  const w = createWorld({ ...currentWorldSettings('normal', 'gen-2', { immigration: true }), rulesVersion: 366 });
  while (w.tick < 600) stepWorld(w);
  const saved = serializeWorld(w);
  const hash = (s: string) => createHash('sha256').update(s).digest('hex');
  const back = deserializeWorld(saved);
  for (let i = 0; i < 120; i++) { stepWorld(w); stepWorld(back); }
  const at600 = hash(saved);
  const at720 = hash(serializeWorld(w));
  console.log('v366 continuation baseline', JSON.stringify({ at600, at720, conservation: conservationReport(w).ok }));
  expect(at600).toBe('71f69860feef328520fe83408bb6ee30a8672442f9256f3f6a81811aed5470d4');
  expect(serializeWorld(back)).toBe(serializeWorld(w));
  expect(at720).toBe('7fd10bc5e1e45668a10d48099226cf3bcdeb1625a9aec1f4cb291917597b9d59');
  expect(conservationReport(w).ok).toBe(true);
}, 120000);
