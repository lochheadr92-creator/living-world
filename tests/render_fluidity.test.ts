// Presentation only. Roof, pose, and carry pictures. Nothing here writes the simulation.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { TICKS_PER_YEAR } from '../src/sim/constants';
import type { Person, World } from '../src/sim/types';
import { leanToGeometry, leanToLipOpacity, leanToRoofZ } from '../src/render/building_models';
import { CharacterRenderer, alcovePose, leanToOccupied, shelterWatch } from '../src/render/characters';
import { carryAnchor, carryLayout } from '../src/render/grip';
import { POSE_BLEND_S, R, blendPose, curledSleep, naturalArm, newRig, placeLeg, poseBlendAmount, setBase } from '../src/render/rig';
import { handoverFace } from '../src/render/tells';

function points(model: { vertices: number[] }): Array<[number, number, number]> {
  const out: Array<[number, number, number]> = [];
  for (let i = 0; i < model.vertices.length; i += 10) out.push([model.vertices[i], model.vertices[i + 1], model.vertices[i + 2]]);
  return out;
}

function meanZ(pts: Array<[number, number, number]>): number {
  return pts.reduce((s, p) => s + p[2], 0) / pts.length;
}

const TICK = 8000;

function folk(id: number, x: number, y: number, extra: Record<string, unknown> = {}): Person {
  return {
    id, ent: 'person', alive: true, x, y, px: x, py: y, pose: 'stand', heading: 0, pheading: 0,
    needs: { hunger: 80, thirst: 80, energy: 80, warmth: 50, safety: 80, social: 80 },
    mood: { level: 0, thoughts: [] }, relations: {}, commitments: [], inv: {},
    birthTick: TICK - 30 * TICKS_PER_YEAR, pregnantUntil: 0, wave: 0, hhId: 0,
    look: { skin: 1, hair: 1, hairStyle: 0, shirt: 1, pants: 1, hat: 0, build: 1, height: 1 },
    ...extra,
  } as unknown as Person;
}

function worldOf(people: Person[], extra: Record<string, unknown> = {}): World {
  return {
    tick: TICK,
    persons: people,
    byId: new Map(people.map((p) => [p.id, p])),
    conversations: [],
    meals: [],
    buildings: [],
    occasions: [],
    households: [],
    settings: { dynamics: 'rich', rulesVersion: 316 },
    ...extra,
  } as unknown as World;
}

type Mark = { name: string; color: string; args: number[] };

function recordingCtx(): { ctx: CanvasRenderingContext2D; marks: Mark[] } {
  const marks: Mark[] = [];
  let fill = '';
  let stroke = '';
  const grad = { addColorStop(): void { /* stub */ } };
  const ctx = new Proxy({} as CanvasRenderingContext2D, {
    get(_target, prop) {
      if (prop === 'createLinearGradient' || prop === 'createRadialGradient') return () => grad;
      if (prop === 'canvas') return { width: 96, height: 96 };
      return (...args: number[]) => {
        const color = prop === 'fill' || prop === 'ellipse' || prop === 'arc' ? fill : stroke;
        marks.push({ name: String(prop), color, args });
      };
    },
    set(_target, prop, value) {
      if (prop === 'fillStyle') fill = typeof value === 'string' ? value : '';
      if (prop === 'strokeStyle') stroke = typeof value === 'string' ? value : '';
      return true;
    },
  });
  return { ctx, marks };
}

function drawMarks(person: Person): Mark[] {
  const world = worldOf([person]);
  const view = new CharacterRenderer();
  view.updateAll(world, 0, 3);
  const { ctx, marks } = recordingCtx();
  view.draw(ctx, world, person, 0, 3, { selected: false, hovered: false, night: 0 });
  return marks;
}

function segmentsOf(marks: Mark[], color: string): Array<{ mid: [number, number]; len: number }> {
  const out: Array<{ mid: [number, number]; len: number }> = [];
  let cursor: [number, number] | null = null;
  for (const mark of marks) {
    if (mark.name === 'beginPath') cursor = null;
    if ((mark.name === 'moveTo' || mark.name === 'lineTo') && mark.args.length >= 2) {
      const next: [number, number] = [mark.args[0], mark.args[1]];
      if (mark.name === 'lineTo' && cursor && mark.color === color) {
        const len = Math.hypot(next[0] - cursor[0], next[1] - cursor[1]);
        out.push({ mid: [(cursor[0] + next[0]) / 2, (cursor[1] + next[1]) / 2], len });
      }
      cursor = next;
    }
  }
  return out;
}

describe('lean-to thatch', () => {
  it('draws a sloped slab over the back and a high lip that thins when someone is under it', () => {
    expect(leanToRoofZ(0.2)).toBeGreaterThan(leanToRoofZ(0.08));
    const { back, front, lip } = leanToGeometry(1);
    const rear = points(back);
    const slab = rear.filter((p) => p[1] > 0.15 && p[1] < 0.45);
    const zs = slab.map((p) => p[2]);
    expect(Math.max(...zs) - Math.min(...zs)).toBeGreaterThan(2.8);
    const low = slab.filter((p) => p[1] < 0.28);
    const high = slab.filter((p) => p[1] > 0.32);
    expect(meanZ(high)).toBeGreaterThan(meanZ(low));
    const backPosts = rear.filter((p) => p[1] < 0.2 && p[2] > 8);
    expect(Math.max(...backPosts.map((p) => p[2]))).toBeLessThan(22);
    expect(points(front).some((p) => p[1] < 0.6)).toBe(false);
    const lipPts = points(lip);
    expect(lipPts.length).toBeGreaterThan(0);
    expect(lipPts.every((p) => p[1] >= 0.6)).toBe(true);
    expect(Math.max(...lipPts.map((p) => p[2]))).toBeGreaterThan(30);
    expect(leanToLipOpacity(true)).toBeGreaterThanOrEqual(0.65);
    expect(leanToLipOpacity(true)).toBeLessThanOrEqual(0.75);
    expect(leanToLipOpacity(false)).toBe(1);

    const home = { ent: 'building', id: 9, type: 'lean_to', x: 10, y: 20, w: 1, h: 1, condition: 80 };
    const asleep = folk(4, 10.6, 21.4, {
      pose: 'sleep',
      activity: { kind: 'sleep', phase: 'work', need: 'energy', targetId: 9, targetType: 'building', data: {} },
    });
    const byId = new Map<number, unknown>([[9, home], [4, asleep]]);
    const world = worldOf([asleep], { byId });
    expect(leanToOccupied(world, 9)).toBe(true);
    expect(leanToOccupied(worldOf([folk(4, 10.6, 21.4)]), 9)).toBe(false);

    const buildings = readFileSync('src/render/buildings.ts', 'utf8');
    expect(buildings).toContain('leanToLipOpacity(occupied)');
  });
});

describe('shelter and sleep poses', () => {
  it('seats an awake shelter and curls a sleeper, with the knee off the shin', () => {
    expect(alcovePose('sleep')).toBe('sleep');
    expect(alcovePose('rest')).toBe('sit');
    const rig = newRig();
    setBase(rig);
    rig[R.LIE] = 1;
    rig[R.EYES] = 0;
    shelterWatch(rig, 1.2, 4);
    expect(rig[R.LIE]).toBe(0);
    expect(rig[R.SIT]).toBeGreaterThanOrEqual(1);
    expect(rig[R.EYES]).toBe(1);
    expect(rig[R.HEAD_Z]).toBeGreaterThan(0.6);

    const low = curledSleep(-1);
    const high = curledSleep(1);
    expect(low.kneeZ).toBeGreaterThan(low.footZ + 4);
    expect(high.chestZ).toBeGreaterThan(low.chestZ + 1);
    expect(low.side).not.toBe(0);
    expect(Math.abs(low.footU)).toBeGreaterThan(0);

    const standHip = 10.2;
    const seated = placeLeg({
      hipU: 0, hipV: 0.055, hipZ: standHip - 6.5, standHip,
      footU: 0.3, footV: 0.07, footZ: 0, sit: 1, knz: 1.6,
    });
    expect(seated.kneeZ).toBeGreaterThan(seated.footZ + 2);
    expect(seated.knee[2]).toBeGreaterThan((seated.hip[2] + seated.foot[2]) / 2 + 0.8);
    expect(seated.interior).toBeLessThan(140);
    expect(seated.interior).toBeGreaterThan(40);

    const characters = readFileSync('src/render/characters.ts', 'utf8');
    expect(characters).toContain('curledSleep(rig[R.BOB])');
    expect(characters).toContain('shelterWatch(');
  });
});

describe('pose blend', () => {
  it('eases every joint across about a fifth of a second and snaps on a cut', () => {
    expect(POSE_BLEND_S).toBeGreaterThanOrEqual(0.16);
    expect(POSE_BLEND_S).toBeLessThanOrEqual(0.22);
    const from = newRig();
    const to = newRig();
    setBase(from);
    setBase(to);
    to[R.HLZ] = 20;
    to[R.LEAN] = 0.2;
    const sample = (elapsed: number, cut = false): number => {
      const out = newRig();
      blendPose(from, to, poseBlendAmount(elapsed, cut), out);
      return out[R.HLZ];
    };
    const start = sample(0);
    const quarter = sample(POSE_BLEND_S * 0.25);
    const mid = sample(POSE_BLEND_S * 0.5);
    const done = sample(POSE_BLEND_S);
    expect(start).toBeCloseTo(from[R.HLZ]);
    expect(done).toBeCloseTo(20);
    expect(quarter).toBeGreaterThan(start);
    expect(mid).toBeGreaterThan(quarter);
    expect(mid).toBeLessThan(done);
    expect(quarter - start).toBeLessThan(mid - start);
    expect(sample(0.01, true)).toBeCloseTo(20);
    const dropped = naturalArm(20.6, 20.6, 0.34, 0);
    expect(dropped.z).toBeLessThan(20.6 - 6);
    expect(dropped.elbow).toBeGreaterThanOrEqual(0.07);
    expect(naturalArm(11, 20.6, 0.12, 0)).toEqual({ z: 11, elbow: 0 });
    expect(naturalArm(20, 20.6, 0.4, 0.2)).toEqual({ z: 20, elbow: 0.2 });
  });
});

describe('handover facing', () => {
  it('turns the giver and the receiver toward each other', () => {
    const give = {
      kind: 'give', targetType: 'person', targetId: 2, phase: 'work', progress: 5, duration: 10,
    };
    const giver = folk(1, 0, 0, { activity: give });
    const receiver = folk(2, 1.2, 0.2);
    const world = worldOf([giver, receiver]);
    const offered = handoverFace(world, giver);
    const taken = handoverFace(world, receiver);
    expect(offered).toMatchObject({ x: receiver.x, y: receiver.y, role: 'give' });
    expect(taken).toMatchObject({ x: giver.x, y: giver.y, role: 'receive' });
    expect(offered!.reach).toBeGreaterThan(0.5);
    expect(handoverFace(world, folk(1, 0, 0, { pose: 'sleep', activity: give }))).toBeNull();

    const thanks = folk(2, 1.2, 0.2, {
      speech: { text: 'Thank you, for the bread.', kind: 'say', until: TICK + 30 },
      convId: 7,
    });
    const speaker = folk(1, 0, 0);
    const talked = worldOf([speaker, thanks], {
      conversations: [{ id: 7, a: 1, b: 2, purpose: 'offer' }],
    });
    expect(handoverFace(talked, thanks)).toMatchObject({ x: speaker.x, y: speaker.y, role: 'receive' });
    const untitled = worldOf([speaker, thanks], {
      conversations: [{ id: 7, a: 1, b: 2 }],
    });
    expect(handoverFace(untitled, thanks)).toBeNull();
    const asker = folk(1, 0, 0, {
      speech: { text: 'Could I have some bread?', kind: 'ask', until: TICK + 30 },
      convId: 7,
    });
    const hands = folk(2, 1.2, 0.2, {
      speech: { text: 'Here.', kind: 'say', until: TICK + 30 },
      convId: 7,
    });
    const asked = worldOf([asker, hands], {
      conversations: [{ id: 7, a: 1, b: 2, purpose: 'request' }],
    });
    expect(handoverFace(asked, asker)).toMatchObject({ role: 'receive' });
    expect(handoverFace(asked, hands)).toMatchObject({ role: 'give' });
    const tells = readFileSync('src/render/tells.ts', 'utf8');
    const characters = readFileSync('src/render/characters.ts', 'utf8');
    expect(tells).toContain('export function handoverFace');
    expect(characters).toContain('handoverFace(');
  });
});

describe('one carried load', () => {
  it('keeps planks on the shoulder and a jug on the hip, and leaves the crate in the pack', () => {
    const piled = carryLayout({ planks: 4, crate: 2, jar: 1, water: 2, handles: 6, axe: 1, pick: 1 });
    expect(piled).toEqual({ held: 'planks', stowed: 'jug' });
    expect(carryAnchor(piled.held)).toBe('shoulder');
    expect(carryAnchor(piled.stowed)).toBe('hip');
    expect(carryAnchor(piled.held)).not.toBe(carryAnchor(piled.stowed));
    expect(carryLayout({ wood: 3, planks: 2, handles: 4 })).toEqual({ held: 'wood', stowed: null });
    expect(carryLayout({ crate: 1 })).toEqual({ held: 'crate', stowed: null });
    expect(carryLayout({ sack: 0, stone: 4, iron: 2 }).stowed).toBeNull();
    expect(carryAnchor('sack')).toBe('back');
    expect(carryAnchor('iron')).toBe('back');

    const marks = drawMarks(folk(2, 1, 1, { inv: { planks: 4, handles: 6, crate: 2, jar: 1, water: 2, axe: 1 } }));
    const planks = segmentsOf(marks, '#e3c58f').filter((s) => s.len > 12);
    const jug = marks.filter((m) => m.name === 'ellipse' && m.color === '#b6703f');
    expect(planks.length).toBeGreaterThan(0);
    expect(jug.length).toBeGreaterThan(0);
    const plankY = Math.max(...planks.map((s) => s.mid[1]));
    expect(jug[0].args[1]).toBeGreaterThan(plankY + 6);
    const colors = new Set(marks.map((m) => m.color));
    expect(colors.has('#b0804c')).toBe(false);
    expect(colors.has('#d8ae78')).toBe(false);
    expect(colors.has('#c9a46c')).toBe(false);
    expect(colors.has('#d9cfae')).toBe(false);
    expect(colors.has('#7a5434')).toBe(false);

    const crate = drawMarks(folk(3, 1, 1, { inv: { crate: 1 } }));
    expect(crate.some((m) => m.color === '#c9a46c')).toBe(true);
    expect(crate.some((m) => m.color === '#e3c58f')).toBe(false);

    const tools = drawMarks(folk(5, 1, 1, { inv: { axe: 1, pick: 1 } }));
    const shafts = segmentsOf(tools, '#7a5434').filter((s) => s.len > 4);
    expect(shafts.length).toBe(1);
  });
});
