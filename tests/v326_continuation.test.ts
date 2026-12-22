import { createHash } from 'node:crypto';
import { expect, it } from 'vitest';
import { deserializeWorld, serializeWorld } from '../src/app/save';
import { conservationReport } from '../src/sim/economy';
import { createWorld } from '../src/sim/factory';
import { currentWorldSettings } from '../src/sim/profiles';
import { stepWorld } from '../src/sim/world';

// Captured on 19 December 2026 from main ec615344 with the uncommitted rules 325 and 326 work, before rules 327
// (learned preferences) was written. Never re-record it to make a later change pass.
it('continues the recorded rules-326 gen-2 world', () => {
  const w = createWorld({ ...currentWorldSettings('normal', 'gen-2', { immigration: true }), rulesVersion: 326 });
  while (w.tick < 600) stepWorld(w);
  const saved = serializeWorld(w);
  const hash = (s: string) => createHash('sha256').update(s).digest('hex');
  const back = deserializeWorld(saved);
  for (let i = 0; i < 120; i++) { stepWorld(w); stepWorld(back); }
  const at600 = hash(saved);
  const at720 = hash(serializeWorld(w));
  console.log('v326 continuation baseline', JSON.stringify({ at600, at720, conservation: conservationReport(w).ok }));
  expect(at600).toBe('1a2d8fa47101b910e6f735bbdd5316157d7cec27e65a5443b98737e8f5efbdad');
  expect(serializeWorld(back)).toBe(serializeWorld(w));
  expect(at720).toBe('0ab32e0cb77e3bca006450324c55c565ce2900da3895efab11e663b63416b41d');
  expect(conservationReport(w).ok).toBe(true);
}, 120000);
