import { createHash } from 'node:crypto';
import { expect, it } from 'vitest';
import { deserializeWorld, serializeWorld } from '../src/app/save';
import { conservationReport } from '../src/sim/economy';
import { createWorld } from '../src/sim/factory';
import { currentWorldSettings } from '../src/sim/profiles';
import { stepWorld } from '../src/sim/world';

// Recorded before writing rules 332 from main ec615344 with the uncommitted rules 325 through 331 work.
// Never re-record to make a later change pass.
it('continues the recorded rules-331 gen-2 world', () => {
  const w = createWorld({ ...currentWorldSettings('normal', 'gen-2', { immigration: true }), rulesVersion: 331 });
  while (w.tick < 600) stepWorld(w);
  const saved = serializeWorld(w);
  const hash = (s: string) => createHash('sha256').update(s).digest('hex');
  const back = deserializeWorld(saved);
  for (let i = 0; i < 120; i++) { stepWorld(w); stepWorld(back); }
  const at600 = hash(saved);
  const at720 = hash(serializeWorld(w));
  console.log('v331 continuation baseline', JSON.stringify({ at600, at720, conservation: conservationReport(w).ok }));
  expect(at600).toBe('4608eb337cb1fced9086d5e6bb0950090cdcd860b4a131cfff33d372af6fb78e');
  expect(serializeWorld(back)).toBe(serializeWorld(w));
  expect(at720).toBe('96eccbaa2eccd01cb16ff8d6dc5f9823e243440e53a03a70b6adcb0be86570ab');
  expect(conservationReport(w).ok).toBe(true);
}, 120000);
