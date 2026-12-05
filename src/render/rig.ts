// The tiny rig people are drawn from (hips, shoulders, head, hands, feet), shared by the pose code in characters.ts and the
// richer animations in anim_rig.ts. Presentation only: nothing here is read by the simulation.
import type { Person } from '../sim/types';

export const R = {
  LEAN: 0, // shoulders forward of hips (tiles)
  CROUCH: 1, // hips lowered (px)
  BOB: 2, // vertical bounce (px)
  HEAD_U: 3, // head forward (tiles)
  HEAD_Z: 4, // head height change (px)
  HLU: 5, HLV: 6, HLZ: 7, // left hand
  HRU: 8, HRV: 9, HRZ: 10, // right hand
  FLU: 11, FLV: 12, FLL: 13, // left foot (lift = height off the ground, px)
  FRU: 14, FRV: 15, FRL: 16, // right foot
  LIE: 17, // 0 standing .. 1 lying down
  SIT: 18, // 0 .. 1 seated
  MOUTH: 19,
  EYES: 20, // 1 open, 0 closed
  TOOL: 21, // tool angle (radians, 0 = pointing forward, +up)
  KNEEL: 22, // 0.5 = the right knee on the ground, 1 = both
  PH: 23, // 0..1 phase of the work cycle (for props that move with it)
  SPIN: 24, // the body turned from its heading (radians): a dancer's turn, a child dodging
  KNZ: 25, // knees raised (px): knees drawn up when seated
  ELB: 26, // elbows pushed out sideways (tiles): hands on hips, hands to the face
  N: 27,
} as const;

export type Rig = Float32Array;

export const newRig = (): Rig => new Float32Array(R.N);

export const ease = (t: number): number => t * t * (3 - 2 * t);

/** How long a pose change takes to settle. First sight and a camera cut skip it. */
export const POSE_BLEND_S = 0.19;

/** 0 at the old pose, 1 at the new one. A cut is already finished. */
export function poseBlendAmount(elapsed: number, cut: boolean): number {
  if (cut) return 1;
  if (!(elapsed > 0)) return 0;
  if (elapsed >= POSE_BLEND_S) return 1;
  return ease(elapsed / POSE_BLEND_S);
}

/** Joint channels, same weight on every one, so a mid-blend is neither pose. */
export function blendPose(from: Rig, to: Rig, amount: number, out: Rig): void {
  const t = amount < 0 ? 0 : amount > 1 ? 1 : amount;
  for (let i = 0; i < R.N; i++) out[i] = from[i] + (to[i] - from[i]) * t;
}

/**
 * A hand held level with the shoulder on a long reach is a straight plank.
 * Drop the hand and bend the elbow. A hanging arm, a short reach, and an elbow that is already bent stay put.
 */
export function naturalArm(handZ: number, shoulderZ: number, reach: number, elbow: number): { z: number; elbow: number } {
  if (reach > 0.2 && Math.abs(handZ - shoulderZ) < 3.4 && elbow < 0.08) {
    return { z: handZ - 6.5, elbow: Math.max(elbow, 0.07) };
  }
  return { z: handZ, elbow };
}

/** Shoulder height of the standing rig, before the figure scale. */
const SOFT_SHOULDER_Z = 20.6;

/** Idle, point, and work holds: replace a stiff horizontal reach with a dropped shoulder and a bent elbow. */
export function softenStiffArms(r: Rig): void {
  if (r[R.LIE] > 0.5) return;
  const shoulder = SOFT_SHOULDER_Z - r[R.CROUCH] * 0.7;
  const left = naturalArm(r[R.HLZ], shoulder, Math.hypot(r[R.HLU], r[R.HLV]), r[R.ELB]);
  const right = naturalArm(r[R.HRZ], shoulder, Math.hypot(r[R.HRU], r[R.HRV]), r[R.ELB]);
  r[R.HLZ] = left.z;
  r[R.HRZ] = right.z;
  r[R.ELB] = Math.max(r[R.ELB], left.elbow, right.elbow);
}

/**
 * Asleep on one side: knees drawn up, feet tucked back, the chest rising with `breath` (−1..1).
 * The old lie left the knee on the foot, a straight plank.
 */
export function curledSleep(breath: number): {
  hipZ: number; chestZ: number; headZ: number;
  kneeZ: number; footZ: number; kneeU: number; footU: number; side: number;
} {
  const b = Math.max(-1, Math.min(1, breath));
  return {
    hipZ: 3.15 + b * 0.12,
    chestZ: 4.55 + b * 0.85,
    headZ: 5.35 + b * 0.35,
    kneeZ: 8.6 + b * 0.15,
    footZ: 2.05,
    kneeU: 0.02,
    footU: -0.05,
    side: 0.07,
  };
}

export function setBase(r: Rig): void {
  r.fill(0);
  r[R.HLV] = 0.115;
  r[R.HRV] = -0.115;
  r[R.HLZ] = 11;
  r[R.HRZ] = 11;
  r[R.FLV] = 0.07;
  r[R.FRV] = -0.07;
  r[R.EYES] = 1;
}

/** activity progress 0..1 within the current repeated cycle, smoothly interpolated between ticks */
export function cycleOf(p: Person, alphaT: number, cycleTicks: number): number {
  const a = p.activity;
  if (!a) return 0;
  let prog = a.progress;
  if (a.progress >= a.pprogress) prog = a.pprogress + (a.progress - a.pprogress) * alphaT;
  return ((prog / cycleTicks) % 1 + 1) % 1;
}

export interface PoseCtx {
  t: number;
  alphaT: number;
  walk: number; // 0..1 walk-cycle phase
  p: Person;
  speaking: boolean;
  stage: string;
  /** distance covered since the last frame (tiles) */
  moved: number;
  /** an elder (walking (G): the walks of anim_rig.ts take a shorter, more careful step) */
  elder?: boolean;
}

/**
 * Tiles of fore-aft offset, in the same pixels the mesh recovers from the isometric joints.
 * One tile of `u` becomes 32√2 px of ground, while hip height stays in raw px, so a 0.3-tile
 * stride is longer than the leg. The knee used to be the screen midpoint of that over-reach.
 */
const TILE_TO_PX = 32 * Math.SQRT2;

export interface LegRequest {
  /** hip and foot in rig space: u/v in tiles, z in px, before the figure scale in projectPose */
  hipU: number;
  hipV: number;
  hipZ: number;
  footU: number;
  footV: number;
  footZ: number;
  /** straight-leg hip height in px (10.2 × body leg). Crouch and bob stay in hipZ. */
  standHip: number;
  /** 0 standing, 1 this knee on the ground */
  kneel?: number;
  /** 0 standing, 1 seated */
  sit?: number;
  /** seated knees drawn up (px) */
  knz?: number;
  /**
   * Uniform scale. The renderer leaves this at 1 and lets the projection scale the finished
   * joints; tests pass the Stage 1 height range to prove the angles do not change.
   */
  scale?: number;
}

export interface LegPose {
  footU: number;
  footV: number;
  footZ: number;
  kneeU: number;
  kneeV: number;
  kneeZ: number;
  /** hip, knee, foot in the mesh's px frame at `scale` */
  hip: readonly [number, number, number];
  knee: readonly [number, number, number];
  foot: readonly [number, number, number];
  /** angle inside the joint, degrees. 180 is straight. */
  interior: number;
  thigh: number;
  shin: number;
  bone: number;
}

function deg(rad: number): number {
  return rad * 180 / Math.PI;
}

function boneReach(bone: number, interiorDeg: number): number {
  const c = Math.cos(interiorDeg * Math.PI / 180);
  return bone * Math.sqrt(2 * (1 - c));
}

function reachFoot(
  hx: number, hy: number, hz: number,
  fx: number, fy: number, fz: number,
  maxD: number, minD: number,
): { fx: number; fy: number; fz: number } {
  let dx = fx - hx;
  let dy = fy - hy;
  let dz = fz - hz;
  let dist = Math.hypot(dx, dy, dz);
  if (dist > maxD && dist > 0) {
    const s = maxD / dist;
    fx = hx + dx * s;
    fy = hy + dy * s;
    fz = hz + dz * s;
    dx = fx - hx;
    dy = fy - hy;
    dz = fz - hz;
    dist = maxD;
  }
  // A foot too close to the hip folds the knee into a kink. Drop a high lift first, then
  // ease the foot outward, and never push it through the ground.
  if (minD > 0 && dist < minD) {
    const dropped = Math.max(0, hz - minD);
    if (fz > dropped) fz = dropped;
    dx = fx - hx;
    dy = fy - hy;
    dz = fz - hz;
    dist = Math.hypot(dx, dy, dz);
    if (dist < minD) {
      const need = Math.sqrt(Math.max(0, minD * minD - dz * dz));
      const horiz = Math.hypot(dx, dy);
      if (horiz < 1e-4) dx = need;
      else {
        const s = need / horiz;
        dx *= s;
        dy *= s;
      }
      fx = hx + dx;
      fy = hy + dy;
    }
  }
  return { fx, fy, fz: Math.max(0, fz) };
}

/**
 * Knee on the ground when the hip is low enough to reach it. The shin lies back along the
 * ground, or swings out to the side when a straight-back shin would fold the joint past 70°.
 */
function foldLeg(hx: number, hy: number, hz: number, bone: number, ground: number): {
  fx: number; fy: number; fz: number; kx: number; ky: number; kz: number;
} {
  let drop = hz - ground;
  let kz = ground;
  if (drop > bone * 0.98) {
    drop = bone * 0.98;
    kz = hz - drop;
  } else if (drop < 0.25) {
    drop = Math.min(bone * 0.5, 0.25);
    kz = Math.max(0, hz - drop);
  }
  const fwd = Math.sqrt(Math.max(0.01, bone * bone - Math.min(drop * drop, bone * bone)));
  const kx = hx + fwd;
  const fz = Math.min(kz, ground * 0.55);
  const sz = fz - kz;
  const room = Math.sqrt(Math.max(0, bone * bone - sz * sz));
  const backFor70 = Math.cos(70 * Math.PI / 180) * bone * bone / Math.max(fwd, 0.15);
  const back = Math.min(room, Math.max(0.2, backFor70));
  const lateral = Math.sqrt(Math.max(0, room * room - back * back));
  const side = hy >= 0 ? 1 : -1;
  return { fx: kx - back, fy: hy + side * lateral, fz, kx, ky: hy, kz };
}

function solveKnee(
  hx: number, hy: number, hz: number,
  fx: number, fy: number, fz: number,
  bone: number,
  pole: { x: number; y: number; z: number },
): { kx: number; ky: number; kz: number; fx: number; fy: number; fz: number } {
  let dx = fx - hx;
  let dy = fy - hy;
  let dz = fz - hz;
  let dist = Math.hypot(dx, dy, dz);
  const maxD = bone * 2 * 0.998;
  const minD = bone * 0.12;
  if (dist < 1e-4) {
    dx = minD;
    dy = 0;
    dz = 0;
    dist = minD;
  } else if (dist > maxD) {
    const s = maxD / dist;
    dx *= s;
    dy *= s;
    dz *= s;
    dist = maxD;
  } else if (dist < minD) {
    const s = minD / dist;
    dx *= s;
    dy *= s;
    dz *= s;
    dist = minD;
  }
  fx = hx + dx;
  fy = hy + dy;
  fz = Math.max(0, hz + dz);
  const ax = dx / dist;
  const ay = dy / dist;
  const az = dz / dist;
  const along = dist * 0.5;
  const bend = Math.sqrt(Math.max(0, bone * bone - along * along));
  let px = pole.x - (pole.x * ax + pole.y * ay + pole.z * az) * ax;
  let py = pole.y - (pole.x * ax + pole.y * ay + pole.z * az) * ay;
  let pz = pole.z - (pole.x * ax + pole.y * ay + pole.z * az) * az;
  let pl = Math.hypot(px, py, pz);
  if (pl < 1e-4) {
    px = 1;
    py = 0;
    pz = 0;
    pl = 1;
  }
  return {
    kx: hx + ax * along + (px / pl) * bend,
    ky: hy + ay * along + (py / pl) * bend,
    kz: hz + az * along + (pz / pl) * bend,
    fx, fy, fz,
  };
}

function interiorOf(
  hx: number, hy: number, hz: number,
  kx: number, ky: number, kz: number,
  fx: number, fy: number, fz: number,
): number {
  const ax = hx - kx;
  const ay = hy - ky;
  const az = hz - kz;
  const bx = fx - kx;
  const by = fy - ky;
  const bz = fz - kz;
  const la = Math.hypot(ax, ay, az) || 1;
  const lb = Math.hypot(bx, by, bz) || 1;
  const cos = Math.min(1, Math.max(-1, (ax * bx + ay * by + az * bz) / (la * lb)));
  return deg(Math.acos(cos));
}

/**
 * Two-bone leg. Walking feet are pulled inside a 110°–175° knee so a long stride cannot
 * lock or kink. A kneel puts that knee and its foot on the ground, shin back along it.
 * The bend is forward and up, never behind the calf.
 */
export function placeLeg(req: LegRequest): LegPose {
  const sc = req.scale !== undefined && req.scale > 0 ? req.scale : 1;
  const to = TILE_TO_PX * sc;
  const bone = Math.max(3.2 * sc, Math.max(req.standHip, req.hipZ) * 0.51 * sc);
  const hx = req.hipU * to;
  const hy = req.hipV * to;
  const hz = req.hipZ * sc;
  const kneel = Math.min(1, Math.max(0, req.kneel ?? 0));
  const sit = Math.min(1, Math.max(0, req.sit ?? 0));
  const knz = Math.max(0, req.knz ?? 0) * sc;
  const upright = kneel < 0.02 && sit < 0.4 && req.standHip - req.hipZ < 2.5;
  const maxD = boneReach(bone, 175);
  const minD = kneel > 0 ? 0 : boneReach(bone, upright ? 110 : 70);
  let foot = reachFoot(hx, hy, hz, req.footU * to, req.footV * to, Math.max(0, req.footZ) * sc, maxD, minD);
  // A seat pulls the feet in. Left at a stride, the two bones lock into a straight plank.
  if (sit > 0.45 && kneel < 0.2) {
    const want = bone * (1.15 - 0.25 * sit);
    const dx = foot.fx - hx;
    const dy = foot.fy - hy;
    const dz = foot.fz - hz;
    const dist = Math.hypot(dx, dy, dz) || 1;
    if (dist > want) {
      const s = want / dist;
      foot = { fx: hx + dx * s, fy: hy + dy * s, fz: Math.max(0, hz + dz * s) };
    }
  }
  const stridePole = { x: 0.42 * sc, y: 0, z: sc + knz + sit * 2 * sc };
  let pole = stridePole;
  if (kneel > 0) {
    const fold = foldLeg(hx, hy, hz, bone, 0.8 * sc);
    const w = kneel;
    foot = {
      fx: foot.fx * (1 - w) + fold.fx * w,
      fy: foot.fy * (1 - w) + fold.fy * w,
      fz: foot.fz * (1 - w) + fold.fz * w,
    };
    const mx = (hx + foot.fx) / 2;
    const my = (hy + foot.fy) / 2;
    const mz = (hz + foot.fz) / 2;
    pole = {
      x: stridePole.x * (1 - w) + (fold.kx - mx) * w,
      y: stridePole.y * (1 - w) + (fold.ky - my) * w,
      z: stridePole.z * (1 - w) + (fold.kz - mz) * w,
    };
  }
  const knee = solveKnee(hx, hy, hz, foot.fx, foot.fy, foot.fz, bone, pole);
  const thigh = Math.hypot(knee.kx - hx, knee.ky - hy, knee.kz - hz);
  const shin = Math.hypot(knee.fx - knee.kx, knee.fy - knee.ky, knee.fz - knee.kz);
  return {
    footU: knee.fx / to,
    footV: knee.fy / to,
    footZ: knee.fz / sc,
    kneeU: knee.kx / to,
    kneeV: knee.ky / to,
    kneeZ: knee.kz / sc,
    hip: [hx, hy, hz],
    knee: [knee.kx, knee.ky, knee.kz],
    foot: [knee.fx, knee.fy, knee.fz],
    interior: interiorOf(hx, hy, hz, knee.kx, knee.ky, knee.kz, knee.fx, knee.fy, knee.fz),
    thigh,
    shin,
    bone,
  };
}
