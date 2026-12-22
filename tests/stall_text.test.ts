import { expect, it } from 'vitest';
import { createWorld } from '../src/sim/factory';
import { createSite } from '../src/sim/buildings';
import { generateOptions } from '../src/sim/decision';
import { observe, putBelief } from '../src/sim/knowledge';
import { currentWorldSettings } from '../src/sim/profiles';
import { CURRENT_RULES_VERSION } from '../src/sim/rulesversion';

it.each([347, CURRENT_RULES_VERSION])('reports the household site shortfall before and after seeing the delivery at rules %i', version => {
  const w = createWorld({ ...currentWorldSettings('normal', 'river', { immigration: false }), rulesVersion: version });
  const p = w.persons[0];
  p.needs = { hunger: 100, thirst: 100, energy: 100, warmth: 100, safety: 100, social: 100 };
  const st = createSite(w, 'hut', 12, 12, p.hhId, p.id);
  st.delivered = { wood: 3 };
  // the person's belief is stale: it still thinks the full 8 wood + 4 stone are missing
  putBelief(p, { id: st.id, kind: 'site', x: st.x, y: st.y, btype: 'hut', hh: p.hhId, need: { wood: 8, stone: 4 }, progress: 0.2, amount: 0, max: 0, seen: w.tick, src: 'seen', from: 0, learned: w.tick });
  // Through 347 the rules 32 message uses the live ledger. At 348 a remote
  // household site changes the person's account only on learning of the load.
  if (version !== 347) {
    const away = generateOptions(w, p, true, true).blocked.find(b => b.targetId === st.id && b.kind === 'build');
    expect(away?.blocked).toContain('8 wood');
    expect(away?.blocked).not.toContain('5 wood');
    observe(w, p, st);
    expect(p.beliefs[st.id].need?.wood).toBe(5);
    // The same sight also corrects the stale 20% progress. A new site can
    // take its initial work before it has any stone.
    expect(generateOptions(w, p, true, true).options.some(o => o.targetId === st.id && o.kind === 'build')).toBe(true);
    st.work = st.workTotal * 0.06;
    observe(w, p, st);
  }
  const ctx = generateOptions(w, p, true, true);
  const blk = ctx.blocked.find((b) => b.targetId === st.id && b.kind === 'build');
  expect(blk).toBeDefined();
  expect(blk!.blocked).toContain('5 wood');   // 8 required minus 3 delivered
  expect(blk!.blocked).not.toContain('8 wood');
});
