// Where a held thing sits in the hand. Presentation only: the rig is already posed, including lean and turn.
import { R } from './rig';
import type { Rig } from './rig';

export type V3 = readonly [number, number, number];
/** A screen point. A joint may also carry depth; the grip uses only x and y. */
export type ScreenPt = readonly [number, number, ...number[]];

/** The same isometric joint the character draw uses, so a test and the picture share one projection. */
export function projectJoint(
  originX: number, originY: number, fx: number, fy: number, lx: number, ly: number,
  u: number, v: number, z: number, sc: number,
): [number, number, number] {
  const wx = originX + fx * u * sc + lx * v * sc;
  const wy = originY + fy * u * sc + ly * v * sc;
  return [(wx - wy) * 32, (wx + wy) * 16 - z * sc, wx + wy];
}

export function screenForward(fx: number, fy: number): { dirx: number; diry: number } {
  const fxS = (fx - fy) * 32;
  const fyS = (fx + fy) * 16;
  const flen = Math.hypot(fxS, fyS) || 1;
  return { dirx: fxS / flen, diry: fyS / flen };
}

export interface Shaft {
  butt: [number, number];
  tip: [number, number];
  ux: number;
  uy: number;
  /** 0 at the butt, 1 at the tip. The hand is here, not at the middle, unless the two lengths match. */
  gripT: number;
}

/**
 * A shaft whose grip is the hand. `back` runs from the hand toward the butt, `forward` from the hand to the tip.
 * The direction is the animation's tool angle, pulled toward the forearm so a swing follows the arm.
 */
export function grippedShaft(
  hand: ScreenPt,
  elbow: ScreenPt,
  dirx: number,
  diry: number,
  toolAngle: number,
  back: number,
  forward: number,
): Shaft {
  const ax = dirx * Math.cos(toolAngle);
  const ay = diry * Math.cos(toolAngle) - Math.sin(toolAngle);
  const al = Math.hypot(ax, ay) || 1;
  let dx = ax / al;
  let dy = ay / al;
  const ex = hand[0] - elbow[0];
  const ey = hand[1] - elbow[1];
  const el = Math.hypot(ex, ey) || 1;
  const follow = toolAngle > 1.5 ? 0.2 : 0.55;
  dx = dx * (1 - follow) + (ex / el) * follow;
  dy = dy * (1 - follow) + (ey / el) * follow;
  const dl = Math.hypot(dx, dy) || 1;
  dx /= dl;
  dy /= dl;
  const span = back + forward || 1;
  return {
    butt: [hand[0] - dx * back, hand[1] - dy * back],
    tip: [hand[0] + dx * forward, hand[1] + dy * forward],
    ux: dx,
    uy: dy,
    gripT: back / span,
  };
}

/** How far the point sits off the shaft line. Zero when the grip is on the hand. */
export function distanceToShaft(point: ScreenPt, shaft: Shaft): number {
  const vx = shaft.tip[0] - shaft.butt[0];
  const vy = shaft.tip[1] - shaft.butt[1];
  const len2 = vx * vx + vy * vy || 1;
  const t = ((point[0] - shaft.butt[0]) * vx + (point[1] - shaft.butt[1]) * vy) / len2;
  const px = shaft.butt[0] + vx * t;
  const py = shaft.butt[1] + vy * t;
  return Math.hypot(point[0] - px, point[1] - py);
}

/** A head whose centre is the tip (the end past the grip), with its long axis across the shaft. */
export function headQuad(
  tip: ScreenPt, ux: number, uy: number, halfAlong: number, halfAcross: number,
): [number, number][] {
  const px = -uy;
  const py = ux;
  const cx = tip[0];
  const cy = tip[1];
  return [
    [cx - ux * halfAlong + px * halfAcross, cy - uy * halfAlong + py * halfAcross],
    [cx + ux * halfAlong + px * halfAcross, cy + uy * halfAlong + py * halfAcross],
    [cx + ux * halfAlong - px * halfAcross, cy + uy * halfAlong - py * halfAcross],
    [cx - ux * halfAlong - px * halfAcross, cy - uy * halfAlong - py * halfAcross],
  ];
}

export function tracePoly(ctx: CanvasRenderingContext2D, pts: readonly (readonly [number, number])[]): void {
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath();
}

/** Handle through both hands, blade running forward from the middle. */
export function twoHandShaft(
  handL: ScreenPt,
  handR: ScreenPt,
  dirx: number,
  diry: number,
  blade: number,
): { h0: [number, number]; h1: [number, number]; tip: [number, number]; mx: number; my: number } {
  let dx = handR[0] - handL[0];
  let dy = handR[1] - handL[1];
  const span = Math.hypot(dx, dy);
  if (span < 1) { dx = -diry; dy = dirx; }
  else { dx /= span; dy /= span; }
  const h0: [number, number] = [handL[0] - dx * 3, handL[1] - dy * 3];
  const h1: [number, number] = [handR[0] + dx * 3, handR[1] + dy * 3];
  const mx = (handL[0] + handR[0]) / 2;
  const my = (handL[1] + handR[1]) / 2;
  return { h0, h1, tip: [mx + dirx * blade, my + diry * blade], mx, my };
}

/** Basket or bundle centred between the hands, so each hand lands on a side. */
export function cradleBox(handL: ScreenPt, handR: ScreenPt): {
  cx: number; cy: number; ux: number; uy: number; halfW: number;
} {
  const cx = (handL[0] + handR[0]) / 2;
  const cy = (handL[1] + handR[1]) / 2;
  let dx = handR[0] - handL[0];
  let dy = handR[1] - handL[1];
  const span = Math.hypot(dx, dy) || 1;
  dx /= span;
  dy /= span;
  return { cx, cy, ux: dx, uy: dy, halfW: span / 2 };
}

export type HoldLayer = 'farArm' | 'farProp' | 'body' | 'nearArm' | 'nearProp' | 'frontCarry' | 'frontHand';

const BAND: Record<HoldLayer, number> = {
  farArm: -0.06,
  farProp: -0.03,
  body: 0,
  nearArm: 0.03,
  nearProp: 0.055,
  frontCarry: 0.045,
  frontHand: 0.07,
};

/** Draw order around the torso: far arm, far prop, body, near arm, then the near prop or a front carry, then the hands. */
export function layerDepth(bodyD: number, layer: HoldLayer): number {
  return bodyD + BAND[layer];
}

export interface Hold {
  hlu: number; hru: number; hlv: number; hrv: number; hlz: number; hrz: number; elb: number;
}

/** Both arms in front, hands apart on the rim of a basket or bundle. */
export const CRADLE: Hold = { hlu: 0.17, hru: 0.17, hlv: 0.13, hrv: -0.13, hlz: 11.2, hrz: 11.2, elb: 0.07 };
/** The free hand up on a load carried across the shoulder, at the front third of that load. */
export const SHOULDER_HAND: Hold = { hlu: 0, hru: 0.06, hlv: 0, hrv: -0.14, hlz: 0, hrz: 19.6, elb: 0.05 };

/** Full figure, feet to the top of the head, in screen pixels. Head is the rig's head scale. */
export function staturePx(sc: number, head = 1): number {
  return (20.6 + (5.3 + 5.1) * head) * sc;
}

/** How far a line sits off the horizontal, in degrees. 0 is level, 90 is straight down the screen. */
export function lineSlopeDeg(a: ScreenPt, b: ScreenPt): number {
  return Math.atan2(Math.abs(b[1] - a[1]), Math.abs(b[0] - a[0])) * (180 / Math.PI);
}

export interface ShoulderBeam {
  butt: [number, number];
  tip: [number, number];
  /** Front third: the carrying hand closes here, not at the hip and not at the tip. */
  grip: [number, number];
  ux: number;
  uy: number;
  length: number;
  slopeDeg: number;
}

const SHOULDER_PITCH_DEG = 15;
const SHOULDER_LENGTH_SCALE = 0.92;

/**
 * A log, plank bundle or beam centered on the shoulder joint.
 * The slope is a fixed shallow pitch, so a lowered arm or a turn toward someone cannot drag it across the waist.
 * `across` is the screen run from the other shoulder to this one. `forward` is the body's facing on screen.
 */
export function shoulderBeam(
  shoulder: ScreenPt,
  acrossX: number,
  acrossY: number,
  forwardX: number,
  forwardY: number,
  bodyHeight: number,
  lengthScale = SHOULDER_LENGTH_SCALE,
): ShoulderBeam {
  const pitch = SHOULDER_PITCH_DEG * Math.PI / 180;
  let ax = acrossX;
  let ay = acrossY;
  if (Math.hypot(ax, ay) < 0.5) {
    ax = forwardX >= 0 ? 1 : -1;
    ay = 0;
  }
  if (ax * forwardX + ay * forwardY < 0) {
    ax = -ax;
    ay = -ay;
  }
  const sign = ax === 0 ? (forwardX >= 0 ? 1 : -1) : Math.sign(ax);
  const ux = sign * Math.cos(pitch);
  const uy = Math.sin(pitch);
  const length = bodyHeight * lengthScale;
  const half = length / 2;
  const tip: [number, number] = [shoulder[0] + ux * half, shoulder[1] + uy * half];
  const butt: [number, number] = [shoulder[0] - ux * half, shoulder[1] - uy * half];
  const back = length / 3;
  const grip: [number, number] = [tip[0] - ux * back, tip[1] - uy * back];
  return { butt, tip, grip, ux, uy, length, slopeDeg: lineSlopeDeg(butt, tip) };
}

/**
 * The same shoulder beam, shifted back along the facing so it rests behind the head
 * when the chest points at the viewer. Slope, length and which end is the grip stay.
 */
export function shoulderBeamBehindHead(beam: ShoulderBeam, forwardX: number, forwardY: number): ShoulderBeam {
  const back = 7;
  const ox = -forwardX * back;
  const oy = -forwardY * back;
  const shift = (p: [number, number]): [number, number] => [p[0] + ox, p[1] + oy];
  return { ...beam, butt: shift(beam.butt), tip: shift(beam.tip), grip: shift(beam.grip) };
}

/**
 * A log on the ground beside the body, along the way they face and a step to one side.
 * It stays on the ground plane, so a seat or a sleep cannot draw it across the neck.
 * `side` is +1 or -1. `fx, fy` and `lx, ly` are the same facing basis the figure uses.
 */
export function groundWoodBeam(
  feet: ScreenPt, fx: number, fy: number, lx: number, ly: number, side: number,
): ShoulderBeam {
  const dir = side >= 0 ? 1 : -1;
  const along = 0.42;
  const lateral = dir * 0.48;
  const z = 0.35;
  const at = (u: number, v: number): [number, number] => {
    const wx = fx * u + lx * v;
    const wy = fy * u + ly * v;
    return [feet[0] + (wx - wy) * 32, feet[1] + (wx + wy) * 16 - z];
  };
  const butt = at(-along, lateral);
  const tip = at(along, lateral);
  const dx = tip[0] - butt[0];
  const dy = tip[1] - butt[1];
  const length = Math.hypot(dx, dy) || 1;
  return {
    butt, tip, grip: [(butt[0] + tip[0]) / 2, (butt[1] + tip[1]) / 2],
    ux: dx / length, uy: dy / length, length, slopeDeg: lineSlopeDeg(butt, tip),
  };
}

/** Berries and other small things, centered in the fist. Nothing sits past the fingertips. */
export function palmCluster(
  hand: ScreenPt, count: number, sc: number, child: boolean,
): { x: number; y: number; r: number }[] {
  const fit = (child ? 0.7 : 1) * sc;
  const r = 0.78 * fit;
  const n = Math.max(1, Math.min(count, 4));
  const spread = n === 1 ? 0 : 0.32 * fit;
  const out: { x: number; y: number; r: number }[] = [];
  for (let i = 0; i < n; i++) {
    const ang = -Math.PI / 2 + (i - (n - 1) / 2) * 0.7;
    out.push({
      x: hand[0] + Math.cos(ang) * spread,
      y: hand[1] + Math.sin(ang) * spread * 0.65,
      r,
    });
  }
  return out;
}

/** A skin or jug whose neck is inside the fist and whose body hangs straight down. */
export function hungVessel(hand: ScreenPt, sc: number, child: boolean): { x: number; y: number; rx: number; ry: number } {
  const fit = (child ? 0.75 : 1) * sc;
  const rx = 1.25 * fit;
  const ry = 1.9 * fit;
  return { x: hand[0], y: hand[1] + ry, rx, ry };
}

/** A point on the upper back, a few pixels toward the shoulder blade and a hair behind the chest. */
export function backSlingPoint(spine: ScreenPt, side: ScreenPt, forwardX: number, forwardY: number): [number, number] {
  const sx = side[0] - spine[0];
  const sy = side[1] - spine[1];
  const sl = Math.hypot(sx, sy) || 1;
  return [
    spine[0] + (sx / sl) * 3.2 - forwardX * 1.6,
    spine[1] + (sy / sl) * 3.2 - forwardY * 1.6,
  ];
}

/** Behind the torso when the chest faces the viewer, on the back when it faces away. */
export function backSlingDepth(bodyD: number, spineD: number, facingViewer: boolean): number {
  return facingViewer ? Math.min(spineD, bodyD) - 0.05 : Math.max(spineD, bodyD) + 0.05;
}

export type HeldLoad =
  | 'wood' | 'planks' | 'handles'
  | 'crate' | 'bricks' | 'clay' | 'bread' | 'basket'
  | 'jar' | 'jug' | 'food' | 'sack' | 'iron' | 'tool';

export type StowedLoad = 'jug' | 'sack' | 'iron' | 'tool';

export interface CarryPick {
  /** The one load in the hands, on the shoulder, or on the head. */
  held: HeldLoad | null;
  /** At most one more, on the opposite hip or the back. Never a second shoulder or chest load. */
  stowed: StowedLoad | null;
}

export type CarryAnchor = 'shoulder' | 'chest' | 'head' | 'hand' | 'hip' | 'back';

function countOf(inv: Partial<Record<string, number>>, key: string): number {
  const v = inv[key];
  return typeof v === 'number' && v > 0 ? v : 0;
}

/**
 * Picture policy only. What a person holds is Person.inv. Nothing in the simulation or the inspector reads this.
 * One primary held load, then at most one stowed item on the other side.
 * Planks, a crate, and a jug never share the shoulder or the chest.
 */
export function carryLayout(inv: Partial<Record<string, number>>): CarryPick {
  const wood = countOf(inv, 'wood');
  const planks = countOf(inv, 'planks');
  const handles = countOf(inv, 'handles');
  const crate = countOf(inv, 'crate');
  const bricks = countOf(inv, 'bricks');
  const clay = countOf(inv, 'clay');
  const bread = countOf(inv, 'bread');
  const basket = countOf(inv, 'basket');
  const jar = countOf(inv, 'jar');
  const water = countOf(inv, 'water');
  const food = countOf(inv, 'berries') + countOf(inv, 'fruit') + countOf(inv, 'fish') + countOf(inv, 'grain') + (basket > 0 ? 0 : bread);
  const sack = countOf(inv, 'stone') + countOf(inv, 'ore') + countOf(inv, 'charcoal') + countOf(inv, 'flour') + countOf(inv, 'offcuts');
  const iron = countOf(inv, 'iron');
  const tool = countOf(inv, 'axe') + countOf(inv, 'pick') + countOf(inv, 'hoe') + countOf(inv, 'saw') + countOf(inv, 'hammer');

  let held: HeldLoad | null = null;
  if (wood > 0) held = 'wood';
  else if (planks > 0) held = 'planks';
  else if (handles > 0) held = 'handles';
  else if (crate > 0) held = 'crate';
  else if (bricks > 0) held = 'bricks';
  else if (clay > 0) held = 'clay';
  else if (basket > 0) held = 'basket';
  else if (bread > 0) held = 'bread';
  else if (jar > 0 && water > 0) held = 'jar';
  else if (jar > 0 || water > 0) held = 'jug';
  else if (food > 0) held = 'food';
  else if (sack > 0) held = 'sack';
  else if (iron > 0) held = 'iron';
  else if (tool > 0) held = 'tool';

  const jugFree = (jar > 0 || water > 0) && held !== 'jar' && held !== 'jug';
  const sackFree = sack > 0 && held !== 'sack';
  const ironFree = iron > 0 && held !== 'iron';
  const toolFree = tool > 0 && held !== 'tool';
  // A stowed item has to sit on a different part of the body from the load already in hand.
  const canStow = (slot: StowedLoad): boolean => {
    const heldAt = carryAnchor(held);
    const stowAt = carryAnchor(slot);
    return heldAt !== null && stowAt !== null && heldAt !== stowAt;
  };
  let stowed: StowedLoad | null = null;
  if (jugFree && canStow('jug')) stowed = 'jug';
  else if (sackFree && canStow('sack')) stowed = 'sack';
  else if (ironFree && canStow('iron')) stowed = 'iron';
  else if (toolFree && canStow('tool')) stowed = 'tool';
  return { held, stowed };
}

/** Where that load is drawn. Shoulder and chest never share an anchor with hip or back. */
export function carryAnchor(load: HeldLoad | StowedLoad | null): CarryAnchor | null {
  if (load === 'wood' || load === 'planks' || load === 'handles') return 'shoulder';
  if (load === 'crate' || load === 'bricks' || load === 'clay' || load === 'bread' || load === 'basket') return 'chest';
  if (load === 'jar') return 'head';
  if (load === 'food') return 'hand';
  if (load === 'jug') return 'hip';
  if (load === 'sack' || load === 'iron' || load === 'tool') return 'back';
  return null;
}

export function blendHold(rig: Rig, hold: Hold, k: number, rightOnly = false): void {
  if (!rightOnly) {
    rig[R.HLU] += (hold.hlu - rig[R.HLU]) * k;
    rig[R.HLV] += (hold.hlv - rig[R.HLV]) * k;
    rig[R.HLZ] += (hold.hlz - rig[R.HLZ]) * k;
  }
  rig[R.HRU] += (hold.hru - rig[R.HRU]) * k;
  rig[R.HRV] += (hold.hrv - rig[R.HRV]) * k;
  rig[R.HRZ] += (hold.hrz - rig[R.HRZ]) * k;
  rig[R.ELB] = Math.max(rig[R.ELB], hold.elb * k);
}
