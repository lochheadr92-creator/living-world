// Rules 316 (src/sim/child_talk_316.ts, docs/CHILD_TALK_316.md).
// The rules 315 hashes were measured on this tree with the 316 gate off for that world.
import { deepHash } from './helpers/golden';
import { afterEach, expect, it } from 'vitest';
import { parseIntervention } from '../scripts/lab/lab';
import { deserializeWorld, serializeWorld } from '../src/app/save';
import { newActivity, startActivity } from '../src/sim/activities';
import { validateChildTalk, setCloseTalk, kidAsk, kidReply, REPLY_BEAT, SPEAK_MEET } from '../src/sim/child_talk_316';
import { mealDue } from '../src/sim/child_feeding';
import { generateOptions } from '../src/sim/decision';
import { conservationReport } from '../src/sim/economy';
import { perceive } from '../src/sim/perception';
import { currentWorldSettings } from '../src/sim/profiles';
import { newRelation } from '../src/sim/relations';
import { CURRENT_RULES_VERSION, SUPPORTED_RULES_VERSIONS } from '../src/sim/rulesversion';
import { createRequest, evaluateRequest } from '../src/sim/social';
import type { Person, World } from '../src/sim/types';
import { hyp } from '../src/sim/util';
import { createWorld } from '../src/sim/factory';
import { hashWorld, stepWorld } from '../src/sim/world';
import { addPerson, done, stage } from './helpers/kit';

afterEach(() => setCloseTalk(true));

const PIN_315_TICK0 = 'f3c8441b';
const PIN_315_TICK40 = 'd0cc61ce';

function rich(name: string, version: number) {
  const s = stage(name);
  const w = s.w;
  w.settings.dynamics = 'rich';
  w.settings.rulesVersion = version;
  return { s, w };
}

function bond(a: Person, b: Person, kin: 'parent' | 'child' | null = null): void {
  a.relations[b.id] = { ...newRelation(), affinity: 80, trust: 70, familiarity: 40, ...(kin ? { kin } : {}) };
  a.traits.sociability = 0.95;
  a.traits.generosity = 0.9;
}

function hold(p: Person): void {
  p.nextThink = 1e12;
}

it('supports rules 318 and later, and a rules 315 world still hashes as it did', () => {
  expect(CURRENT_RULES_VERSION).toBeGreaterThanOrEqual(318);
  expect(SUPPORTED_RULES_VERSIONS).toContain(315);
  expect(SUPPORTED_RULES_VERSIONS).toContain(316);
  expect(SUPPORTED_RULES_VERSIONS).toContain(317);
  expect(SUPPORTED_RULES_VERSIONS).not.toContain(301);
  expect(SUPPORTED_RULES_VERSIONS).not.toContain(304);
  const settings = currentWorldSettings('normal', 'talk-315-pin');
  settings.rulesVersion = 315;
  const w = createWorld(settings);
  expect(hashWorld(w)).toBe(PIN_315_TICK0);
  expect(conservationReport(w).ok).toBe(true);
  for (let i = 0; i < 40; i++) stepWorld(w);
  expect(w.tick).toBe(40);
  expect(hashWorld(w)).toBe(PIN_315_TICK40);
  expect(conservationReport(w).ok).toBe(true);
});

it('they meet within speaking distance and stay for the reply', () => {
  const { s, w } = rich('meet-316', 316);
  w.tick = 800;
  w.light = 1;
  const ned = addPerson(s, 'Ned', 20, 20, { age: 30 });
  const ann = addPerson(s, 'Ann', 23.3, 20, { age: 30 });
  done(s);
  w.tick = 800;
  w.light = 1;
  bond(ned, ann);
  bond(ann, ned);
  const walk = newActivity(w, ned, { kind: 'rest', label: 'Walking off', goal: 'south', tx: 20, ty: 40, spotX: 20, spotY: 40, maxTicks: 900 });
  walk.phase = 'travel';
  walk.pathTries = 1;
  for (let i = 1; i <= 40; i++) walk.path.push(20, 20 + i * 0.4);
  startActivity(w, ned, walk);
  startActivity(w, ann, newActivity(w, ann, {
    kind: 'socialize', label: 'A word with Ned', goal: 'to talk',
    targetId: ned.id, targetType: 'person', tx: ned.x, ty: ned.y,
    spotX: ned.x + 1.2, spotY: ned.y, maxTicks: 500,
    data: { purpose: 'chat', conv: {} },
  }));
  hold(ned);
  hold(ann);
  let opened = 0;
  let waited = false;
  for (let i = 0; i < 80 && !ann.convId; i++) {
    const d = hyp(ann.x - ned.x, ann.y - ned.y);
    const y = ned.y;
    hold(ned);
    hold(ann);
    stepWorld(w);
    if (d > SPEAK_MEET && d <= 3.5 && ned.y === y && ned.pose === 'stand') waited = true;
  }
  expect(ann.convId, 'they started talking').toBeGreaterThan(0);
  opened = hyp(ann.x - ned.x, ann.y - ned.y);
  expect(opened).toBeLessThanOrEqual(SPEAK_MEET);
  expect(waited, 'Ned waited while Ann closed the gap').toBe(true);
  const talk = w.conversations.find((c) => c.id === ann.convId)!;
  for (let i = 0; i < 80 && talk.phase < 3; i++) {
    hold(ned);
    hold(ann);
    stepWorld(w);
  }
  expect(talk.phase).toBeGreaterThanOrEqual(3);
  const ax = ann.x, ay = ann.y, nx = ned.x, ny = ned.y;
  const until = talk.data.replyHoldUntil as number;
  expect(until).toBeGreaterThan(w.tick);
  // A reply that tries to walk off is held.
  for (const p of [ann, ned]) {
    const a = p.activity!;
    a.phase = 'travel';
    a.path = [p.x, p.y + 2];
    a.pi = 0;
    a.pathTries = 1;
  }
  hold(ned);
  hold(ann);
  stepWorld(w);
  expect(ann.x).toBe(ax);
  expect(ann.y).toBe(ay);
  expect(ned.x).toBe(nx);
  expect(ned.y).toBe(ny);
  expect(ann.activity?.phase).toBe('work');
  expect(ned.activity?.phase).toBe('work');
  expect(ann.pose).toBe('talk');
  expect(ned.pose).toBe('talk');
  let still = 0;
  while (w.tick < until - 1 && still < REPLY_BEAT) {
    hold(ned);
    hold(ann);
    stepWorld(w);
    expect(ann.x).toBe(ax);
    expect(ned.y).toBe(ny);
    still++;
  }
  expect(still).toBeGreaterThan(4);
});

it('a foraging reply does not walk off during the beat', () => {
  const { s, w } = rich('forage-316', 316);
  w.tick = 800;
  w.light = 1;
  const ada = addPerson(s, 'Ada', 30, 30, { age: 30 });
  const pip = addPerson(s, 'Pip', 31.2, 30, { age: 6, hh: ada.hhId });
  done(s);
  w.tick = 800;
  w.light = 1;
  bond(ada, pip, 'child');
  bond(pip, ada, 'parent');
  ada.skills.forage = 2;
  pip.skills.forage = 0.1;
  startActivity(w, pip, newActivity(w, pip, {
    kind: 'socialize', label: 'Learn from Ada', goal: 'foraging', here: true,
    targetId: ada.id, targetType: 'person', maxTicks: 500,
    data: { purpose: 'learn_foraging', conv: {} },
  }));
  hold(ada);
  hold(pip);
  for (let i = 0; i < 70 && pip.activity?.kind !== 'converse'; i++) {
    hold(ada);
    hold(pip);
    stepWorld(w);
  }
  const talk = w.conversations.find((c) => c.id === pip.convId);
  expect(talk, 'the practice talk opened').toBeTruthy();
  for (let i = 0; i < 80 && talk!.phase < 3; i++) {
    hold(ada);
    hold(pip);
    stepWorld(w);
  }
  expect(talk!.phase).toBeGreaterThanOrEqual(3);
  const until = talk!.data.replyHoldUntil as number;
  expect(hyp(ada.x - pip.x, ada.y - pip.y)).toBeLessThanOrEqual(SPEAK_MEET + 0.05);
  while (w.tick < until) {
    hold(ada);
    hold(pip);
    stepWorld(w);
    expect(ada.activity?.phase).not.toBe('travel');
    expect(pip.activity?.phase).not.toBe('travel');
  }
});

it('a child does not negotiate supplies, and still asks a parent for care', () => {
  const scene = (version: number) => {
    const { s, w } = rich(`supply-${version}`, version);
    w.tick = 800;
    w.light = 1;
    const ada = addPerson(s, 'Ada', 20, 20, { age: 30, inv: { berries: 4, wood: 4 } });
    const pip = addPerson(s, 'Pip', 21, 20, { age: 6, hh: ada.hhId, hunger: 30 });
    const ned = addPerson(s, 'Ned', 22, 20, { age: 30, inv: { wood: 4, planks: 2 } });
    const kit = addPerson(s, 'Kit', 23, 20, { age: 7, inv: { wood: 2 } });
    const gran = addPerson(s, 'Gran', 24, 20, { age: 70 });
    done(s);
    w.tick = 800;
    w.light = 1;
    for (const p of [ada, pip, ned, kit, gran]) {
      p.needs = { hunger: p === pip ? 30 : 90, thirst: 90, energy: 90, warmth: 90, safety: 95, social: 80 };
    }
    bond(pip, ada, 'parent');
    bond(ada, pip, 'child');
    bond(pip, ned);
    bond(ned, pip);
    bond(pip, kit);
    bond(kit, pip);
    bond(pip, gran);
    bond(gran, pip);
    pip.beliefs[900001] = { id: 900001, kind: 'berry_bush', x: 8, y: 8, amount: 4, max: 6, seen: w.tick, src: 'seen', from: pip.id, learned: w.tick };
    pip.bykind.berry_bush = [900001];
    ada.customers = [{ requestId: 1, personId: pip.id, name: pip.name, item: 'wood', amount: 1, heard: w.tick, supplied: 0, units: 0, back: null, backUnits: 0, repeat: false }];
    perceive(w, pip);
    perceive(w, ada);
    perceive(w, ned);
    return { w, ada, pip, ned, kit, gran };
  };
  const now = scene(316);
  const hungry = generateOptions(now.w, now.pip, true, true).options.map((o) => o.label);
  expect(hungry.some((l) => l.includes('Ask Ada for food'))).toBe(true);
  expect(hungry.some((l) => l.includes('Ask Ned for food'))).toBe(false);
  expect(hungry.some((l) => /wood|planks|stone|tool|swap/i.test(l))).toBe(false);
  now.pip.needs.hunger = 80;
  const labels = generateOptions(now.w, now.pip, true, true).options.map((o) => o.label);
  expect(labels).toContain('Ask Kit to play');
  expect(labels).toContain('Race Kit');
  expect(labels).toContain('Tell Kit what I spotted');
  expect(labels).toContain('Ask Ada how to do that');
  expect(labels).toContain('Tell Ada what I saw');
  expect(labels).toContain('Ask Gran for a story');
  expect(labels).toContain('Ask Gran how to do that');
  const old = scene(315);
  const oldLabels = generateOptions(old.w, old.pip, true, true).options.map((o) => o.label);
  expect(oldLabels).not.toContain('Ask Kit to play');
  expect(oldLabels).not.toContain('Ask Gran for a story');
  expect(oldLabels).not.toContain('Ask Ada how to do that');
  const wood = evaluateRequest(now.w, now.pip, now.ned, createRequest(now.w, now.ned, now.pip, { kind: 'wood', item: 'wood', amount: 1 }));
  expect(wood.kind).toBe('decline');
  if (wood.kind === 'decline') expect(wood.reason).toBe('unwilling');
  now.kit.needs.hunger = 90;
  now.kit.inv.berries = 3;
  now.ned.needs.hunger = 30;
  const handed = evaluateRequest(now.w, now.kit, now.ned, createRequest(now.w, now.ned, now.kit, { kind: 'food', item: 'berries', amount: 1 }));
  expect(handed.kind).toBe('give');
  const care = evaluateRequest(now.w, now.ada, now.pip, createRequest(now.w, now.pip, now.ada, { kind: 'care', item: null, amount: 1 }));
  expect(care.kind === 'give' || care.kind === 'promise').toBe(true);
  const supply = generateOptions(now.w, now.ada, true, true).options;
  expect(supply.some((o) => o.targetId === now.pip.id && /wood/i.test(o.label))).toBe(false);
  const supply315 = generateOptions(old.w, old.ada, true, true).options;
  expect(supply315.some((o) => o.targetId === old.pip.id && /wood/i.test(o.label))).toBe(true);
});

it('a carer still feeds a child, at 315 and at 316', () => {
  const feed = (version: number) => {
    const { s, w } = rich(`feed-${version}`, version);
    w.tick = 900;
    w.light = 1;
    const ada = addPerson(s, 'Ada', 40, 30, { age: 30, inv: { berries: 4 } });
    const pip = addPerson(s, 'Pip', 42, 30, { age: 5, hh: ada.hhId });
    done(s);
    w.tick = 900;
    w.light = 1;
    ada.needs = { hunger: 90, thirst: 90, energy: 90, warmth: 90, safety: 95, social: 100 };
    pip.needs = { hunger: 80, thirst: 90, energy: 90, warmth: 90, safety: 95, social: 100 };
    bond(ada, pip, 'child');
    bond(pip, ada, 'parent');
    for (const k of ['child:family_time', 'child:play_together', 'child:learn_foraging']) pip.cooldowns[k] = 1e9;
    pip.cooldowns['talk' + ada.id] = 1e12;
    startActivity(w, pip, newActivity(w, pip, { kind: 'rest', label: 'Sit for a while', goal: 'rest', here: true, minCommit: 5000, duration: 5000, maxTicks: 6000 }));
    perceive(w, ada);
    const before = pip.needs.hunger;
    const care = generateOptions(w, ada, true, true).options.find((x) => x.kind === 'give' && x.targetId === pip.id);
    expect(care, `a meal is brought at ${version}`).toBeTruthy();
    expect(mealDue(w, ada, pip)).toBe(true);
    startActivity(w, ada, care!.make!()!);
    for (let i = 0; i < 300 && ada.activity?.kind === 'give'; i++) stepWorld(w);
    expect((pip.inv.berries ?? 0) > 0 || pip.needs.hunger > before).toBe(true);
    expect(mealDue(w, ada, pip)).toBe(false);
    expect(conservationReport(w).ok).toBe(true);
  };
  feed(315);
  feed(316);
});

it('kid topics are spoken, and the removal arm keeps the old distance', () => {
  const { s, w } = rich('lines-316', 316);
  w.tick = 800;
  w.light = 1;
  const pip = addPerson(s, 'Pip', 10, 10, { age: 6 });
  const kit = addPerson(s, 'Kit', 11.2, 10, { age: 7 });
  done(s);
  w.tick = 800;
  w.light = 1;
  bond(pip, kit);
  bond(kit, pip);
  startActivity(w, pip, newActivity(w, pip, {
    kind: 'socialize', label: 'Ask Kit to play', goal: 'play', here: true,
    targetId: kit.id, targetType: 'person', maxTicks: 500,
    data: { purpose: 'chat', conv: { kidTopic: 'play', kidDetail: '' } },
  }));
  hold(pip);
  hold(kit);
  for (let i = 0; i < 70 && !pip.convId; i++) {
    hold(pip);
    hold(kit);
    stepWorld(w);
  }
  expect(pip.convId).toBeGreaterThan(0);
  let heardAsk = false;
  let heardReply = false;
  for (let i = 0; i < 60 && (!heardAsk || !heardReply); i++) {
    hold(pip);
    hold(kit);
    stepWorld(w);
    if (pip.speech?.text === kidAsk('play', '')) heardAsk = true;
    if (kit.speech?.text === kidReply('play', pip.name)) heardReply = true;
  }
  expect(heardAsk).toBe(true);
  expect(heardReply).toBe(true);

  const { s: s2, w: far } = rich('arm-316', 316);
  far.tick = 800;
  far.light = 1;
  const boa = addPerson(s2, 'Boa', 20, 20, { age: 30 });
  const cam = addPerson(s2, 'Cam', 22, 20, { age: 30 });
  done(s2);
  far.tick = 800;
  far.light = 1;
  bond(boa, cam);
  bond(cam, boa);
  const arm = parseIntervention('rich-no-close-talk');
  if (!arm.install) throw new Error('rich-no-close-talk has no install');
  const restore = arm.install();
  try {
    const opts = generateOptions(w, pip, true, true).options.map((o) => o.label);
    expect(opts).not.toContain('Ask Kit to play');
    startActivity(far, cam, newActivity(far, cam, {
      kind: 'socialize', label: 'A word', goal: 'to talk', here: true,
      targetId: boa.id, targetType: 'person', maxTicks: 400,
      data: { purpose: 'chat', conv: {} },
    }));
    hold(boa);
    hold(cam);
    stepWorld(far);
    expect(cam.convId, 'the old reach still opens').toBeGreaterThan(0);
    expect(hyp(cam.x - boa.x, cam.y - boa.y)).toBeGreaterThan(SPEAK_MEET);
  } finally {
    restore();
  }
});

it('refuses child-talk fields below 316 and keeps a clean save', () => {
  const { w } = rich('save-315', 315);
  expect(() => validateChildTalk(w)).not.toThrow();
  w.conversations.push({ id: 99, a: 1, b: 2, purpose: 'chat', start: w.tick, phase: 0, nextAt: w.tick, end: 0, requestId: 0, data: { kidTopic: 'play', kidDetail: '' } });
  expect(() => validateChildTalk(w)).toThrow(/Unsupported child talk/);
  const settings = currentWorldSettings('normal', 'talk-316-save');
  settings.rulesVersion = 316;
  const born = createWorld(settings);
  const loaded = deserializeWorld(serializeWorld(born));
  expect(loaded.settings.rulesVersion).toBe(316);
  expect(deepHash(loaded)).toBe(deepHash(born));
  expect(() => validateChildTalk(loaded)).not.toThrow();
  loaded.conversations.push({ id: 100, a: 1, b: 2, purpose: 'chat', start: loaded.tick, phase: 0, nextAt: 0, end: 0, requestId: 0, data: { kidTopic: 'nope' } });
  expect(() => validateChildTalk(loaded)).toThrow(/Invalid child talk/);
});
