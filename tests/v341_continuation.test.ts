import { createHash } from 'node:crypto';
import { expect, it } from 'vitest';
import { deserializeWorld, serializeWorld } from '../src/app/save';
import { conservationReport } from '../src/sim/economy';
import { createWorld } from '../src/sim/factory';
import { currentWorldSettings } from '../src/sim/profiles';
import { stepWorld } from '../src/sim/world';

// Recorded on the rules 341 change before its successor.
// Never re-record to make a later change pass.
it('continues the recorded rules-341 gen-2 world', () => {
  const w = createWorld({ ...currentWorldSettings('normal', 'gen-2', { immigration: true }), rulesVersion: 341 });
  while (w.tick < 600) stepWorld(w);
  const saved = serializeWorld(w);
  const hash = (s: string) => createHash('sha256').update(s).digest('hex');
  const back = deserializeWorld(saved);
  for (let i = 0; i < 120; i++) { stepWorld(w); stepWorld(back); }
  const at600 = hash(saved);
  const at720 = hash(serializeWorld(w));
  console.log('v341 continuation baseline', JSON.stringify({ at600, at720, conservation: conservationReport(w).ok }));
  expect(at600).toBe('36b70bb2704528df015e33d9f730695cb9d9f85518ed11042579488086f08c90');
  expect(serializeWorld(back)).toBe(serializeWorld(w));
  expect(at720).toBe('20f97453dbf8370ed0914fbc98749163ad77b2deb073395824844f5a043831cb');
  expect(conservationReport(w).ok).toBe(true);
}, 120000);
