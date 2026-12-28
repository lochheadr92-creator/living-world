// Rules 359 (src/sim/leaving_home.ts, docs/LEAVING_HOME_359.md). Everything here is STAGED: it proves the contract, not how often it happens.
import { deepHash } from './helpers/golden';
import { afterEach, expect, it } from 'vitest';
import { parseIntervention } from '../scripts/lab/lab';
import { deserializeWorld, serializeWorld } from '../src/app/save';
import { destroyBuilding } from '../src/sim/buildings';
import { DAY } from '../src/sim/constants';
import { generateOptions } from '../src/sim/decision';
import { conservationReport } from '../src/sim/economy';
import { setExternalController } from '../src/sim/external';
import { addToHousehold, createHousehold } from '../src/sim/households';
import { openGrievance } from '../src/sim/grievance';
import { describePerson } from '../src/sim/inspect';
import { observe } from '../src/sim/knowledge';
import { LEAVING_RETRY, LEAVING_TRY, PARENT_UNSEEN, isLeaversHome, leavingHomeOn, leavingWishes, neededAtHome, setLeavingHome, stayingReason } from '../src/sim/leaving_home';
import { goalProgress } from '../src/sim/life';
import { killPerson } from '../src/sim/lifecycle';
import { perceive } from '../src/sim/perception';
import { clearanceBlocker } from '../src/sim/retire_lean_to';
import { hashWorld, stepWorld } from '../src/sim/world';
import { familyFixture } from './helpers/leaving_home';

afterEach(() => { setExternalController(null); setLeavingHome(true); });
type F = ReturnType<typeof familyFixture>;
const events = (f: F, text: string) => f.w.events.filter((e) => e.text.includes(text));
const leaving = (f: F) => f.keys(f.ivo).filter((k) => k.startsWith('leave_home'));
/** said aloud to Ada, with the plan now open */
function told(o: Parameters<typeof familyFixture>[0] = {}): F {
  const f = familyFixture(o);
  f.ponder();
  f.run(f.ivo, 'leave_home:say');
  expect(f.ivo.leavingHome?.phase).toBe('looking');
  return f;
}

it('hope, a day of it, saying it aloud, a lean-to by ordinary work, the move, and what lasts', () => {
  const f = familyFixture(), { w, ada, ben, ivo, hh, home } = f;
  expect(goalProgress(w, ivo, ivo.goal!)).toBe(0.25); // a parent's hut is not a home of his own
  expect(leaving(f)).toEqual([]);
  f.pass(DAY / 2);
  expect(ivo.leavingHome).toMatchObject({ phase: 'considering', reason: 'hope', from: hh.id, fromHome: home.id });
  expect(leaving(f)).toEqual([]); // a passing thought is not acted on
  f.ponder();
  expect(leaving(f)).toEqual([`leave_home:say:${ada.id}`]);
  f.run(ivo, 'leave_home:say');
  expect(ivo.leavingHome).toMatchObject({ phase: 'looking', deadline: ivo.leavingHome!.told! + LEAVING_TRY });
  expect(ivo.leavingHome!.heard).toContain(ada.id);
  expect(events(f, 'means to leave the')).toHaveLength(1);
  expect(ada.log.some((l) => l.text.includes('means to set up a home of his own'))).toBe(true);
  expect(ada.relations[ivo.id].history.some((h) => h.text.includes('setting up a home of his own'))).toBe(true);

  f.run(ivo, 'leave_home:plan');
  expect(w.sites).toHaveLength(1);
  const site = w.sites[0];
  expect(ivo.leavingHome!.site).toEqual({ id: site.id, x: site.x, y: site.y });
  expect(site.hhId).toBe(hh.id);
  // the family can help with the ordinary work once they have seen the site
  observe(w, ben!, site);
  expect(f.keys(ben!).some((k) => k.startsWith('gather:'))).toBe(true);
  f.build(ivo);
  const lean = w.buildings.find((b) => b.type === 'lean_to')!;
  expect(lean.hhId).toBe(hh.id);
  expect(hh.homeId).toBe(home.id);
  // it is not an old shelter to clear out, nor a second larder
  expect(isLeaversHome(w, hh.id, lean)).toBe(true);
  observe(w, ben!, lean);
  const carried = ben!.inv.berries;
  ben!.inv.berries = 8;
  expect(f.keys(ben!).filter((k) => k.includes(String(lean.id)) && /^(deposit|clear)/.test(k))).toEqual([]);
  expect(clearanceBlocker(w, ben!, lean)).toBeDefined();
  delete ben!.failures[lean.id];
  ben!.inv.berries = carried;

  const store = { ...home.store.items }, pack = { ...ivo.inv };
  expect(conservationReport(w).ok).toBe(true);
  f.run(ivo, 'leave_home:found');
  const fresh = w.households.find((h) => h.id === ivo.hhId)!;
  expect(fresh).not.toBe(hh);
  expect(fresh).toMatchObject({ members: [ivo.id], homeId: lean.id, headId: ivo.id, townshipId: hh.townshipId });
  expect(lean.hhId).toBe(fresh.id);
  expect(hh.members).toEqual([ada.id, ben!.id]);
  expect(hh.homeId).toBe(home.id);
  expect(home.hhId).toBe(hh.id);
  expect(home.store.items.wood).toEqual(store.wood); // the family store is the family's
  expect(ivo.inv.berries ?? 0).toBeLessThanOrEqual(pack.berries ?? 0);
  expect(ivo.parents).toEqual([ada.id, ben!.id]);
  expect(ivo.relations[ada.id].kin).toBe('parent');
  expect(ivo.lifeEvent).toMatchObject({ kind: 'moved', about: fresh.id });
  expect(events(f, `and set up the ${fresh.name} household in a new lean-to`)).toHaveLength(1);
  expect(conservationReport(w).ok).toBe(true);
  const view = describePerson(w, ivo.id)!.householdHistory.join(' ');
  expect(view).toContain(`when Ivo left his parents' home`);
  expect(view).toContain('0 times');
  expect(goalProgress(w, ivo, ivo.goal!)).toBe(0.25);
  expect(f.keys(ivo).filter((k) => k.startsWith('leave_home'))).toEqual([]);
}, 60000);

it('looks in on the parents left behind at the home he remembers, and brings what they need', () => {
  const f = told({ vacant: true }), { w, ada, ben, ivo, empty } = f;
  f.run(ivo, 'leave_home:found');
  expect(ivo.leavingHome).toMatchObject({ phase: 'settled', home: empty!.id, parents: [ada.id, ben!.id] });
  const visits = () => generateOptions(w, ivo, true, true).options.filter((o) => o.key === `visit:${ada.id}`);
  f.pass(PARENT_UNSEEN + 10);
  delete ivo.whereabouts[ada.id];
  ivo.seen = [];
  const o = visits();
  expect(o).toHaveLength(1);
  expect(o[0].goal).toContain('Ada');
  const at = o[0].make!()!;
  expect(Math.hypot(at.tx - ivo.beliefs[f.home.id].x, at.ty - ivo.beliefs[f.home.id].y)).toBeLessThan(0.1);
  ivo.inv.berries = 8;
  ada.x = 40.5; ada.y = 43.5;
  ada.needs.hunger = 30;
  const before = conservationReport(w).ok;
  const act = f.choose(ivo, `visit:${ada.id}`);
  ada.needs.hunger = 30;
  for (let i = 0; i < 900 && ivo.activity?.id === act.id; i++) { ada.needs.hunger = Math.min(ada.needs.hunger, 40); stepWorld(w); }
  expect(ivo.lastResult?.outcome).toBe('success');
  expect(ivo.leavingHome!.visits).toBe(1);
  expect(events(f, 'went back to look in on Ada and brought')).toHaveLength(1);
  expect(conservationReport(w).ok).toBe(before);
  expect(ada.log.some((l) => l.text === 'Ivo came home to see me.')).toBe(true);
}, 60000);

it('a couple agrees first; the partner is told the place; their child comes and the parents keep the house', () => {
  const f = familyFixture({ partner: true, baby: true, vacant: true, hope: false }), { w, ada, ben, ivo, mira, tot, hh, empty } = f;
  f.ponder();
  expect(ivo.leavingHome).toMatchObject({ phase: 'considering', reason: 'partner' });
  expect(leaving(f)).toEqual([`leave_home:ask:${mira!.id}`]);
  f.run(ivo, 'leave_home:ask');
  expect(ivo.leavingHome).toMatchObject({ phase: 'agreed', partner: mira!.id });
  expect(events(f, 'agreed to look for a home of their own')).toHaveLength(1);
  f.run(ivo, 'leave_home:say');
  expect(leaving(f)).toEqual([`leave_home:tell:${mira!.id}`]);
  expect(mira!.beliefs[empty!.id]).toBeUndefined();
  f.run(ivo, 'leave_home:tell');
  expect(mira!.beliefs[empty!.id]).toMatchObject({ src: 'told', from: ivo.id });
  f.run(ivo, 'leave_home:found');
  const fresh = w.households.find((h) => h.id === ivo.hhId)!;
  expect(fresh.members).toEqual([ivo.id, mira!.id, tot!.id]);
  expect(fresh.homeId).toBe(empty!.id);
  expect(empty!.hhId).toBe(fresh.id);
  expect(mira!.beliefs[empty!.id].hh).toBe(fresh.id);
  expect(hh.members).toEqual([ada.id, ben!.id]);
  expect(events(f, 'left the').at(-1)!.text).toContain('with Mira and Tot');
  expect(conservationReport(w).ok).toBe(true);
}, 60000);

it('a partner may say no, and it is not asked again at once', () => {
  const f = familyFixture({ partner: true, hope: false }), { w, ivo, mira, hh } = f;
  f.ponder();
  mira!.relations[ivo.id].affinity = 5;
  f.run(ivo, 'leave_home:ask');
  expect(ivo.leavingHome).toMatchObject({ phase: 'ended', outcome: 'Mira is not sure enough of the two of them' });
  expect(ivo.hhId).toBe(hh.id);
  f.pass(DAY);
  expect(ivo.leavingHome!.phase).toBe('ended');
  expect(leaving(f)).toEqual([]);
  expect(ivo.cooldowns['leaving_home:retry']).toBeGreaterThan(w.tick);
  f.pass(LEAVING_RETRY);
  expect(ivo.leavingHome!.phase).toBe('considering'); // the wish came back
}, 60000);

it('a parent laid up with nobody else at home asks them to stay', () => {
  const f = familyFixture(), { w, ada, ben, ivo } = f;
  f.ponder();
  killPerson(w, ben!, 'old age');
  ada.injury = { kind: 'sprain', since: w.tick, until: w.tick + DAY, how: 'on the path' };
  f.run(ivo, 'leave_home:say');
  expect(ivo.leavingHome).toMatchObject({ phase: 'ended', outcome: 'Ada is laid up and asked them to stay until it passes' });
}, 60000);

it('stays for an old parent who would be alone, through a lean larder, in winter, unwell, or with nowhere to go', () => {
  const alone = familyFixture({ elderAlone: true });
  alone.ponder();
  expect(neededAtHome(alone.w, alone.ivo)).toBe('Ada is old and would be left alone');
  expect(alone.blocked(alone.ivo)).toEqual(['Ada is old and would be left alone']);
  expect(leaving(alone)).toEqual([]);

  const f = familyFixture(), { w, ivo, home } = f;
  f.ponder();
  expect(stayingReason(w, ivo)).toBeNull();
  const b = ivo.beliefs[home.id], items = b.items, inv = ivo.inv;
  b.items = {}; ivo.inv = {};
  expect(f.blocked(ivo)).toEqual(['there is too little food at home to divide']);
  b.items = items; ivo.inv = inv;
  ivo.health = 40;
  expect(stayingReason(w, ivo)).toBe('is not well enough for it');
  ivo.health = 100;
  const trees = ivo.bykind.tree;
  ivo.bykind.tree = [];
  expect(stayingReason(w, ivo)).toContain('too few trees');
  ivo.bykind.tree = trees;
  const tick = w.tick;
  w.tick = 11 * DAY;
  expect(stayingReason(w, ivo)).toBe('winter is no time to leave a roof');
  w.tick = tick;
  expect(stayingReason(w, ivo)).toBeNull();
}, 60000);

it('soreness at home is a reason, a crowded home is one, and contentment is none', () => {
  const f = familyFixture({ hope: false }), { w, ben, ivo } = f;
  expect(leavingWishes(w, ivo)).toEqual([]);
  f.ponder();
  expect(ivo.leavingHome).toBeUndefined();
  openGrievance(w, ivo, ben!, 'scarcity', 'Ben took the last fish', 26);
  expect(leavingWishes(w, ivo)[0]).toMatchObject({ reason: 'sore', why: 'sore with Ben at home (Ben took the last fish)' });
  ivo.beliefs[f.home.id].btype = 'lean_to';
  f.hh.members.push(...[1, 2].map((i) => { const q = { ...structuredClone(f.ben!), id: 90000 + i, activity: null }; w.byId.set(q.id, q); return q.id; }));
  expect(leavingWishes(w, ivo).map((x) => x.reason)).toEqual(['sore', 'crowded']);
  expect(leavingWishes(w, f.ada)).toEqual([]); // she is nobody's grown child here
}, 60000);

it('somebody else takes the empty home first: nothing changes hands', () => {
  const f = told({ vacant: true }), { w, ivo, hh, empty } = f;
  const act = f.choose(ivo, 'leave_home:found');
  empty!.hhId = 999999;
  for (let i = 0; i < 600 && ivo.activity?.id === act.id; i++) stepWorld(w);
  expect(ivo.lastResult).toMatchObject({ outcome: 'failed', detail: 'somebody has already moved in' });
  expect(empty!.hhId).toBe(999999);
  expect(ivo.hhId).toBe(hh.id);
  expect(ivo.leavingHome!.phase).toBe('looking');
  // he can still build
  expect(f.keys(ivo)).toContain('leave_home:plan');
}, 60000);

it('gives it up at the end of the time, and the marked-out site goes back to a heap', () => {
  const f = told(), { w, ivo } = f;
  f.run(ivo, 'leave_home:plan');
  const site = w.sites[0];
  site.delivered.wood = (site.delivered.wood ?? 0) + (ivo.inv.wood ?? 0);
  delete ivo.inv.wood;
  site.lastWorkTick = ivo.leavingHome!.deadline!;
  w.tick = ivo.leavingHome!.deadline! + 1;
  site.lastWorkTick = w.tick;
  f.pass(DAY / 8 + 1);
  expect(ivo.leavingHome).toMatchObject({ phase: 'ended', outcome: 'the lean-to was not ready in the time they gave it' });
  expect(w.sites).toHaveLength(0);
  expect(events(f, 'site was abandoned (Ivo is not leaving home after all)')).toHaveLength(1);
  expect(w.households).toHaveLength(1);
}, 60000);

it('losing the partner it was for ends it; dying mid-way leaves the household and its site whole', () => {
  const f = familyFixture({ partner: true, hope: false }), { w, ivo, mira, hh } = f;
  f.ponder();
  f.run(ivo, 'leave_home:ask');
  f.run(ivo, 'leave_home:say');
  killPerson(w, mira!, 'exposure');
  f.pass(DAY / 4 + 1);
  if (ivo.partnerId === 0) expect(ivo.leavingHome).toMatchObject({ phase: 'ended', outcome: 'the one it was meant for is gone' });
  else throw new Error('Ivo was beside her and should know');
  expect(ivo.hhId).toBe(hh.id);

  const g = told();
  g.run(g.ivo, 'leave_home:plan');
  const site = g.w.sites[0];
  killPerson(g.w, g.ivo, 'exposure');
  g.pass(DAY / 8 + 1);
  expect(g.w.sites[0]).toBe(site);
  expect(site.hhId).toBe(g.hh.id);
  expect(isLeaversHome(g.w, g.hh.id, { x: site.x, y: site.y, type: 'lean_to' })).toBe(false); // an ordinary household shelter from here on
  expect(conservationReport(g.w).ok).toBe(true);
}, 60000);

it('an agreement lapses with its reason, and somebody back under a parent\'s roof may leave again', () => {
  const f = familyFixture({ partner: true }), { w, ivo, mira } = f;
  f.ponder();
  f.run(ivo, 'leave_home:ask');
  expect(ivo.leavingHome!.phase).toBe('agreed');
  ivo.goal!.done = w.tick;
  addToHousehold(w, mira!, createHousehold(w, w.rng)); // she went to live elsewhere
  f.pass(DAY / 8 + 1);
  expect(ivo.leavingHome).toMatchObject({ phase: 'ended', outcome: 'the reason for it has passed' });

  const g = told({ vacant: true });
  g.run(g.ivo, 'leave_home:found');
  addToHousehold(g.w, g.ivo, g.hh); // moved back in
  g.pass(DAY / 8 + 1);
  expect(g.ivo.leavingHome).toMatchObject({ phase: 'considering', from: g.hh.id });
}, 60000);

it('is needed at home after all: the last other grown person dies', () => {
  const f = told(), { w, ada, ben, ivo } = f;
  ada.birthTick -= 25 * 12 * DAY; // an old woman by now
  killPerson(w, ben!, 'old age');
  f.pass(DAY / 8 + 1);
  expect(ivo.leavingHome).toMatchObject({ phase: 'ended', outcome: 'Ada is old and would be left alone' });
}, 60000);

it('the family loses its own home and keeps the lean-to', () => {
  const f = told(), { w, ivo, hh, home } = f;
  f.run(ivo, 'leave_home:plan');
  destroyBuilding(w, home, 'collapsed in a storm');
  expect(hh.homeId).toBe(0);
  f.build(ivo);
  const lean = w.buildings.find((b) => b.type === 'lean_to')!;
  expect(hh.homeId).toBe(lean.id);
  f.pass(DAY / 8 + 1);
  expect(ivo.leavingHome).toMatchObject({ phase: 'ended', outcome: 'the family lost its own home and needs the new one' });
  expect(ivo.hhId).toBe(hh.id);
}, 60000);

it.each([4, 5, 6] as const)('an interrupted walk to the new home survives a format %i save and ends the same', (format) => {
  const f = told({ vacant: true }), { w, ivo } = f;
  f.choose(ivo, 'leave_home:found');
  for (let i = 0; i < 12; i++) stepWorld(w);
  expect(ivo.activity).toMatchObject({ kind: 'leave_home', phase: 'travel' });
  setExternalController(null);
  const bytes = serializeWorld(w, format), copy = deserializeWorld(bytes);
  expect(serializeWorld(copy, format)).toBe(bytes);
  expect(deepHash(copy)).toBe(deepHash(w));
  for (let i = 0; i < 300; i++) { stepWorld(w); stepWorld(copy); }
  expect(serializeWorld(copy, format)).toBe(serializeWorld(w, format));
  expect(w.households).toHaveLength(2);
  expect(conservationReport(copy).ok).toBe(true);
}, 60000);

it('a save with a broken record is refused, and so is one from rules that never had it', () => {
  const f = told(), raw = serializeWorld(f.w);
  expect(() => deserializeWorld(raw)).not.toThrow();
  for (const [a, b] of [['"phase":"looking"', '"phase":"packing"'], ['"reason":"hope"', '"reason":"fate"'], [`"told":${f.ivo.leavingHome!.told}`, `"told":${f.w.tick + 5}`], ['"rulesVersion":359', '"rulesVersion":358']]) {
    expect(raw).toContain(a);
    expect(() => deserializeWorld(raw.replace(a, b))).toThrow(/leaving-home/);
  }
}, 60000);

it('listing options and opening the card change nothing', () => {
  const f = told({ vacant: true }), { w, ivo } = f;
  perceive(w, ivo);
  const before = serializeWorld(w);
  f.keys(ivo);
  expect(describePerson(w, ivo.id, { opportunities: true })!.householdHistory.join(' ')).toContain('of setting up a home of his own');
  expect(serializeWorld(w)).toBe(before);
}, 60000);

it('the removal arm runs as rules 358 did, and neither has a trace of it', () => {
  const life = (version: number, arm: boolean) => {
    const restore = arm ? parseIntervention('rich-no-leaving-home').install!() : () => {};
    try {
      expect(leavingHomeOn()).toBe(!arm);
      const f = familyFixture({ version, vacant: true });
      for (const p of f.w.persons) p.cooldowns.pause = 0;
      for (let i = 0; i < 2 * DAY; i++) stepWorld(f.w);
      return serializeWorld(f.w).replace(`"rulesVersion":${version}`, '"rulesVersion":0');
    } finally { restore(); }
  };
  const removed = life(359, true);
  expect(removed).toBe(life(358, false));
  expect(removed).not.toContain('leavingHome');
  expect(life(359, false)).toContain('leavingHome');
}, 120000);
