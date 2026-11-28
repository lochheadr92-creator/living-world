// Rules 294 (docs/MENDING.md): a worn tool or jar carried to a mender. Every scene here is STAGED: two or three people set down
// near each other, the owner's tool worn by hand, and the fixture choosing which offered option is taken and, for the draw,
// which seed the world carries. The options, the talk, the work, the hand-overs and the save are the real code.
import { expect, it } from 'vitest';
import { parseIntervention } from '../scripts/lab/lab';
import { deserializeWorld, serializeWorld } from '../src/app/save';
import { startActivity } from '../src/sim/activities';
import { DAY, TOOL_REPAIR } from '../src/sim/constants';
import { generateOptions } from '../src/sim/decision';
import { conservationReport } from '../src/sim/economy';
import { dayFraction, lightAt } from '../src/sim/environment';
import { toolViews } from '../src/sim/inspect_work';
import { dueKindness } from '../src/sim/kindness';
import { killPerson } from '../src/sim/lifecycle';
import { JAR_MEND, MEND_FAILED_RESTORE, hasMending, mendAnswer, mendDraw, mendFailChance, mendingOn } from '../src/sim/mending';
import { perceive } from '../src/sim/perception';
import { relOf } from '../src/sim/relations';
import { bestOf, toolReport } from '../src/sim/toolreg';
import type { Items, Person, Tool, ToolKind, World } from '../src/sim/types';
import { stepWorld } from '../src/sim/world';
import { addPerson, done, give, stage } from './helpers/kit';

interface SceneOpts { version?: number; dynamics?: 'rich' | 'authored'; kind?: ToolKind; tier?: 0 | 1; ownerInv?: Items; menderInv?: Items; skill?: number; far?: boolean; name?: string }

function scene(o: SceneOpts = {}) {
  const s = stage(o.name ?? 'mend-a-worn-tool'), w = s.w;
  w.settings.dynamics = o.dynamics ?? 'rich';
  w.settings.rulesVersion = o.version ?? 294;
  const well = { hunger: 95, thirst: 95, energy: 95 };
  const bo = addPerson(s, 'Bo', o.far ? 24 : 42, 26, { inv: { fruit: 3, ...o.ownerInv }, ...well });
  const lena = addPerson(s, 'Lena', o.far ? 60 : 46, 26, { inv: { fruit: 3, ...(o.menderInv ?? { wood: 1 }) }, ...well });
  const mira = addPerson(s, 'Mira', o.far ? 24 : 48, 27, { inv: { fruit: 3, wood: 2 }, ...well });
  const tool = give(w, bo, o.kind ?? 'axe', o.tier ?? 0);
  tool.wear = 78;
  tool.maker = lena.id; // Lena made it, and Bo has met her: "take it back to who made it"
  const hammer = give(w, mira, 'hammer');
  hammer.wear = 60; // Mira's own worn hammer, which she can mend herself: the sight of her at craft work
  done(s);
  lena.skills.craft = lena.skills.kiln = o.skill ?? 1.5;
  while (dayFraction(w.tick) < 0.36 || dayFraction(w.tick) > 0.42) w.tick += 20; // mid-morning
  w.light = lightAt(dayFraction(w.tick));
  for (const p of [bo, lena, mira]) {
    p.nextThink = 1e9;
    for (const q of [bo, lena, mira]) if (q !== p) Object.assign(relOf(p, q.id), { affinity: 30, trust: 40, familiarity: 10 });
  }
  for (const p of [bo, lena, mira]) perceive(w, p);
  return { w, bo, lena, mira, tool, hammer };
}

const options = (w: World, p: Person) => { perceive(w, p); return generateOptions(w, p, true, true).options; };
const askOption = (w: World, p: Person) => options(w, p).find((o) => o.key.endsWith(':mend'));
function run(w: World, until: () => boolean, max: number): void { for (let i = 0; i < max && !until(); i++) stepWorld(w); }
function take(w: World, p: Person, key: string, max = 700): void {
  const o = options(w, p).find((x) => x.key === key);
  expect(o, key).toBeDefined();
  startActivity(w, p, o!.make!()!);
  run(w, () => !p.activity && !p.convId, max);
}
/** Bo takes the offered ask to its answer. */
function bring(w: World, bo: Person): void {
  const o = askOption(w, bo);
  expect(o).toBeDefined();
  startActivity(w, bo, o!.make!()!);
  run(w, () => w.requests.some((r) => r.kind === 'mend' && r.status !== 'pending'), 500);
  run(w, () => !bo.convId && !bo.activity, 300);
}
/** STAGED: the fixture picks a seed under which this mend holds, or does not. The draw itself is the real one. */
function fate(w: World, tool: Tool, mender: Person, held: boolean): void {
  const chance = mendFailChance(mender.skills[tool.kind === 'jar' ? 'kiln' : 'craft']);
  for (let i = 0; i < 400; i++) {
    w.settings.seed = 'mend-fate-' + i;
    if ((mendDraw(w, tool.id, mender.id, tool.mending!.at) >= chance) === held) return;
  }
  throw Error('no seed found');
}
const said = (w: World, text: string) => w.events.some((e) => e.text.includes(text));
const sound = (w: World) => { expect(conservationReport(w).ok).toBe(true); expect(toolReport(w)).toEqual({ ok: true, problems: [] }); };

it('a worn axe is carried to its maker, mended with her wood, marked, and the same axe comes back', () => {
  const { w, bo, lena, tool } = scene();
  const ask = askOption(w, bo)!;
  expect(ask.targetId).toBe(lena.id);
  expect(ask.goal).toContain('they made it');
  bring(w, bo);
  expect(said(w, 'Bo took a worn axe to Lena to mend.')).toBe(true);
  expect(said(w, "Lena took in Bo's axe to mend, and will use wood of their own.")).toBe(true);
  expect(tool).toMatchObject({ holder: lena.id, ownerHh: bo.hhId, loan: { lender: bo.id, borrower: lena.id }, mending: { mat: 'wood', from: 'mender' } });
  expect(bo.inv.axe ?? 0).toBe(0);
  // in the mender's hands: not hers to chop with, not carried back before the work, and it survives a save
  expect(bestOf(w, lena.id, 'axe', lena.id)).toBeNull();
  expect(options(w, lena).some((x) => x.key === `give:${bo.id}:return:${tool.id}`)).toBe(false);
  expect(toolViews(w, lena).find((v) => v.id === tool.id)!.loan).toContain('taken in to mend for Bo, with my own wood');
  expect(deserializeWorld(serializeWorld(w)).tools.find((t) => t.id === tool.id)).toEqual(tool);
  fate(w, tool, lena, true);
  const rng = JSON.stringify(w.rng);
  take(w, lena, 'mendfor:' + tool.id, 400);
  expect(JSON.stringify(w.rng)).toBe(rng); // the mend drew from its key, not from the shared stream
  expect(tool.wear).toBe(78 - TOOL_REPAIR.wood.restore);
  expect(lena.inv.wood ?? 0).toBe(0);
  expect(tool.mended).toMatchObject({ by: lena.id, times: 1 });
  expect(tool.mending?.result).toBe('held');
  expect(lena.occupation?.practice.Repairer?.jobs).toBe(1); // the mend counts as repair work in her occupation record
  take(w, lena, `give:${bo.id}:return:${tool.id}`);
  expect(w.tools.filter((t) => t.kind === 'axe')).toEqual([tool]); // the same record, not another axe
  expect(tool).toMatchObject({ holder: bo.id, ownerHh: bo.hhId, loan: null, mended: { by: lena.id, times: 1 } });
  expect(tool.mending).toBeUndefined();
  expect(bo.inv.axe).toBe(1);
  expect(said(w, "Lena mended Bo's axe and brought it back (46% worn).")).toBe(true);
  expect(lena.commitments.find((c) => c.toolId === tool.id)?.status).toBe('done');
  expect(relOf(bo, lena.id).mend).toMatchObject({ outcome: 'held' });
  expect(bo.kindness).toMatchObject({ helper: lena.id, reason: 'mend' }); // her wood was spent: thanks are owed
  expect(toolViews(w, bo).find((v) => v.id === tool.id)!.label).toBe('axe, mended by Lena');
  sound(w);
  const raw = serializeWorld(w), copy = deserializeWorld(raw);
  expect(serializeWorld(copy)).toBe(raw);
  expect(copy.tools.find((t) => t.id === tool.id)).toEqual(tool);
  for (let i = 0; i < 60; i++) { stepWorld(w); stepWorld(copy); }
  expect(serializeWorld(copy)).toBe(serializeWorld(w));
});

it('a jar is mended with the clay its owner brought, and no thanks are owed', () => {
  const { w, bo, lena, tool } = scene({ kind: 'jar', ownerInv: { clay: 1 }, menderInv: {} });
  bring(w, bo);
  expect(tool.mending).toMatchObject({ mat: 'clay', from: 'owner' });
  expect([bo.inv.clay ?? 0, lena.inv.clay ?? 0]).toEqual([0, 1]);
  expect(said(w, "Lena took in Bo's water jar to mend, with the clay Bo brought.")).toBe(true);
  fate(w, tool, lena, true);
  take(w, lena, 'mendfor:' + tool.id, 400);
  expect(lena.inv.clay ?? 0).toBe(0);
  expect(tool.wear).toBe(78 - JAR_MEND.restore);
  take(w, lena, `give:${bo.id}:return:${tool.id}`);
  expect(tool).toMatchObject({ holder: bo.id, loan: null, mended: { by: lena.id, times: 1 } });
  expect(bo.kindness).toBeUndefined();
  sound(w);
});

it('a mender who does not get to it by the end of the day carries the jar back untouched, with the owner\'s clay', () => {
  const { w, bo, lena, tool } = scene({ kind: 'jar', ownerInv: { clay: 1 }, menderInv: {} });
  bring(w, bo);
  w.tick = tool.loan!.due - 60; // STAGED: the day goes by with the work not done
  take(w, lena, `give:${bo.id}:return:${tool.id}`);
  expect(tool).toMatchObject({ holder: bo.id, loan: null, wear: 78 });
  expect(tool.mending).toBeUndefined();
  expect(tool.mended).toBeUndefined();
  expect([bo.inv.clay ?? 0, lena.inv.clay ?? 0]).toEqual([1, 0]);
  expect(said(w, "Lena brought back Bo's water jar unmended, with the clay: the work was not done in time.")).toBe(true);
  expect(relOf(bo, lena.id).mend).toMatchObject({ outcome: 'undone' });
  sound(w);
});

it('a mend that does not hold spends the wood, leaves no mark, and sends the owner to another mender next time', () => {
  const { w, bo, lena, mira, tool, hammer } = scene();
  bring(w, bo);
  fate(w, tool, lena, false);
  take(w, lena, 'mendfor:' + tool.id, 400);
  expect(tool.wear).toBe(78 - MEND_FAILED_RESTORE);
  expect(lena.inv.wood ?? 0).toBe(0);
  expect(tool.mended).toBeUndefined();
  take(w, lena, `give:${bo.id}:return:${tool.id}`);
  expect(tool).toMatchObject({ holder: bo.id, loan: null });
  expect(said(w, "Lena brought back Bo's axe: the mend did not hold, and the wood was spent.")).toBe(true);
  expect(relOf(bo, lena.id).mend).toMatchObject({ outcome: 'failed' });
  expect(bo.kindness).toBeUndefined();
  sound(w);
  // later: the axe is still worn and Bo still has no wood. He does not go back to Lena.
  run(w, () => w.tick >= (bo.cooldowns.askMend ?? 0), 400);
  expect(askOption(w, bo)).toBeUndefined();
  // STAGED: Mira is set down beside Bo (he has wandered since) and mends her own hammer where he can see her: somebody at that kind of work
  mira.x = bo.x + 2;
  mira.y = bo.y;
  const own = options(w, mira).find((x) => x.key === 'mend:' + hammer.id);
  expect(own).toBeDefined();
  startActivity(w, mira, own!.make!()!);
  for (let i = 0; i < 3; i++) stepWorld(w);
  expect(mira.activity?.kind).toBe('tool_work');
  const next = askOption(w, bo)!;
  expect(next).toBeDefined();
  expect(next.targetId).toBe(mira.id);
  expect(next.goal).toContain('I can see them at that kind of work');
});

it('before any failure the maker is preferred over somebody merely seen at craft work', () => {
  const { w, bo, lena, mira, hammer } = scene();
  startActivity(w, mira, options(w, mira).find((x) => x.key === 'mend:' + hammer.id)!.make!()!);
  run(w, () => mira.activity?.phase === 'work', 60);
  expect(askOption(w, bo)!.targetId).toBe(lena.id);
});

const REFUSALS: [string, SceneOpts, (x: ReturnType<typeof scene>) => void, string][] = [
  ['no_material', { menderInv: {} }, () => {}, 'neither of them has a handle or wood to mend it with'],
  ['unpaid_debt', {}, ({ w, bo, lena }) => { relOf(lena, bo.id).lateTool = { at: w.tick, kind: 'hammer' }; }, "they kept a borrowed tool of Lena's past its day"],
  ['own_need', {}, ({ lena }) => { lena.needs.hunger = 5; }, 'they are too hungry to take on work'],
  ['not_able', { tier: 1 }, () => {}, 'they have not learned to work iron'],
];
it.each(REFUSALS)('the mender refuses: %s', (why, opts, arrange, text) => {
  const x = scene(opts), { w, bo, lena, tool } = x;
  arrange(x);
  bring(w, bo);
  expect(tool).toMatchObject({ holder: bo.id, loan: null });
  expect(tool.mending).toBeUndefined();
  expect(said(w, `Lena would not mend Bo's ${opts.tier ? 'iron ' : ''}axe: ${text}.`)).toBe(true);
  expect(w.requests.find((r) => r.kind === 'mend')?.status).toBe('declined');
  expect(relOf(bo, lena.id).mend).toMatchObject({ outcome: 'refused', why });
  expect(bo.log.some((l) => l.text.includes('would not mend'))).toBe(true);
  sound(w);
  // the refusal is remembered: with nobody else known, Bo does not ask again straight away
  run(w, () => w.tick >= (bo.cooldowns.askMend ?? 0), 400);
  expect(askOption(w, bo)).toBeUndefined();
  expect(deserializeWorld(serializeWorld(w)).persons.find((p) => p.id === bo.id)!.relations[lena.id].mend).toEqual(relOf(bo, lena.id).mend);
});

it('the mender refuses after dark, and the owner may ask again the next morning', () => {
  const { w, bo, lena, tool } = scene();
  const o = askOption(w, bo)!;
  while (lightAt(dayFraction(w.tick)) > 0.2) w.tick += 20; // night falls while Bo is on his way
  startActivity(w, bo, o.make!()!);
  run(w, () => w.requests.some((r) => r.kind === 'mend' && r.status !== 'pending'), 500);
  expect(said(w, "Lena would not mend Bo's axe: it is too dark to work now; come back in the morning.")).toBe(true);
  expect(relOf(bo, lena.id).mend).toMatchObject({ outcome: 'refused', why: 'too_late' });
  expect(tool.holder).toBe(bo.id);
  run(w, () => !bo.convId && !bo.activity, 300);
  expect(askOption(w, bo)).toBeUndefined(); // dark: Bo does not set out
  while (dayFraction(w.tick) < 0.36 || dayFraction(w.tick) > 0.42) w.tick += 20;
  w.light = lightAt(dayFraction(w.tick));
  expect(askOption(w, bo)?.targetId).toBe(lena.id);
});

it('thanks not brought for a mend with the mender\'s own wood become a debt she refuses over', () => {
  const { w, bo, lena, tool } = scene();
  bring(w, bo);
  fate(w, tool, lena, true);
  take(w, lena, 'mendfor:' + tool.id, 400);
  take(w, lena, `give:${bo.id}:return:${tool.id}`);
  tool.wear = 80; // worn again
  expect(mendAnswer(w, lena, bo, tool.id)).toMatchObject({ ok: false, reason: 'no_material' }); // no debt yet, and her wood is spent
  w.tick += 2 * DAY + 10;
  expect(dueKindness(w, bo)).toMatchObject({ helper: lena.id, reason: 'mend' });
  expect(mendAnswer(w, lena, bo, tool.id)).toMatchObject({ ok: false, reason: 'unpaid_debt', text: "the last mend, done with Lena's own material, has not been thanked" });
});

it('a mender out of sight is walked to with the tool, and asked on arrival', () => {
  const { w, bo, lena, tool } = scene({ far: true });
  bo.whereabouts[lena.id] = { x: lena.x, y: lena.y, tick: w.tick }; // Bo knows where he last saw her
  expect(askOption(w, bo)).toBeUndefined();
  const key = `mendseek:${lena.id}:${tool.id}`;
  const walk = options(w, bo).find((x) => x.key === key)!;
  expect(walk).toBeDefined();
  expect(walk.label).toBe('Carry my axe to Lena to mend');
  const from = bo.x, at = w.tick;
  startActivity(w, bo, walk.make!()!);
  run(w, () => !bo.activity, 900);
  expect(bo.x - from).toBeGreaterThan(25);
  expect(w.tick - at).toBeGreaterThan(100); // a real walk, in real time
  expect(tool.holder).toBe(bo.id);
  bring(w, bo);
  expect(tool).toMatchObject({ holder: lena.id, mending: { from: 'mender' } });
  sound(w);
});

it('a mender who dies with the tool leaves it its owner\'s, with no mend outstanding', () => {
  const { w, bo, lena, tool } = scene();
  bring(w, bo);
  killPerson(w, lena, 'staged');
  expect(tool.mending).toBeUndefined();
  expect(tool.loan).toBeNull();
  expect(tool.ownerHh).toBe(bo.hhId);
  sound(w);
  expect(() => deserializeWorld(serializeWorld(w))).not.toThrow();
});

it('rules 293, an authored world and the lab arm have no mending, and an old save may not carry a mark', () => {
  for (const o of [{ version: 293 }, { dynamics: 'authored' as const }]) {
    const { w, bo, lena, tool } = scene(o);
    expect(hasMending(w)).toBe(false);
    expect(askOption(w, bo)).toBeUndefined();
    expect(options(w, lena).some((x) => x.key.startsWith('mendfor:'))).toBe(false);
    expect(mendAnswer(w, lena, bo, tool.id)).toMatchObject({ ok: false, reason: 'no_tool' });
    tool.mended = { by: lena.id, at: 0, times: 1 };
    expect(() => deserializeWorld(serializeWorld(w))).toThrow('Invalid mended mark');
  }
  const { w, bo } = scene();
  const iv = parseIntervention('rich-no-mending');
  expect(iv.spec).toBe('rich-no-mending');
  const undo = iv.install!();
  try {
    expect(mendingOn()).toBe(false);
    expect(askOption(w, bo)).toBeUndefined();
  } finally { if (typeof undo === 'function') undo(); }
  expect(mendingOn()).toBe(true);
  expect(askOption(w, bo)).toBeDefined();
});
