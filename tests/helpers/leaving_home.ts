// STAGED contract household for rules 359: two parents in a hut and their grown child. The setup supplies the past (ages, a hope,
// a grievance, what is remembered). Choices go through the external selection boundary; walking, hauling, building and moving run live.
import { generateOptions, rankOptions } from '../../src/sim/decision';
import { DAY } from '../../src/sim/constants';
import { setExternalController } from '../../src/sim/external';
import { observe } from '../../src/sim/knowledge';
import { perceive } from '../../src/sim/perception';
import { newRelation } from '../../src/sim/relations';
import { makeSource } from '../../src/sim/sources';
import { stepWorld } from '../../src/sim/world';
import type { Person } from '../../src/sim/types';
import { addPerson, building, done, pin, stage } from './kit';

export function kin(parent: Person, child: Person): void {
  child.parents.push(parent.id);
  parent.children.push(child.id);
  child.relations[parent.id] = { ...newRelation(), kin: 'parent', affinity: 70, trust: 70, familiarity: 40 };
  parent.relations[child.id] = { ...newRelation(), kin: 'child', affinity: 70, trust: 70, familiarity: 40 };
}

export function familyFixture(o: { version?: number; partner?: boolean; vacant?: boolean; elderAlone?: boolean; hope?: boolean; baby?: boolean } = {}) {
  const s = stage('leaving-home'), w = s.w;
  w.settings.dynamics = 'rich';
  w.settings.rulesVersion = o.version ?? 359;
  w.tick = DAY + 600;
  const fed = { hunger: 98, thirst: 98, energy: 98 };
  const ada = addPerson(s, 'Ada', 40.5, 43.5, { ...fed, sex: 'f', age: o.elderAlone ? 66 : 45, inv: { berries: 4 } });
  const ben = o.elderAlone ? undefined : addPerson(s, 'Ben', 41.5, 43.5, { ...fed, sex: 'm', age: 46, hh: ada.hhId, inv: { berries: 4 } });
  const ivo = addPerson(s, 'Ivo', 40.5, 44.5, { ...fed, sex: 'm', age: 20, hh: ada.hhId, inv: { berries: 3 } });
  const mira = o.partner ? addPerson(s, 'Mira', 41.5, 44.5, { ...fed, sex: 'f', age: 21, hh: ada.hhId, inv: { berries: 3 } }) : undefined;
  const tot = o.baby ? addPerson(s, 'Tot', 42.5, 44.5, { ...fed, sex: 'f', age: 2, hh: ada.hhId }) : undefined;
  const hh = w.households.find((h) => h.id === ada.hhId)!;
  kin(ada, ivo);
  if (ben) kin(ben, ivo);
  if (tot) { kin(ivo, tot); if (mira) kin(mira, tot); }
  if (mira) for (const [a, b] of [[ivo, mira], [mira, ivo]]) { a.partnerId = b.id; a.relations[b.id] = { ...newRelation(), kin: 'partner', affinity: 70, trust: 60, familiarity: 40 }; }
  const home = building(s, 'hut', 38, 40, hh.id, { berries: 14, water: 6, wood: 2 });
  hh.homeId = home.id;
  const empty = o.vacant ? building(s, 'hut', 62, 40, 0) : undefined;
  const trees = [[46, 46], [47, 48], [48, 46], [49, 48]].map(([x, y]) => makeSource(w, 'tree', x, y, 10));
  done(s);
  w.sceneLabel = 'STAGED: a grown child, their parents and a home of their own';
  for (const p of w.persons) {
    pin(p);
    p.needs.warmth = 98;
    p.needs.safety = 98;
    p.goal = { kind: 'trade', since: 0, progress: 0, done: 0 };
    observe(w, p, home);
    for (const t of trees) observe(w, p, t);
  }
  if (o.hope !== false) ivo.goal = { kind: 'home', since: 0, progress: 0.25, done: 0 };
  if (empty) observe(w, ivo, empty);
  for (const p of w.persons) perceive(w, p);

  const keep = () => { for (const p of w.persons) { for (const k of ['hunger', 'thirst', 'energy', 'warmth', 'safety', 'social'] as const) p.needs[k] = Math.max(p.needs[k], 90); } };
  const keys = (p: Person) => generateOptions(w, p, true, true).options.filter((x) => x.make).map((x) => x.key);
  const blocked = (p: Person) => generateOptions(w, p, true, true).blocked.filter((b) => b.kind === 'leave_home').map((b) => b.blocked);
  function pass(ticks: number) { for (let i = 0; i < ticks; i++) { keep(); stepWorld(w); } }
  function choose(p: Person, key: string) {
    keep();
    perceive(w, p);
    const offered = rankOptions(generateOptions(w, p, true, true));
    const pick = offered.find((x) => x.key.startsWith(key));
    if (!pick?.make) throw new Error(`No offered ${key}: ${offered.map((x) => x.key).join(', ')} | ${blocked(p).join('; ')} | ${JSON.stringify(p.inv)}`);
    let picked = false;
    setExternalController({ controls: (_w, q) => q.id === p.id, choose: () => { if (picked) return { kind: 'defer' }; picked = true; return { kind: 'pick', key: pick.key }; } });
    p.cooldowns.pause = 0;
    p.nextThink = w.tick;
    stepWorld(w);
    if (!p.activity) throw new Error(`Did not start ${key}: ${JSON.stringify(p.lastResult)}`);
    return p.activity;
  }
  function run(p: Person, key: string, max = 1600) {
    const act = choose(p, key);
    for (let i = 0; i < max && p.activity?.id === act.id; i++) { keep(); stepWorld(w); }
    pin(p);
    if (p.activity?.id === act.id) throw new Error(`Still at ${key}: ${JSON.stringify(p.activity)}`);
    return p.lastResult!;
  }
  /** from the first thought to the day it may be said */
  const ponder = () => { pass(DAY + 400); ada.x = 40.5; ada.y = 43.5; for (const p of w.persons) perceive(w, p); };
  /** fetch, carry and build the marked-out lean-to with the ordinary options */
  const build = (p: Person) => {
    for (let i = 0; i < 20 && w.sites.length; i++) {
      const site = w.sites[0], ks = keys(p);
      const next = ks.find((k) => k === `haul:${site.id}`) ?? ks.find((k) => k === `build:${site.id}`) ?? ks.find((k) => /^gather:/.test(k) && trees.some((t) => k === `gather:${t.id}`));
      if (!next) { pass(DAY / 6); continue; } // night: wait for the light
      run(p, next);
    }
  };
  return { s, w, ada, ben, ivo, mira, tot, hh, home, empty, trees, keys, blocked, pass, choose, run, ponder, build };
}
