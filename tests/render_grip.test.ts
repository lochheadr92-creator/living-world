// Held tools and bundles are drawn from the posed hand joints. These checks stay in screen space:
// they do not step the simulation.
import { describe, expect, it } from 'vitest';
import { drawAnimProps } from '../src/render/anim_props';
import { drawWorkProps } from '../src/render/anim_work_props';
import {
  CRADLE, SHOULDER_HAND, backSlingDepth, backSlingPoint, blendHold, cradleBox, distanceToShaft,
  grippedShaft, headQuad, hungVessel, layerDepth, palmCluster, projectJoint, screenForward,
  shoulderBeam, staturePx, twoHandShaft,
} from '../src/render/grip';
import type { HoldLayer, Shaft } from '../src/render/grip';
import { R, newRig, setBase } from '../src/render/rig';
import type { AnimId } from '../src/render/animation';
import type { Person, Site, World } from '../src/sim/types';

const HEADINGS = [0, Math.PI / 2, Math.PI, -Math.PI / 2];
const TOOL_ANGLES = [0.2, 1.2, 2.45, -0.6];

function basis(heading: number): { fx: number; fy: number; lx: number; ly: number } {
  const fx = Math.cos(heading);
  const fy = Math.sin(heading);
  return { fx, fy, lx: -fy, ly: fx };
}

function joints(heading: number, spin: number, crouch: number) {
  const { fx, fy, lx, ly } = basis(heading + spin);
  const sc = 1;
  const zL = 11.4 - crouch * 0.4;
  const zR = 12.1 - crouch * 0.4;
  const handL = projectJoint(3, -2, fx, fy, lx, ly, 0.16, 0.13, zL, sc);
  const handR = projectJoint(3, -2, fx, fy, lx, ly, 0.04, -0.12, zR, sc);
  const elbowL = projectJoint(3, -2, fx, fy, lx, ly, 0.02, 0.17, zL + 3.2, sc);
  const elbowR = projectJoint(3, -2, fx, fy, lx, ly, -0.08, -0.16, zR + 3.4, sc);
  return { fx, fy, handL, handR, elbowL, elbowR };
}

function folk(inv: Person['inv'] = {}, extra: Partial<Person> = {}): Person {
  return {
    id: 1, ent: 'person', alive: true, x: 0, y: 0, pose: 'stand', heading: 0, inv,
    ...extra,
  } as Person;
}

type Call = { name: string; args: number[] };

function recordingCtx(): { ctx: CanvasRenderingContext2D; calls: Call[] } {
  const calls: Call[] = [];
  const grad = { addColorStop: () => undefined };
  const ctx = new Proxy({} as CanvasRenderingContext2D, {
    get: (_target, prop) => {
      if (prop === 'createLinearGradient' || prop === 'createRadialGradient') return () => grad;
      return (...args: number[]) => {
        calls.push({ name: String(prop), args });
      };
    },
    set: () => true,
  });
  return { ctx, calls };
}

function shaftOf(a: readonly [number, number], b: readonly [number, number]): Shaft {
  return { butt: [a[0], a[1]], tip: [b[0], b[1]], ux: 0, uy: 0, gripT: 0 };
}

function segments(calls: Call[]): Shaft[] {
  const out: Shaft[] = [];
  let cursor: [number, number] | null = null;
  for (const call of calls) {
    if (call.name === 'beginPath') cursor = null;
    if ((call.name === 'moveTo' || call.name === 'lineTo') && call.args.length >= 2) {
      const next: [number, number] = [call.args[0], call.args[1]];
      if (call.name === 'lineTo' && cursor) out.push(shaftOf(cursor, next));
      cursor = next;
    }
  }
  return out;
}

function onAStroke(point: readonly [number, number], calls: Call[]): boolean {
  return segments(calls).some((shaft) => distanceToShaft(point, shaft) < 0.05);
}

function drawBoth(
  anim: AnimId,
  person: Person,
  world: World,
  heading: number,
  toolAngle: number,
  ph: number,
): Call[] {
  const rig = newRig();
  setBase(rig);
  rig[R.TOOL] = toolAngle;
  rig[R.PH] = ph;
  const { fx, fy, handL, handR, elbowL, elbowR } = joints(heading, 0.2, 2);
  const { ctx, calls } = recordingCtx();
  const parts: { d: number; draw: () => void }[] = [];
  drawAnimProps(ctx, parts, person, anim, rig, handL, handR, elbowL, elbowR, fx, fy, 1, 1, 4);
  drawWorkProps(ctx, parts, world, person, anim, rig, handL, handR, elbowL, elbowR, fx, fy, 1, 1, 4);
  for (const part of parts) part.draw();
  return calls;
}

describe('grip geometry', () => {
  it('keeps the posed hand on the shaft for every facing, crouch, turn and tool angle', () => {
    for (const heading of HEADINGS) {
      for (const spin of [0, 0.4]) {
        for (const crouch of [0, 6]) {
          const { fx, fy, handR, elbowR } = joints(heading, spin, crouch);
          const { dirx, diry } = screenForward(fx, fy);
          for (const ang of TOOL_ANGLES) {
            const carried = ang > 1.5;
            const length = 15;
            const shaft = grippedShaft(
              [handR[0], handR[1]], [elbowR[0], elbowR[1]], dirx, diry, ang,
              (carried ? 0.34 : 0.22) * length, (carried ? 0.7 : 0.78) * length,
            );
            expect(distanceToShaft([handR[0], handR[1]], shaft)).toBeLessThan(0.05);
            expect(shaft.gripT).toBeLessThan(0.45);
          }
        }
      }
    }
  });

  it('follows the forearm, so the same tool angle leaves two different elbows on two lines', () => {
    const { fx, fy, handR } = joints(0.3, 0, 0);
    const { dirx, diry } = screenForward(fx, fy);
    const hand: [number, number] = [handR[0], handR[1]];
    const down = grippedShaft(hand, [hand[0] - 8, hand[1] - 16], dirx, diry, 0.4, 3, 12);
    const across = grippedShaft(hand, [hand[0] + 12, hand[1] - 4], dirx, diry, 0.4, 3, 12);
    expect(down.ux * across.ux + down.uy * across.uy).toBeLessThan(0.99);
    expect(distanceToShaft(hand, down)).toBeLessThan(0.05);
    expect(distanceToShaft(hand, across)).toBeLessThan(0.05);
  });

  it('centres a tool head on the tip and sets its long axis across the shaft', () => {
    const ux = 0.6;
    const uy = 0.8;
    const quad = headQuad([10, 20], ux, uy, 2, 6);
    const cx = quad.reduce((sum, p) => sum + p[0], 0) / 4;
    const cy = quad.reduce((sum, p) => sum + p[1], 0) / 4;
    expect(cx).toBeCloseTo(10, 5);
    expect(cy).toBeCloseTo(20, 5);
    const acrossX = quad[0][0] - quad[3][0];
    const acrossY = quad[0][1] - quad[3][1];
    expect(Math.abs(acrossX * ux + acrossY * uy)).toBeLessThan(1e-6);
    expect(Math.hypot(acrossX, acrossY)).toBeGreaterThan(Math.hypot(quad[1][0] - quad[0][0], quad[1][1] - quad[0][1]));
  });

  it('runs a two-handed handle through both fists and seats each hand on a cradle side', () => {
    for (const heading of HEADINGS) {
      const { fx, fy, handL, handR } = joints(heading, 0.15, 1);
      const { dirx, diry } = screenForward(fx, fy);
      const bar = twoHandShaft([handL[0], handL[1]], [handR[0], handR[1]], dirx, diry, 20);
      const handle = shaftOf(bar.h0, bar.h1);
      expect(distanceToShaft([handL[0], handL[1]], handle)).toBeLessThan(0.05);
      expect(distanceToShaft([handR[0], handR[1]], handle)).toBeLessThan(0.05);
      const box = cradleBox([handL[0], handL[1]], [handR[0], handR[1]]);
      expect(Math.hypot(handL[0] - box.cx, handL[1] - box.cy)).toBeCloseTo(box.halfW, 5);
      expect(Math.hypot(handR[0] - box.cx, handR[1] - box.cy)).toBeCloseTo(box.halfW, 5);
    }
  });

  it('stacks the draw so the far arm is behind the body and a front carry sits under the near hands', () => {
    const order: HoldLayer[] = ['farArm', 'farProp', 'body', 'nearArm', 'frontCarry', 'nearProp', 'frontHand'];
    for (let i = 1; i < order.length; i++) {
      expect(layerDepth(8, order[i])).toBeGreaterThan(layerDepth(8, order[i - 1]));
    }
  });

  it('poses a basket in both hands and a shoulder load in the free hand', () => {
    const cradle = newRig();
    setBase(cradle);
    blendHold(cradle, CRADLE, 1);
    expect(cradle[R.HLZ]).toBeCloseTo(CRADLE.hlz, 5);
    expect(cradle[R.HRZ]).toBeCloseTo(CRADLE.hrz, 5);
    expect(cradle[R.HLV]).toBeGreaterThan(0);
    expect(cradle[R.HRV]).toBeLessThan(0);

    const shoulder = newRig();
    setBase(shoulder);
    const left = shoulder[R.HLZ];
    blendHold(shoulder, SHOULDER_HAND, 0.9, true);
    expect(shoulder[R.HRZ]).toBeGreaterThan(left);
    expect(shoulder[R.HLZ]).toBe(left);
  });
});

describe('held props on the draw', () => {
  const site = { id: 9, ent: 'site', delivered: { planks: 2, stone: 1, bricks: 1, wood: 1 } } as Site;
  const world = { byId: new Map([[9, site]]) } as World;

  it('draws work and carry props without throwing, on every facing', () => {
    const anims: AnimId[] = [
      'guard', 'charge', 'strike', 'stalk', 'filljar', 'hangskin', 'feedfire', 'whittle', 'mend_tool',
      'play_sticks', 'play_toy', 'pick_bush', 'pick_tree', 'reap', 'fish_cast', 'fish_hand',
      'water_crop', 'plant_tree', 'take_cutting', 'raise', 'mow',
    ];
    const person = folk(
      { spear: 1, jar: 1, wood: 1, toy: 1, cutting: 1 },
      { wolfSkins: 1, activity: { targetId: 9, progress: 42, kind: 'build', pprogress: 0 } as Person['activity'] },
    );
    for (const heading of HEADINGS) {
      for (const anim of anims) {
        for (const ang of [0.35, 2.45]) {
          expect(() => drawBoth(anim, person, world, heading, ang, 0.7)).not.toThrow();
          expect(() => drawBoth(anim, folk(), world, heading, ang, 0)).not.toThrow();
        }
      }
    }
  });

  it('locks a spear, a stick and a sheaf to the hand joints', () => {
    const { handL, handR } = joints(1.1, 0.2, 2);
    const spear = drawBoth('guard', folk({ spear: 1 }), world, 1.1, 0.4, 0.2);
    expect(onAStroke([handR[0], handR[1]], spear)).toBe(true);
    const shoulder = drawBoth('stalk', folk({ spear: 1 }), world, 1.1, 2.45, 0.2);
    expect(onAStroke([handR[0], handR[1]], shoulder)).toBe(true);
    const stick = drawBoth('feedfire', folk({ wood: 1 }), world, 1.1, 0.2, 0.2);
    expect(onAStroke([handR[0], handR[1]], stick)).toBe(true);
    const lap = drawBoth('whittle', folk(), world, 1.1, 0.4, 0.5);
    expect(onAStroke([handL[0], handL[1]], lap)).toBe(true);
    const sheaf = drawBoth('reap', folk(), world, 1.1, 0, 0.6);
    const mid: [number, number] = [(handL[0] + handR[0]) / 2, (handL[1] + handR[1]) / 2];
    expect(onAStroke(mid, sheaf)).toBe(true);
    const raised = drawBoth(
      'raise',
      folk({}, { activity: { targetId: 9, progress: 0, kind: 'build', pprogress: 0 } as Person['activity'] }),
      world, 1.1, 0.8, 0.8,
    );
    expect(onAStroke([handL[0], handL[1]], raised)).toBe(true);
    expect(onAStroke([handR[0], handR[1]], raised)).toBe(true);
  });

  it('sits a toy and a caught fish on the hand, not a fixed screen offset above it', () => {
    const { handL, handR } = joints(0.7, 0.2, 2);
    const toy = drawBoth('play_toy', folk({ toy: 1 }), world, 0.7, 0.2, 0.4);
    const body = toy.find((call) => call.name === 'ellipse');
    expect(body).toBeDefined();
    expect(body!.args[0]).toBeCloseTo((handL[0] + handR[0]) / 2, 4);
    expect(body!.args[1]).toBeCloseTo((handL[1] + handR[1]) / 2, 4);

    const fish = drawBoth('fish_hand', folk(), world, 0.7, 0.2, 0.5);
    const placed = fish.find((call) => call.name === 'translate');
    expect(placed).toBeDefined();
    expect(placed!.args[0]).toBeCloseTo((handL[0] + handR[0]) / 2, 4);
    expect(placed!.args[1]).toBeCloseTo((handL[1] + handR[1]) / 2, 4);

    const cast = drawBoth('fish_cast', folk(), world, 0.7, -0.4, 0.5);
    const atLeft = cast.find((call) => call.name === 'translate');
    expect(atLeft).toBeDefined();
    expect(atLeft!.args[0]).toBeCloseTo(handL[0], 4);
    expect(atLeft!.args[1]).toBeCloseTo(handL[1], 4);
  });

  it('keeps picked fruit and berries inside the fist', () => {
    const { handR } = joints(0.4, 0.2, 2);
    for (const anim of ['pick_bush', 'pick_tree'] as const) {
      const arcs = drawBoth(anim, folk(), world, 0.4, 0.2, 0.7).filter((call) => call.name === 'arc');
      expect(arcs.length).toBeGreaterThan(0);
      for (const arc of arcs) {
        const reach = Math.hypot(arc.args[0] - handR[0], arc.args[1] - handR[1]) + arc.args[2];
        expect(reach).toBeLessThanOrEqual(1.55);
      }
    }
  });
});

describe('shoulder loads and palm items', () => {
  const body = staturePx(1, 1);

  function shoulders(heading: number) {
    const { fx, fy, lx, ly } = basis(heading);
    const shL = projectJoint(0, 0, fx, fy, lx, ly, 0, 0.1, 20, 1);
    const shR = projectJoint(0, 0, fx, fy, lx, ly, 0, -0.1, 20, 1);
    return { fx, fy, shL, shR };
  }

  it('rests a shoulder load on the joint, shallow, and not down across the waist', () => {
    for (const heading of HEADINGS) {
      const { fx, fy, shL, shR } = shoulders(heading);
      const { dirx, diry } = screenForward(fx, fy);
      const beam = shoulderBeam(shR, shR[0] - shL[0], shR[1] - shL[1], dirx, diry, body);
      expect(beam.slopeDeg).toBeGreaterThanOrEqual(10);
      expect(beam.slopeDeg).toBeLessThanOrEqual(20);
      expect(beam.slopeDeg).toBeCloseTo(15, 5);
      expect(beam.length).toBeGreaterThanOrEqual(0.85 * body);
      expect(beam.length).toBeLessThanOrEqual(body);
      expect((beam.butt[0] + beam.tip[0]) / 2).toBeCloseTo(shR[0], 4);
      expect((beam.butt[1] + beam.tip[1]) / 2).toBeCloseTo(shR[1], 4);
      const vx = beam.tip[0] - beam.butt[0];
      const vy = beam.tip[1] - beam.butt[1];
      const along = vx * vx + vy * vy;
      const gripT = ((beam.grip[0] - beam.butt[0]) * vx + (beam.grip[1] - beam.butt[1]) * vy) / along;
      expect(gripT).toBeCloseTo(2 / 3, 5);
      const waist = 0.2 * body;
      expect(Math.abs(beam.butt[1] - shR[1])).toBeLessThan(waist);
      expect(Math.abs(beam.tip[1] - shR[1])).toBeLessThan(waist);
      const rear = (x: number, y: number) => -((x - shR[0]) * dirx + (y - shR[1]) * diry);
      expect(rear(beam.butt[0], beam.butt[1])).toBeLessThanOrEqual(beam.length / 2 + 1e-6);
      expect(rear(beam.tip[0], beam.tip[1])).toBeLessThanOrEqual(beam.length / 2 + 1e-6);
      expect(Math.hypot(beam.butt[0] - shR[0], beam.butt[1] - shR[1])).toBeCloseTo(beam.length / 2, 4);
    }
  });

  it('keeps a tucked secondary load shorter than the shoulder beam', () => {
    const { fx, fy, shL, shR } = shoulders(0.2);
    const { dirx, diry } = screenForward(fx, fy);
    const full = shoulderBeam(shR, shR[0] - shL[0], shR[1] - shL[1], dirx, diry, body);
    const tucked = shoulderBeam(shR, shR[0] - shL[0], shR[1] - shL[1], dirx, diry, body, 0.36);
    expect(tucked.length).toBeLessThan(full.length * 0.5);
    expect(tucked.slopeDeg).toBeCloseTo(full.slopeDeg, 5);
  });

  it('centres a small cluster in the palm and hangs a vessel from the fist', () => {
    const hand: [number, number] = [40, 80];
    const adult = palmCluster(hand, 3, 1, false);
    const child = palmCluster(hand, 3, 0.7, true);
    expect(child[0].r).toBeLessThan(adult[0].r);
    for (const dot of [...adult, ...child]) {
      const sc = dot === child[0] || child.includes(dot) ? 0.7 : 1;
      expect(Math.hypot(dot.x - hand[0], dot.y - hand[1]) + dot.r).toBeLessThanOrEqual(1.55 * sc);
    }
    const one = palmCluster(hand, 1, 1, false)[0];
    expect(one.x).toBe(hand[0]);
    expect(one.y).toBe(hand[1]);

    const vessel = hungVessel(hand, 1, false);
    expect(vessel.x).toBe(hand[0]);
    expect(vessel.y - vessel.ry).toBeCloseTo(hand[1], 5);
    expect(vessel.y).toBeGreaterThan(hand[1]);
    const small = hungVessel(hand, 0.7, true);
    expect(small.rx).toBeLessThan(vessel.rx);
    expect(small.x).toBe(hand[0]);
  });

  it('puts the back sling on the spine and behind the chest when facing the viewer', () => {
    const spine: [number, number] = [10, 20];
    const side: [number, number] = [16, 21];
    const sling = backSlingPoint(spine, side, 0, 1);
    expect(Math.hypot(sling[0] - spine[0], sling[1] - spine[1])).toBeLessThan(6);
    expect(backSlingDepth(8, 8.4, true)).toBeLessThan(8);
    expect(backSlingDepth(8, 7.2, true)).toBeLessThan(8);
    expect(backSlingDepth(8, 8.4, false)).toBeGreaterThan(8);
    expect(backSlingDepth(8, 7.2, false)).toBeGreaterThan(8);
  });
});
