import { createHash } from 'node:crypto';
import { expect, it } from 'vitest';
import { deserializeWorld, serializeWorld } from '../src/app/save';
import { conservationReport } from '../src/sim/economy';
import { createWorld } from '../src/sim/factory';
import { currentWorldSettings } from '../src/sim/profiles';
import { stepWorld } from '../src/sim/world';

// Recorded on the rules 340 home protection change before its successor.
// Never re-record to make a later change pass.
it('continues the recorded rules-340 gen-2 world', () => {
  const w = createWorld({ ...currentWorldSettings('normal', 'gen-2', { immigration: true }), rulesVersion: 340 });
  while (w.tick < 600) stepWorld(w);
  const saved = serializeWorld(w);
  const hash = (s: string) => createHash('sha256').update(s).digest('hex');
  const back = deserializeWorld(saved);
  for (let i = 0; i < 120; i++) { stepWorld(w); stepWorld(back); }
  const at600 = hash(saved);
  const at720 = hash(serializeWorld(w));
  console.log('v340 continuation baseline', JSON.stringify({ at600, at720, conservation: conservationReport(w).ok }));
  expect(at600).toBe('b7179b298340b789a8dd2ccc08e04dfb264e7da409adfb57c9b7292fa163c8c5');
  expect(serializeWorld(back)).toBe(serializeWorld(w));
  expect(at720).toBe('bf3dffac5e881f3b3879631edad25367c7b1f220fdb0749c981d438227ed9ae4');
  expect(conservationReport(w).ok).toBe(true);
}, 120000);
