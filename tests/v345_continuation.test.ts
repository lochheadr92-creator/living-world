import { createHash } from 'node:crypto';
import { expect, it } from 'vitest';
import { deserializeWorld, serializeWorld } from '../src/app/save';
import { conservationReport } from '../src/sim/economy';
import { createWorld } from '../src/sim/factory';
import { currentWorldSettings } from '../src/sim/profiles';
import { stepWorld } from '../src/sim/world';

// Recorded on the rules 345 change before its successor.
// Never re-record to make a later change pass.
it('continues the recorded rules-345 gen-2 world', () => {
  const w = createWorld({ ...currentWorldSettings('normal', 'gen-2', { immigration: true }), rulesVersion: 345 });
  while (w.tick < 600) stepWorld(w);
  const saved = serializeWorld(w);
  const hash = (s: string) => createHash('sha256').update(s).digest('hex');
  const back = deserializeWorld(saved);
  for (let i = 0; i < 120; i++) { stepWorld(w); stepWorld(back); }
  const at600 = hash(saved);
  const at720 = hash(serializeWorld(w));
  console.log('v345 continuation baseline', JSON.stringify({ at600, at720, conservation: conservationReport(w).ok }));
  expect(at600).toBe('b77b5743eab6245434c9f07b3faf67481dfe9a05acbe999b2e346706fed3456c');
  expect(serializeWorld(back)).toBe(serializeWorld(w));
  expect(at720).toBe('f3da3424a9db7623d60c611fc83d43ca0711c7466d05be2e5f0b6457241d7fc4');
  expect(conservationReport(w).ok).toBe(true);
}, 120000);
