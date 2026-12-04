// Rules 313 (src/sim/make_up.ts, docs/MAKE_UP.md): make up a closed kindness, a late tool, or a failed mend. Every situation here is STAGED.
import { afterEach, expect, it } from 'vitest';
import { parseIntervention } from '../scripts/lab/lab';
import { deserializeWorld, serializeWorld } from '../src/app/save';
import { startActivity } from '../src/sim/activities';
import { DAY } from '../src/sim/constants';
import { generateOptions } from '../src/sim/decision';
import { conservationReport, invRoom } from '../src/sim/economy';
import { dayFraction, lightAt } from '../src/sim/environment';
import { householdHistory } from '../src/sim/history';
import { closedKindness, dueKindness } from '../src/sim/kindness';
import { poorBorrower } from '../src/sim/loan_history';
import { answerMakeUp, makeUpOn, setMakeUp } from '../src/sim/make_up';
import { avoidsMender, finishMend, mendRefused } from '../src/sim/mending';
import { perceive } from '../src/sim/perception';
import { relOf } from '../src/sim/relations';
import { hashUnit } from '../src/sim/rng';
import { CURRENT_RULES_VERSION, SUPPORTED_RULES_VERSIONS } from '../src/sim/rulesversion';
import type { Conversation, Person, Tool, World } from '../src/sim/types';
import { hashWorld, stepWorld } from '../src/sim/world';
import { addPerson, done, stage } from './helpers/kit';

afterEach(() => setMakeUp(true));

function scene(o: { version?: number; dynamics?: 'rich' | 'authored'; tag?: string; giverAge?: number } = {}) {
  const s = stage(`make-up-${o.tag ?? 'a'}`);
  const w = s.w;
  w.settings = { ...w.settings, dynamics: o.dynamics ?? 'rich', rulesVersion: o.version ?? 313 };
  const well = { hunger: 96, thirst: 96, energy: 96 };
  const ada = addPerson(s, 'Ada', 40.5, 27.5, { age: 40, inv: { fruit: 2 }, traits: { sociability: 0.95 }, ...well });
  const bea = addPerson(s, 'Bea', 41.6, 27.5, { age: o.giverAge ?? 30, inv: { fruit: 4 }, ...well });
  done(s);
  w.tick = 10 * DAY;
  for (const p of [ada, bea]) {
    p.nextThink = 1e9;
    perceive(w, p);
    Object.assign(relOf(p, p === ada ? bea.id : ada.id), { affinity: 40, trust: 40, familiarity: 10 });
  }
  return { w, ada, bea };
}

const options = (w: World, p: Person) => { perceive(w, p); return generateOptions(w, p, true, true).options; };
const makeUpOption = (w: World, p: Person) => options(w, p).find((o) => o.key.endsWith(':offer:make-up'));
const thankYou = (w: World, p: Person) => options(w, p).find((o) => o.tag === 'kindness');
const rngOf = (w: World) => JSON.stringify(w.rng);

function oweKindness(w: World, bea: Person, ada: Person, days: number): void {
  bea.kindness = { helper: ada.id, household: bea.hhId!, at: w.tick - days * DAY, reason: 'grief visit' };
}

function failedMend(w: World, bea: Person, ada: Person): Tool {
  const job = { mat: 'wood' as const, from: 'mender' as const, at: w.tick - 10, result: 'failed' as const };
  const tool: Tool = { ent: 'tool', id: w.nextId++, kind: 'axe', tier: 0, wear: 70, ownerHh: ada.hhId!, holder: ada.id, loan: null, madeTick: 0, maker: bea.id, mending: job };
  w.tools.push(tool);
  finishMend(w, tool, job, bea, ada);
  return tool;
}

it('rules 313 is current and supported', () => {
  expect(CURRENT_RULES_VERSION).toBeGreaterThanOrEqual(313);
  expect(SUPPORTED_RULES_VERSIONS).toContain(313);
  expect(makeUpOn()).toBe(true);
});

it('a closed kindness is brought, taken, and the note closes', () => {
  const { w, ada, bea } = scene({ tag: 'chain' });
  oweKindness(w, bea, ada, 8);
  expect(dueKindness(w, bea)).toBeUndefined();
  expect(closedKindness(w, bea)?.helper).toBe(ada.id);
  expect(householdHistory(w, bea).some((l) => l.includes('I still owe Ada') && l.includes('week to thank them has passed'))).toBe(true);
  const before = bea.inv.fruit;
  const o = makeUpOption(w, bea);
  expect(o?.label).toBe('Bring fruit to make it up to Ada');
  expect(o?.goal).toBe('to make up for the week to thank them has passed');
  expect(o?.targetId).toBe(ada.id);
  expect(o?.parts).toContainEqual(['the week to thank them has passed', 42]);
  expect(bea.inv.fruit).toBe(before);
  expect(makeUpOption(w, ada)).toBeUndefined();
  for (let n = 0; n < 5000 && (hashUnit(ada.id, bea.id, w.tick >> 4) >= 0.45 || dayFraction(w.tick) < 0.36 || dayFraction(w.tick) > 0.5); n++) w.tick += 16;
  w.light = lightAt(dayFraction(w.tick));
  bea.kindness!.at = w.tick - 8 * DAY;
  ada.nextThink = bea.nextThink = 1e9;
  const again = makeUpOption(w, bea)!;
  startActivity(w, bea, again.make!()!);
  for (let i = 0; i < 200 && bea.kindness; i++) stepWorld(w);
  expect(bea.kindness).toBeUndefined();
  expect(bea.inv.fruit).toBe(3);
  expect(ada.inv.fruit).toBe(3);
  expect(w.events.some((e) => e.text.includes('Bea brought Ada 1 fruit, to make up for a kindness the week had closed on.'))).toBe(true);
  expect(conservationReport(w).ok).toBe(true);
  const raw = serializeWorld(w);
  expect(serializeWorld(deserializeWorld(raw))).toBe(raw);
});

it('a kindness still inside the week is the ordinary thank-you', () => {
  const { w, bea, ada } = scene({ tag: 'week' });
  oweKindness(w, bea, ada, 3);
  expect(dueKindness(w, bea)?.helper).toBe(ada.id);
  expect(makeUpOption(w, bea)).toBeUndefined();
  expect(thankYou(w, bea)?.targetId).toBe(ada.id);
  expect(answerMakeUp(w, bea, ada, 'kindness', bea.kindness!.at, 'fruit')).toBe('There is nothing to make up.');
  expect(bea.kindness?.helper).toBe(ada.id);
  expect(bea.inv.fruit).toBe(4);
});

it('a late tool is made up, and a tool still out is turned away', () => {
  const taken = scene({ tag: 'late' });
  relOf(taken.ada, taken.bea.id).lateTool = { at: taken.w.tick - DAY, kind: 'hoe' };
  expect(poorBorrower(taken.w, taken.ada, taken.bea)).toBe(true);
  const offer = makeUpOption(taken.w, taken.bea);
  expect(offer?.label).toBe('Bring fruit to make it up to Ada');
  expect(offer?.goal).toContain('brought their tool back late');
  const rng = rngOf(taken.w);
  expect(answerMakeUp(taken.w, taken.bea, taken.ada, 'loan', taken.w.tick - DAY, 'fruit')).toBe('I will take it.');
  expect(rngOf(taken.w)).toBe(rng);
  expect(taken.ada.relations[taken.bea.id]?.lateTool).toBeUndefined();
  expect(poorBorrower(taken.w, taken.ada, taken.bea)).toBe(false);
  expect([taken.bea.inv.fruit, taken.ada.inv.fruit]).toEqual([3, 3]);
  expect(conservationReport(taken.w).ok).toBe(true);

  const held = scene({ tag: 'out' });
  relOf(held.ada, held.bea.id).lateTool = { at: held.w.tick - DAY, kind: 'hoe' };
  const tool: Tool = { ent: 'tool', id: held.w.nextId++, kind: 'hoe', tier: 0, wear: 10, ownerHh: held.ada.hhId!, holder: held.bea.id, loan: { lender: held.ada.id, borrower: held.bea.id, due: held.w.tick - 10 }, madeTick: 0, maker: held.ada.id };
  held.w.tools.push(tool);
  const fruit = held.bea.inv.fruit;
  expect(answerMakeUp(held.w, held.bea, held.ada, 'loan', held.w.tick - DAY, 'fruit')).toBe('Not while my tool is still out.');
  expect(held.ada.relations[held.bea.id]?.lateTool?.kind).toBe('hoe');
  expect(poorBorrower(held.w, held.ada, held.bea)).toBe(true);
  expect(held.bea.inv.fruit).toBe(fruit);
  expect(makeUpOption(held.w, held.bea)).toBeUndefined();
});

it('a failed mend can be made up the next day, and a refusal or the same day cannot', () => {
  const { w, ada, bea } = scene({ tag: 'mend' });
  failedMend(w, bea, ada);
  expect(bea.relations[ada.id]?.failedMend?.at).toBe(w.tick);
  expect(avoidsMender(w, ada, bea.id)).toBe(true);
  expect(makeUpOption(w, bea)).toBeUndefined();
  expect(householdHistory(w, bea).some((l) => l.includes('My mend for Ada did not hold'))).toBe(true);
  const hashed = hashWorld(w);
  delete bea.relations[ada.id]!.failedMend;
  expect(hashWorld(w)).not.toBe(hashed);
  bea.relations[ada.id]!.failedMend = { at: w.tick };
  w.tick += DAY;
  const offer = makeUpOption(w, bea);
  expect(offer?.goal).toContain('my mend did not hold');
  const before = hashWorld(w);
  expect(answerMakeUp(w, bea, ada, 'mend', w.tick - DAY, 'fruit')).toBe('I will take it.');
  expect(hashWorld(w)).not.toBe(before);
  expect(bea.relations[ada.id]?.failedMend).toBeUndefined();
  expect(ada.relations[bea.id]?.mend).toMatchObject({ outcome: 'failed', madeUp: w.tick });
  expect(avoidsMender(w, ada, bea.id)).toBe(false);
  expect([bea.inv.fruit, ada.inv.fruit]).toEqual([3, 3]);
  expect(conservationReport(w).ok).toBe(true);

  const refused = scene({ tag: 'refused' });
  mendRefused(refused.w, refused.bea, refused.ada, { ok: false, reason: 'not_able', text: 'they do not know how' });
  expect(refused.bea.relations[refused.ada.id]?.failedMend).toBeUndefined();
  expect(refused.ada.relations[refused.bea.id]?.failedMend).toBeUndefined();
  refused.w.tick += DAY;
  expect(makeUpOption(refused.w, refused.bea)).toBeUndefined();
});

it('a grievance turns the portion away and nothing moves', () => {
  const { w, ada, bea } = scene({ tag: 'sore' });
  oweKindness(w, bea, ada, 8);
  relOf(ada, bea.id).grievance = { cause: 'harm', detail: 'still sore', since: w.tick - 10, weight: 40, apologies: 0, lastAmends: 0 };
  expect(answerMakeUp(w, bea, ada, 'kindness', bea.kindness!.at, 'fruit')).toBe('Not this. That still stands.');
  expect(bea.kindness?.helper).toBe(ada.id);
  expect(bea.inv.fruit).toBe(4);
  expect(ada.inv.fruit).toBe(2);
  expect(makeUpOption(w, bea)).toBeUndefined();
  expect(w.events.some((e) => e.text.includes('turned away the portion'))).toBe(true);
});

it('no room, no spare portion, a child, and being out of contact settle nothing', () => {
  const full = scene({ tag: 'full' });
  oweKindness(full.w, full.bea, full.ada, 8);
  full.ada.inv = { stone: 20 };
  expect(invRoom(full.w, full.ada, 'fruit')).toBe(0);
  expect(answerMakeUp(full.w, full.bea, full.ada, 'kindness', full.bea.kindness!.at, 'fruit')).toBe('I cannot carry it.');
  expect(full.bea.kindness).toBeDefined();
  expect(full.bea.inv.fruit).toBe(4);

  const empty = scene({ tag: 'empty' });
  oweKindness(empty.w, empty.bea, empty.ada, 8);
  empty.bea.inv = {};
  expect(makeUpOption(empty.w, empty.bea)).toBeUndefined();

  const child = scene({ tag: 'child', giverAge: 8 });
  oweKindness(child.w, child.bea, child.ada, 8);
  expect(makeUpOption(child.w, child.bea)).toBeUndefined();

  const far = scene({ tag: 'far' });
  oweKindness(far.w, far.bea, far.ada, 8);
  far.ada.x = 80;
  const rng = rngOf(far.w);
  expect(answerMakeUp(far.w, far.bea, far.ada, 'kindness', far.bea.kindness!.at, 'fruit')).toBeNull();
  expect(rngOf(far.w)).toBe(rng);
  expect(far.bea.inv.fruit).toBe(4);
  expect(far.bea.kindness).toBeDefined();
});

it('rules 312, an authored world and the removal arm offer nothing and record no failed mend', () => {
  const old = scene({ version: 312, tag: 'old' });
  oweKindness(old.w, old.bea, old.ada, 8);
  expect(makeUpOption(old.w, old.bea)).toBeUndefined();
  expect(answerMakeUp(old.w, old.bea, old.ada, 'kindness', old.bea.kindness!.at, 'fruit')).toBeNull();
  failedMend(old.w, old.bea, old.ada);
  expect(old.bea.relations[old.ada.id]?.failedMend).toBeUndefined();
  old.w.conversations.push({ id: 5, a: old.bea.id, b: old.ada.id, purpose: 'offer', start: old.w.tick, phase: 1, nextAt: old.w.tick, end: 0, requestId: 0, data: { makeUp: 'kindness', makeUpAt: 1 } } as Conversation);
  expect(() => deserializeWorld(serializeWorld(old.w))).toThrow('Unsupported make up');

  const authored = scene({ dynamics: 'authored', tag: 'authored' });
  oweKindness(authored.w, authored.bea, authored.ada, 8);
  expect(makeUpOption(authored.w, authored.bea)).toBeUndefined();

  setMakeUp(false);
  const off = scene({ tag: 'off' });
  failedMend(off.w, off.bea, off.ada);
  expect(off.bea.relations[off.ada.id]?.failedMend).toBeUndefined();
  oweKindness(off.w, off.bea, off.ada, 8);
  expect(makeUpOption(off.w, off.bea)).toBeUndefined();
  const iv = parseIntervention('rich-no-make-up');
  expect(iv.spec).toBe('rich-no-make-up');
  iv.install?.();
  expect(makeUpOn()).toBe(false);
});
