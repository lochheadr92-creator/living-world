import { expect, it } from 'vitest';
import { addPerson, done, stage } from './helpers/kit';
import { newActivity, resumeSuspended, startActivity, suspendActivity } from '../src/sim/activities';
import { approachingSpeaker } from '../src/sim/child_talk_316';
import { clothingWarmth, textileBegin, textileWork } from '../src/sim/clothing';
import { transfer } from '../src/sim/economy';
import { beginPersonPass, clothingCandidates, endPersonPass, speakerCandidates } from '../src/sim/person_pass';
import { breakTool, mintTool } from '../src/sim/tools';

function scene() {
  const s = stage('person-pass');
  const w = s.w;
  w.settings = { ...w.settings, dynamics: 'rich', rulesVersion: 384 };
  const a = addPerson(s, 'Ada', 39, 40);
  const b = addPerson(s, 'Bea', 41, 40);
  const c = addPerson(s, 'Cal', 40, 40);
  done(s);
  function approach(p: typeof a) {
    startActivity(w, p, newActivity(w, p, {
      kind: 'socialize', label: 'Talk', goal: 'chat', targetId: c.id, targetType: 'person',
      tx: c.x, ty: c.y, spotX: p.x, spotY: p.y, utility: 100, minCommit: 10, maxTicks: 600,
      data: { purpose: 'chat', conv: {} },
    }));
  }
  return { w, a, b, c, approach };
}

it('keeps tool order and reads pose, condition, breakage and transfers live', () => {
  const { w, a, b } = scene();
  const pieces = (['garment', 'garment', 'blanket'] as const).map(kind => {
    const t = mintTool(w, kind, 0, a.hhId, a.id, a.inv, a.id, 'test');
    t.textile!.equipped = true;
    return t;
  });
  const [first] = pieces;
  first.wear = 50;
  const original = clothingWarmth(w, a);
  beginPersonPass(w);
  try {
    expect(clothingCandidates(w, b.id)).toHaveLength(0);
    expect(clothingCandidates(w, a.id)).toEqual(pieces);
    expect(clothingWarmth(w, a)).toBe(original);
    expect(original).toBe(3);
    a.pose = 'sleep';
    first.textile!.wet = 0.5;
    expect(clothingWarmth(w, a)).toBeCloseTo(5.8);
    breakTool(w, first, 'test');
    expect(clothingWarmth(w, a)).toBe(10);
    transfer(w, a.inv, b.inv, 12, 'garment', 1, 'person:' + a.id, 'person:' + b.id, 'test');
    expect(clothingWarmth(w, a)).toBe(4);
    expect(clothingWarmth(w, b)).toBe(0);
    const dress = newActivity(w, b, {
      kind: 'tool_work', label: 'Dress', goal: 'keep warm', here: true, utility: 1, minCommit: 1, maxTicks: 60,
      data: { textile: 'dress', toolId: pieces[1].id },
    });
    expect(textileBegin(w, b, dress)).toBeUndefined();
    dress.progress = dress.duration - 1;
    expect(textileWork(w, b, dress)).toBe('done');
    expect(clothingWarmth(w, b)).toBe(6);
  } finally {
    endPersonPass(w);
  }
  expect(clothingCandidates(w, a.id)).toBe(w.tools);
});

it('preserves equal-distance ties on start and resume without sharing indexes across worlds', () => {
  const { w, a, b, c, approach } = scene();
  const other = scene();
  approach(b);
  beginPersonPass(w);
  try {
    expect(speakerCandidates(w, c.id)).toEqual([b]);
    expect(speakerCandidates(other.w, other.c.id)).toBe(other.w.persons);
    expect(approachingSpeaker(w, c)).toBe(b);
    approach(a);
    expect(approachingSpeaker(w, c)).toBe(a);
    suspendActivity(w, a);
    expect(approachingSpeaker(w, c)).toBe(b);
  } finally {
    endPersonPass(w);
  }
  beginPersonPass(w);
  try {
    expect(speakerCandidates(w, c.id)).toEqual([b]);
    expect(resumeSuspended(w, a)).toBe(true);
    expect(approachingSpeaker(w, c)).toBe(a);
    a.x -= 30;
    expect(approachingSpeaker(w, c)).toBe(b);
    b.alive = false;
    expect(approachingSpeaker(w, c)).toBeNull();
  } finally {
    endPersonPass(w);
  }
  expect(speakerCandidates(w, c.id)).toBe(w.persons);
});
