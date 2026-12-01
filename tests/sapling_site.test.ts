// Rules 305 (src/sim/sapling_site.ts): a sapling never takes root in a doorway, nor where it would shut ground in. Every situation
// here is STAGED: it checks a rule, it is not an example of spontaneous behaviour. The ordinary-world origin is the river world at
// rules 303 and 304, where a self-seeded sapling took the door tile of the Sorrel hut and the two people inside died of thirst
// (C:\dev\_claude_scratch\arch-challenge-20261130\THIRST_TRACE.md). Each check has the rules-303 contrast, so the older seeding is
// shown to be kept. `seedSapling` is the function `updateSources` calls with the tile a grown tree's seed has landed on.
import { afterEach, describe, expect, it } from 'vitest';
import { parseIntervention } from '../scripts/lab/lab';
import { createSite } from '../src/sim/buildings';
import { conservationReport } from '../src/sim/economy';
import { canEnterHome, doorPoint, enterHome, leaveHome } from '../src/sim/habitation';
import { isWalkable } from '../src/sim/registry';
import { CURRENT_RULES_VERSION, SUPPORTED_RULES_VERSIONS } from '../src/sim/rulesversion';
import { SAPLING_SITE_PARTS, saplingMayTake, setSaplingSite } from '../src/sim/sapling_site';
import { makeSource, seedSapling } from '../src/sim/sources';
import { addPerson, building, done, pin, stage } from './helpers/kit';

afterEach(() => setSaplingSite(true));

const HX = 60, HY = 60;
/** Ada is inside her household's hut, well away from the camp's hub; Ben, of another household, stands some way off. */
function scene(version: number, dynamics: 'rich' | 'authored' = 'rich') {
  const s = stage(`sapling-site-${version}-${dynamics}`);
  s.w.settings = { ...s.w.settings, dynamics, rulesVersion: version };
  const ada = addPerson(s, 'Ada', HX + 0.5, HY + 3.5, { age: 30, hunger: 100, thirst: 100, energy: 100 });
  const hut = building(s, 'hut', HX, HY, ada.hhId);
  s.w.households.find((h) => h.id === ada.hhId)!.homeId = hut.id;
  const ben = addPerson(s, 'Ben', HX + 6.5, HY + 6.5, { age: 30, hunger: 100, thirst: 100, energy: 100 });
  done(s);
  pin(ada); pin(ben);
  if (dynamics === 'rich') { Object.assign(ada, doorPoint(hut)); expect(enterHome(s.w, ada, hut)).toBeNull(); }
  s.w.stats.treeCap = 1e6;
  return { w: s.w, ada, ben, hut, door: { x: hut.doorX, y: hut.doorY } };
}

describe('rules 305 is registered', () => {
  it('is registered and supported (the current version may be later), and 304 is not', () => {
    expect(CURRENT_RULES_VERSION).toBeGreaterThanOrEqual(305);
    expect(SUPPORTED_RULES_VERSIONS).toContain(305);
    expect(SUPPORTED_RULES_VERSIONS).not.toContain(304);
    expect(SAPLING_SITE_PARTS).toEqual(['door', 'access']);
  });
});

describe('a seed that lands on a doorstep', () => {
  it('at 303 the sapling takes the door tile and the person inside is shut in; at 305 it is not sown and she walks out', () => {
    for (const version of [303, 305]) {
      const f = scene(version);
      const tree = seedSapling(f.w, f.door.x, f.door.y);
      expect(!!tree, `a sapling on the door tile at rules ${version}`).toBe(version < 305);
      expect(isWalkable(f.w, f.door.x, f.door.y), `door walkable at rules ${version}`).toBe(version >= 305);
      expect(leaveHome(f.w, f.ada), `Ada leaving at rules ${version}`).toBe(version < 305 ? 'home exit is blocked' : null);
      expect(conservationReport(f.w).ok).toBe(true);
    }
  });

  it('at 303 nobody can enter the home again either; at 305 a housemate at the door walks in', () => {
    for (const version of [303, 305]) {
      const f = scene(version);
      expect(leaveHome(f.w, f.ada)).toBeNull();
      f.ada.x = HX + 4.5; f.ada.y = HY + 4.5; // she has stepped away: nobody stands on the door tile
      seedSapling(f.w, f.door.x, f.door.y);
      Object.assign(f.ada, doorPoint(f.hut));
      expect(canEnterHome(f.w, f.ada, f.hut), `entering at rules ${version}`).toBe(version < 305 ? 'home entrance is blocked' : null);
    }
  });

  it('the door of a site that is still being built is kept clear too', () => {
    const f = scene(305);
    const site = createSite(f.w, 'hut', HX + 8, HY, f.ada.hhId, f.ada.id);
    expect(seedSapling(f.w, site.x, site.y + site.h)).toBeNull();
    expect(isWalkable(f.w, site.x, site.y + site.h)).toBe(true);
    const old = scene(303);
    const oldSite = createSite(old.w, 'hut', HX + 8, HY, old.ada.hhId, old.ada.id);
    expect(seedSapling(old.w, oldSite.x, oldSite.y + oldSite.h)).not.toBeNull();
  });
});

describe('a seed that would close the last way to a door', () => {
  /** trees already stand either side of the door tile: the tile in front of it is the only way in or out */
  function hemmed(version: number) {
    const f = scene(version);
    makeSource(f.w, 'tree', f.door.x - 1, f.door.y, 5);
    makeSource(f.w, 'tree', f.door.x + 1, f.door.y, 5);
    return f;
  }
  it('at 303 it is sown; at 305 it is refused, and the same seed one tile further out is sown', () => {
    const old = hemmed(303);
    expect(seedSapling(old.w, old.door.x, old.door.y + 1)).not.toBeNull();
    const f = hemmed(305);
    expect(seedSapling(f.w, f.door.x, f.door.y + 1)).toBeNull();
    expect(leaveHome(f.w, f.ada)).toBeNull();
    expect(seedSapling(f.w, f.door.x, f.door.y + 3)).not.toBeNull();
  });
  it('with only the access part off it is sown again, and the door tile itself is still refused', () => {
    setSaplingSite(false, 'access');
    const f = hemmed(305);
    expect(seedSapling(f.w, f.door.x, f.door.y + 1)).not.toBeNull();
    expect(seedSapling(f.w, f.door.x, f.door.y)).toBeNull();
  });
  it('a seed does not take root under somebody standing outdoors at 305, and did at 303', () => {
    for (const version of [303, 305]) {
      const f = scene(version);
      const tree = seedSapling(f.w, Math.floor(f.ben.x), Math.floor(f.ben.y));
      expect(!!tree, `under Ben at rules ${version}`).toBe(version < 305);
    }
  });
});

describe('what is left as it was', () => {
  it('open ground takes a sapling at 305 as at 303', () => {
    for (const version of [303, 305]) {
      const f = scene(version);
      const tree = seedSapling(f.w, HX + 10, HY + 10);
      expect(tree?.type).toBe('tree');
      expect(tree?.growth).toBe(0.02);
      expect(conservationReport(f.w).ok).toBe(true);
    }
  });
  it('with the switch off, or through the lab arm, a rules-305 world sows the sapling in the doorway as before', () => {
    setSaplingSite(false);
    const off = scene(305);
    expect(saplingMayTake(off.w, off.door.x, off.door.y)).toBe(true);
    expect(seedSapling(off.w, off.door.x, off.door.y)).not.toBeNull();
    setSaplingSite(true);
    const armed = scene(305);
    const undo = parseIntervention('rich-no-sapling-site').install!();
    expect(seedSapling(armed.w, armed.door.x, armed.door.y)).not.toBeNull();
    undo();
    const back = scene(305);
    expect(seedSapling(back.w, back.door.x, back.door.y)).toBeNull();
    // one part through its own arm: with the door part off, the door of a site still being built is sown on again (the access
    // part asks about standing buildings' doors only), and the door of the standing hut is still refused by the access part
    const part = scene(305);
    const site = createSite(part.w, 'hut', HX + 8, HY, part.ada.hhId, part.ada.id);
    const undoPart = parseIntervention('rich-no-sapling-site-door').install!();
    expect(seedSapling(part.w, site.x, site.y + site.h)).not.toBeNull();
    expect(seedSapling(part.w, part.door.x, part.door.y)).toBeNull();
    undoPart();
  });
  it('an authored world keeps the old seeding', () => {
    const f = scene(305, 'authored');
    expect(seedSapling(f.w, f.door.x, f.door.y)).not.toBeNull();
  });
});
