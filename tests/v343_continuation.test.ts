import { createHash } from 'node:crypto';
import { expect, it } from 'vitest';
import { deserializeWorld, serializeWorld } from '../src/app/save';
import { conservationReport } from '../src/sim/economy';
import { createWorld } from '../src/sim/factory';
import { currentWorldSettings } from '../src/sim/profiles';
import { stepWorld } from '../src/sim/world';

// Recorded on the rules 343 change before its successor.
// Never re-record to make a later change pass.
it('continues the recorded rules-343 gen-2 world', () => {
  const w = createWorld({ ...currentWorldSettings('normal', 'gen-2', { immigration: true }), rulesVersion: 343 });
  while (w.tick < 600) stepWorld(w);
  const saved = serializeWorld(w);
  const hash = (s: string) => createHash('sha256').update(s).digest('hex');
  const back = deserializeWorld(saved);
  for (let i = 0; i < 120; i++) { stepWorld(w); stepWorld(back); }
  const at600 = hash(saved);
  const at720 = hash(serializeWorld(w));
  console.log('v343 continuation baseline', JSON.stringify({ at600, at720, conservation: conservationReport(w).ok }));
  expect(at600).toBe('12a6878021e906b733c02f799809b7042aa05e54706a1fdea1f07517130e465d');
  expect(serializeWorld(back)).toBe(serializeWorld(w));
  expect(at720).toBe('88012e093581c6f3f4f31cf954d3a5caa82612e658107df03f1e9fdf40963f0e');
  expect(conservationReport(w).ok).toBe(true);
}, 120000);
