import { createHash } from 'node:crypto';
import { expect, it } from 'vitest';
import { deserializeWorld, serializeWorld } from '../src/app/save';
import { conservationReport } from '../src/sim/economy';
import { createWorld } from '../src/sim/factory';
import { currentWorldSettings } from '../src/sim/profiles';
import { stepWorld } from '../src/sim/world';

// Recorded on the rules 371 change before its successor.
// Never re-record to make a later change pass.
it('continues the recorded rules-371 gen-2 world', () => {
  const w = createWorld({ ...currentWorldSettings('normal', 'gen-2', { immigration: true }), rulesVersion: 371 });
  while (w.tick < 600) stepWorld(w);
  const saved = serializeWorld(w);
  const hash = (s: string) => createHash('sha256').update(s).digest('hex');
  const back = deserializeWorld(saved);
  for (let i = 0; i < 120; i++) { stepWorld(w); stepWorld(back); }
  const at600 = hash(saved);
  const at720 = hash(serializeWorld(w));
  console.log('v371 continuation baseline', JSON.stringify({ at600, at720, conservation: conservationReport(w).ok }));
  expect(at600).toBe('5cb2d02c9a7e62f32c40b9dc05c8db6a5883236d80b959d0d5769230cc71de33');
  expect(serializeWorld(back)).toBe(serializeWorld(w));
  expect(at720).toBe('4d6c4c0883c639dbf14d73dd28cfe37d973838f8bee4b4276d7fcd7fb096b2b0');
  expect(conservationReport(w).ok).toBe(true);
}, 120000);
