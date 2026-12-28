// Rules 295 (docs/MENDING.md, "Rules 295"): a person remembers who they saw at craft work and takes a worn tool to them later.
// Every scene here is STAGED: three people set down near each other, tools worn by hand, people moved by hand between the sight
// and the errand, and the fixture choosing which offered option is taken. The perception, the options, the walk, the talk, the
// hand-over and the save are the real code.
import { deepHash } from './helpers/golden';
import { expect, it } from 'vitest';
import { parseIntervention } from '../scripts/lab/lab';
import { deserializeWorld, serializeWorld } from '../src/app/save';
import { startActivity } from '../src/sim/activities';
import { DAY } from '../src/sim/constants';
import { generateOptions } from '../src/sim/decision';
import { conservationReport } from '../src/sim/economy';
import { dayFraction, lightAt } from '../src/sim/environment';
import { CRAFT_MEMORY, hasRememberedMenders, rememberedMendersOn } from '../src/sim/mending';
import { killPerson } from '../src/sim/lifecycle';
import { perceive } from '../src/sim/perception';
import { relOf } from '../src/sim/relations';
import { toolReport } from '../src/sim/toolreg';
import type { Person, Tool, ToolKind, World } from '../src/sim/types';
import { hashWorld, stepWorld } from '../src/sim/world';
import { addPerson, done, give, stage } from './helpers/kit';

interface SceneOpts { version?: number; dynamics?: 'rich' | 'authored'; kind?: ToolKind; tier?: 0 | 1; strangers?: boolean }

/** Bo's axe has no recorded maker and Bo carries no wood. Mira and Lena, each of another household, each have a worn hammer and wood: mending it is craft work anyone near can see. */
function scene(o: SceneOpts = {}) {
  const s = stage('remembered-menders'), w = s.w;
  w.settings.dynamics = o.dynamics ?? 'rich';
  w.settings.rulesVersion = o.version ?? 295;
  const well = { hunger: 95, thirst: 95, energy: 95 };
  const bo = addPerson(s, 'Bo', 42, 26, { inv: { fruit: 3 }, ...well });
  const mira = addPerson(s, 'Mira', 46, 26, { inv: { fruit: 3, wood: 2 }, ...well });
  const lena = addPerson(s, 'Lena', 44, 29, { inv: { fruit: 3, wood: 2 }, ...well });
  const tool = give(w, bo, o.kind ?? 'axe', o.tier ?? 0);
  tool.wear = 30; // not yet worn enough to think of a mender
  const hammers = new Map<Person, Tool>();
  for (const q of [mira, lena]) { const h = give(w, q, 'hammer'); h.wear = 60; hammers.set(q, h); }
  done(s);
  mira.skills.craft = lena.skills.craft = 1.5;
  while (dayFraction(w.tick) < 0.36 || dayFraction(w.tick) > 0.42) w.tick += 20; // mid-morning
  w.light = lightAt(dayFraction(w.tick));
  for (const p of [bo, mira, lena]) {
    p.nextThink = 1e9;
    if (!o.strangers) for (const q of [bo, mira, lena]) if (q !== p) Object.assign(relOf(p, q.id), { affinity: 30, trust: 40, familiarity: 10 });
  }
  for (const p of [bo, mira, lena]) perceive(w, p);
  return { w, bo, mira, lena, tool, hammers };
}
type Scene = ReturnType<typeof scene>;

const options = (w: World, p: Person) => { perceive(w, p); return generateOptions(w, p, true, true).options; };
const askOption = (w: World, p: Person) => options(w, p).find((o) => o.key.endsWith(':mend'));
const seekOption = (w: World, p: Person) => options(w, p).find((o) => o.key.startsWith('mendseek:'));
function run(w: World, until: () => boolean, max: number): void { for (let i = 0; i < max && !until(); i++) stepWorld(w); }
const sound = (w: World) => { expect(conservationReport(w).ok).toBe(true); expect(toolReport(w)).toEqual({ ok: true, problems: [] }); };
const said = (w: World, text: string) => w.events.some((e) => e.text.includes(text));

/** `who` mends their own hammer (the rule that stood before 294) until it is done; Bo, standing by, sees what he sees. */
function worksInSight({ w, bo, hammers }: Scene, who: Person): void {
  const own = options(w, who).find((x) => x.key === 'mend:' + hammers.get(who)!.id);
  expect(own).toBeDefined();
  startActivity(w, who, own!.make!()!);
  run(w, () => who.activity?.phase === 'work', 60);
  expect(who.activity?.kind).toBe('tool_work');
  const rng = JSON.stringify(w.rng);
  perceive(w, bo); // the ordinary perception: what Bo sees of the people around him
  expect(JSON.stringify(w.rng)).toBe(rng); // the sight and its note draw nothing from the shared stream
  run(w, () => !who.activity, 400);
  expect(who.activity).toBeNull();
  who.nextThink = 1e9; // STAGED: the work done, they stay where they are and take up nothing else
}
/** STAGED: Bo has wandered off (the others stay where he last saw them), and his axe has worn through with no wood in his pack. */
function later({ w, bo, tool }: Scene, x = 12): void {
  bo.x = x;
  bo.y = 26;
  tool.wear = 78;
  perceive(w, bo);
  expect(bo.seen.some((s) => s.ent === 'person')).toBe(false);
}

it('a neighbour seen at craft work is remembered, walked to later with the worn axe, and asked', () => {
  const x = scene(), { w, bo, mira, lena, tool } = x;
  expect(hasRememberedMenders(w)).toBe(true);
  expect(relOf(bo, mira.id).craftSeen).toBeUndefined(); // seen, but not at work
  const at = w.tick;
  worksInSight(x, mira);
  const note = relOf(bo, mira.id).craftSeen!;
  expect(note.work).toBe('craft');
  expect(note.at).toBeGreaterThanOrEqual(at);
  expect(relOf(bo, lena.id).craftSeen).toBeUndefined(); // Lena was in sight and not at craft work
  // later Mira is out of sight and not working; the axe is worn past 60 and Bo has nothing to mend it with
  later(x);
  expect(mira.activity).toBeNull();
  expect(askOption(w, bo)).toBeUndefined(); // nobody in sight to walk up to
  const rng = JSON.stringify(w.rng);
  const walk = seekOption(w, bo)!;
  expect(JSON.stringify(w.rng)).toBe(rng); // choosing whom to go to draws nothing
  expect(walk).toBeDefined();
  expect(walk.key).toBe(`mendseek:${mira.id}:${tool.id}`);
  expect(walk.label).toBe('Carry my axe to Mira to mend');
  expect(walk.goal).toContain('I have seen them at that kind of work');
  const from = bo.x, set = w.tick;
  startActivity(w, bo, walk.make!()!);
  run(w, () => !bo.activity, 900);
  expect(bo.x - from).toBeGreaterThan(25);
  expect(w.tick - set).toBeGreaterThan(100); // a real walk, in real time
  expect(tool.holder).toBe(bo.id);
  expect(bo.log.some((l) => l.text === 'Found Mira.')).toBe(true);
  // on arrival she is in sight, not at work, and still remembered: the ordinary ask
  const ask = askOption(w, bo)!;
  expect(ask).toBeDefined();
  expect(ask.targetId).toBe(mira.id);
  expect(ask.goal).toContain('I have seen them at that kind of work');
  startActivity(w, bo, ask.make!()!);
  run(w, () => w.requests.some((r) => r.kind === 'mend' && r.status !== 'pending'), 500);
  run(w, () => !bo.convId && !bo.activity, 300);
  expect(said(w, 'Bo took a worn axe to Mira to mend.')).toBe(true);
  expect(said(w, "Mira took in Bo's axe to mend, and will use wood of their own.")).toBe(true);
  expect(tool).toMatchObject({ holder: mira.id, ownerHh: bo.hhId, loan: { lender: bo.id, borrower: mira.id }, mending: { mat: 'wood', from: 'mender' } });
  sound(w);
});

it('without the sighting nobody is walked to', () => {
  const x = scene(), { w, bo, mira } = x;
  later(x);
  expect(relOf(bo, mira.id).craftSeen).toBeUndefined();
  expect(seekOption(w, bo)).toBeUndefined();
  expect(askOption(w, bo)).toBeUndefined();
});

it('a stranger at craft work is not remembered, and no relation is made by the sight', () => {
  const x = scene({ strangers: true }), { w, bo, mira } = x;
  expect(bo.relations[mira.id]).toBeUndefined();
  worksInSight(x, mira);
  expect(bo.relations[mira.id]).toBeUndefined();
  later(x);
  expect(seekOption(w, bo)).toBeUndefined();
});

it('the memory is acted on for 20 days and no longer, and is dropped at the next sight after that', () => {
  const x = scene(), { w, bo, mira } = x;
  worksInSight(x, mira);
  const note = { ...relOf(bo, mira.id).craftSeen! };
  later(x);
  expect(CRAFT_MEMORY).toBe(20 * DAY);
  w.tick = note.at + CRAFT_MEMORY - DAY; // STAGED: nineteen days go by (the same hour of the day)
  expect(seekOption(w, bo)?.key.startsWith(`mendseek:${mira.id}:`)).toBe(true);
  w.tick = note.at + CRAFT_MEMORY + DAY; // STAGED: and two more
  expect(seekOption(w, bo)).toBeUndefined();
  expect(relOf(bo, mira.id).craftSeen).toEqual(note); // out of sight: still there, no longer acted on
  bo.x = 42; // STAGED: Bo is back beside her, and she is not at work
  perceive(w, bo);
  expect(bo.seen.some((s) => s.id === mira.id)).toBe(true);
  expect(relOf(bo, mira.id).craftSeen).toBeUndefined();
  expect(askOption(w, bo)).toBeUndefined();
});

it('a later sight replaces the note, and one note is kept per person', () => {
  const x = scene(), { w, bo, mira, hammers } = x;
  worksInSight(x, mira);
  const first = relOf(bo, mira.id).craftSeen!.at;
  hammers.get(mira)!.wear = 60; // STAGED: worn again, and she mends it again where Bo can see
  for (let i = 0; i < 30; i++) stepWorld(w);
  worksInSight(x, mira);
  const note = relOf(bo, mira.id).craftSeen!;
  expect(note.at).toBeGreaterThan(first);
  expect(Object.keys(note).sort()).toEqual(['at', 'work']);
});

it('of two remembered menders the one believed nearer is chosen, and one who refused or failed is passed over', () => {
  const x = scene(), { w, bo, mira, lena, tool } = x;
  worksInSight(x, mira);
  worksInSight(x, lena);
  expect(relOf(bo, lena.id).craftSeen?.work).toBe('craft');
  later(x); // Bo is to the west: Lena (x 44) is believed nearer than Mira (x 46)
  expect(seekOption(w, bo)!.key).toBe(`mendseek:${lena.id}:${tool.id}`);
  // the rules 294 memory of a mend that did not hold keeps Bo from Lena: he goes to Mira
  relOf(bo, lena.id).mend = { at: w.tick, outcome: 'failed' };
  expect(seekOption(w, bo)!.key).toBe(`mendseek:${mira.id}:${tool.id}`);
  // and a refusal for want of skill keeps him from Mira too: nobody is left
  relOf(bo, mira.id).mend = { at: w.tick, outcome: 'refused', why: 'not_able' };
  expect(seekOption(w, bo)).toBeUndefined();
  // a mender walked to and not found (the seek cooldown) is passed over for the next
  delete relOf(bo, lena.id).mend;
  delete relOf(bo, mira.id).mend;
  bo.cooldowns['seek' + lena.id] = w.tick + 300;
  expect(seekOption(w, bo)!.key).toBe(`mendseek:${mira.id}:${tool.id}`);
});

it('a remembered mender who refuses through the real talk is not gone back to', () => {
  const x = scene({ tier: 1 }), { w, bo, mira, lena, tool } = x; // an iron axe: neither of them has learned to work iron
  worksInSight(x, mira);
  tool.wear = 78; // Bo is still beside her
  const ask = askOption(w, bo)!;
  expect(ask.targetId).toBe(mira.id);
  expect(ask.goal).toContain('I have seen them at that kind of work');
  startActivity(w, bo, ask.make!()!);
  run(w, () => w.requests.some((r) => r.kind === 'mend' && r.status !== 'pending'), 500);
  run(w, () => !bo.convId && !bo.activity, 300);
  expect(said(w, "Mira would not mend Bo's iron axe: they have not learned to work iron.")).toBe(true);
  expect(relOf(bo, mira.id).mend).toMatchObject({ outcome: 'refused', why: 'not_able' });
  expect(relOf(bo, mira.id).craftSeen).toBeDefined(); // he still remembers seeing her at it; the refusal is what keeps him away
  run(w, () => w.tick >= (bo.cooldowns.askMend ?? 0), 400);
  expect(lena.activity).toBeNull();
  expect(askOption(w, bo)).toBeUndefined();
  expect(seekOption(w, bo)).toBeUndefined();
  sound(w);
});

it('craft work seen does not make somebody a mender of jars; kiln work does', () => {
  const x = scene({ kind: 'jar' }), { w, bo, mira, tool } = x;
  worksInSight(x, mira);
  later(x);
  expect(seekOption(w, bo)).toBeUndefined();
  relOf(bo, mira.id).craftSeen = { at: w.tick - 50, work: 'kiln' }; // STAGED: the note a sight of her at the kiln would leave
  expect(seekOption(w, bo)!.key).toBe(`mendseek:${mira.id}:${tool.id}`);
  tool.kind = 'axe'; // read only by the next option pass: the same note does not serve an axe
  expect(seekOption(w, bo)).toBeUndefined();
});

it('rules 294, an authored world and the lab arm keep no craft memory and walk to nobody', () => {
  for (const o of [{ version: 294 }, { dynamics: 'authored' as const }]) {
    const x = scene(o), { w, bo, mira } = x;
    expect(hasRememberedMenders(w)).toBe(false);
    if (o.version) worksInSight(x, mira);
    expect(relOf(bo, mira.id).craftSeen).toBeUndefined();
    later(x);
    expect(seekOption(w, bo)).toBeUndefined();
    relOf(bo, mira.id).craftSeen = { at: w.tick - 10, work: 'craft' }; // a note such a world cannot have made
    expect(seekOption(w, bo)).toBeUndefined();
    expect(() => deserializeWorld(serializeWorld(w))).toThrow('Invalid craft memory');
  }
  // rules 294 still takes a tool to somebody in sight at craft work, exactly as it did
  const old = scene({ version: 294 });
  old.tool.wear = 78;
  const own = options(old.w, old.mira).find((q) => q.key === 'mend:' + old.hammers.get(old.mira)!.id)!;
  startActivity(old.w, old.mira, own.make!()!);
  run(old.w, () => old.mira.activity?.phase === 'work', 60);
  const seen = askOption(old.w, old.bo)!;
  expect(seen.targetId).toBe(old.mira.id);
  expect(seen.goal).toContain('I can see them at that kind of work');
  // the lab arm: the same scene, the switch thrown before the sight
  const iv = parseIntervention('rich-no-remembered-menders');
  expect(iv.spec).toBe('rich-no-remembered-menders');
  const undo = iv.install!();
  try {
    expect(rememberedMendersOn()).toBe(false);
    const x = scene(), { w, bo, mira } = x;
    expect(hasRememberedMenders(w)).toBe(false);
    worksInSight(x, mira);
    expect(relOf(bo, mira.id).craftSeen).toBeUndefined();
    later(x);
    expect(seekOption(w, bo)).toBeUndefined();
    // in sight at craft work is still a way of knowing a mender (rules 294) with the arm on
    const z = scene();
    z.tool.wear = 78;
    const mend = options(z.w, z.mira).find((q) => q.key === 'mend:' + z.hammers.get(z.mira)!.id)!;
    startActivity(z.w, z.mira, mend.make!()!);
    run(z.w, () => z.mira.activity?.phase === 'work', 60);
    expect(askOption(z.w, z.bo)?.goal).toContain('I can see them at that kind of work');
  } finally { if (typeof undo === 'function') undo(); }
  expect(rememberedMendersOn()).toBe(true);
});

it('the memory is saved, loaded and hashed, and a bad one is refused', () => {
  const x = scene(), { w, bo, mira } = x;
  const bare = hashWorld(w);
  worksInSight(x, mira);
  const note = relOf(bo, mira.id).craftSeen!;
  const raw = serializeWorld(w), copy = deserializeWorld(raw);
  expect(serializeWorld(copy)).toBe(raw);
  expect(copy.persons.find((p) => p.id === bo.id)!.relations[mira.id].craftSeen).toEqual(note);
  expect(deepHash(copy)).toBe(deepHash(w));
  const withNote = hashWorld(w);
  delete relOf(bo, mira.id).craftSeen;
  expect(hashWorld(w)).not.toBe(withNote); // the note is part of what the world is
  expect(bare).not.toBe(withNote);
  relOf(bo, mira.id).craftSeen = note;
  for (let i = 0; i < 60; i++) { stepWorld(w); stepWorld(copy); }
  expect(serializeWorld(copy)).toBe(serializeWorld(w));
  const bad = (change: (v: World) => void): void => {
    const v = deserializeWorld(serializeWorld(w));
    change(v);
    expect(() => deserializeWorld(serializeWorld(v))).toThrow('Invalid craft memory');
  };
  const me = (v: World) => v.persons.find((p) => p.id === bo.id)!;
  bad((v) => { me(v).relations[mira.id].craftSeen = { at: v.tick + 1, work: 'craft' }; });
  bad((v) => { me(v).relations[mira.id].craftSeen = { at: -1, work: 'craft' }; });
  bad((v) => { me(v).relations[mira.id].craftSeen = { at: 1.5, work: 'craft' }; });
  bad((v) => { me(v).relations[mira.id].craftSeen = { at: 1, work: 'wood' as 'craft' }; });
  bad((v) => { me(v).relations[mira.id].craftSeen = { at: 1, work: 'craft', by: 3 } as never; });
  bad((v) => { relOf(me(v), 987654).craftSeen = { at: 1, work: 'craft' }; }); // nobody of that id
  bad((v) => { relOf(me(v), v.buildings[0]?.id ?? 987655).craftSeen = { at: 1, work: 'craft' }; }); // not a person
  bad((v) => { v.settings.rulesVersion = 294; }); // a save from before 295 may not carry one
});

// Found 29 November 2026: every meadow save from day 30 was refused on load, because a carpenter remembered at work had died.
it('a save loads after somebody remembered at craft work has died', () => {
  const x = scene(), { w, bo, mira } = x;
  worksInSight(x, mira);
  expect(relOf(bo, mira.id).craftSeen).toBeDefined();
  killPerson(w, mira, 'a fall');
  expect(w.persons.includes(mira)).toBe(false);
  expect(relOf(bo, mira.id).craftSeen).toBeDefined();
  const raw = serializeWorld(w), copy = deserializeWorld(raw);
  expect(serializeWorld(copy)).toBe(raw);
  for (let i = 0; i < 60; i++) { stepWorld(w); stepWorld(copy); }
  expect(serializeWorld(copy)).toBe(serializeWorld(w));
});
