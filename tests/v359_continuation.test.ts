import { createHash } from 'node:crypto';
import { expect, it } from 'vitest';
import { parseIntervention } from '../scripts/lab/lab';
import { deserializeWorld, serializeWorld } from '../src/app/save';
import { conservationReport } from '../src/sim/economy';
import { createWorld } from '../src/sim/factory';
import { currentWorldSettings } from '../src/sim/profiles';
import { stepWorld } from '../src/sim/world';

const world = (rulesVersion: number, seed = 'gen-2') => createWorld({ ...currentWorldSettings('normal', seed, { immigration: true }), rulesVersion });

// Recorded on the rules 359 change before its successor.
// Never re-record to make a later change pass.
it('continues the recorded rules-359 gen-2 world', () => {
  const w = world(359);
  while (w.tick < 600) stepWorld(w);
  const saved = serializeWorld(w);
  const hash = (s: string) => createHash('sha256').update(s).digest('hex');
  const back = deserializeWorld(saved);
  for (let i = 0; i < 120; i++) { stepWorld(w); stepWorld(back); }
  const at600 = hash(saved);
  const at720 = hash(serializeWorld(w));
  console.log('v359 continuation baseline', JSON.stringify({ at600, at720, conservation: conservationReport(w).ok }));
  expect(at600).toBe('fe00d0d1d7630c4ec9601988c5135b59ed590c8fd34ebea4c5d69cd06aea5d33');
  expect(serializeWorld(back)).toBe(serializeWorld(w));
  expect(at720).toBe('df3857d4af18158c4208007a62114ae5a76c7a8dbb5c03efdeb096090775f9a0');
  expect(conservationReport(w).ok).toBe(true);
}, 120000);

// odette has a founder's child 0.1 years short of sixteen, so the first days hold somebody the rule is about.
it('is rules 358 to the byte with the removal arm installed, in an ordinary world', () => {
  const run = (version: number, arm: boolean) => {
    const restore = arm ? parseIntervention('rich-no-leaving-home').install!() : () => {};
    try {
      const w = world(version, 'odette');
      while (w.tick < 7200) stepWorld(w);
      expect(conservationReport(w).ok).toBe(true);
      return serializeWorld(w).replace(`"rulesVersion":${version}`, '"rulesVersion":0');
    } finally { restore(); }
  };
  expect(run(359, true) === run(358, false)).toBe(true);
}, 300000);
