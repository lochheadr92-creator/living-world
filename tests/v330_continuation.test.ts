import { createHash } from 'node:crypto';
import { expect, it } from 'vitest';
import { deserializeWorld, serializeWorld } from '../src/app/save';
import { conservationReport } from '../src/sim/economy';
import { createWorld } from '../src/sim/factory';
import { currentWorldSettings } from '../src/sim/profiles';
import { stepWorld } from '../src/sim/world';

// Recorded before writing rules 331 from main ec615344 with the uncommitted rules 325 through 330 work.
// Never re-record to make a later change pass.
it('continues the recorded rules-330 gen-2 world', () => {
  const w = createWorld({ ...currentWorldSettings('normal', 'gen-2', { immigration: true }), rulesVersion: 330 });
  while (w.tick < 600) stepWorld(w);
  const saved = serializeWorld(w);
  const hash = (s: string) => createHash('sha256').update(s).digest('hex');
  const back = deserializeWorld(saved);
  for (let i = 0; i < 120; i++) { stepWorld(w); stepWorld(back); }
  const at600 = hash(saved);
  const at720 = hash(serializeWorld(w));
  console.log('v330 continuation baseline', JSON.stringify({ at600, at720, conservation: conservationReport(w).ok }));
  expect(at600).toBe('98493b463f72734588c1b1de20949296188d0ed5093806cea0b4a14855e6094f');
  expect(serializeWorld(back)).toBe(serializeWorld(w));
  expect(at720).toBe('25760268193f1895a0cb5db39717ebabb729c7bc656de53f929a331fd07f53ad');
  expect(conservationReport(w).ok).toBe(true);
}, 120000);
