import { drawFarmAnimal } from './farm';
import { hasHabitation, indoorHome } from '../sim/habitation';
import {hasRods} from '../sim/fishing_rods';
import {toolFor} from '../sim/tools';
// People and wolves are drawn procedurally from a tiny rig (hips, shoulders, head, hands, feet) that is
// projected into isometric space. Animation phases come from simulation state (distance walked, progress
// through the current task), so they freeze when the world is paused and never affect the simulation.
import { angleDiff, clamp, smoothstep } from '../sim/util';
import { weightOf } from '../sim/economy';
import { winterDepth } from '../sim/hardship';
import { ageYears, carryCap, stageOf } from '../sim/people';
import { LITTLE_AGE } from '../sim/child_pace';
import { hashUnit } from '../sim/rng';
import type { Animal, Conversation, ItemKind, Person, PoseKind, World } from '../sim/types';
import { HAND_U, HAND_V, HAND_Z } from './carts';
import { orientedBox } from './iso3d';
import { HAIR, HOUSEHOLD_COLORS, PANTS, SHIRT, SKIN } from './palette';
import { attireOf, coldBreath, idleDelta, silhouetteOf } from './variety';
import { shade } from './sprites';
import { R, POSE_BLEND_S, blendPose, curledSleep, cycleOf, ease, newRig, placeLeg, poseBlendAmount, setBase, softenStiffArms } from './rig';
import type { PoseCtx, Rig } from './rig';
import { NO_CONDITION, animationOf, conditionOf, isPose, isQuiet } from './animation';
import type { AnimId, Condition } from './animation';
import { walkToolOf } from './animation'; // walking (G)
import { animRig, applyCondition } from './anim_rig';
import { drawAnimProps } from './anim_props';
import { WORK_TOOL_OF } from './anim_work'; // work (H)
import { FOOD_DOT, drawWorkProps } from './anim_work_props'; // work (H)
import { PersonMeshAtlas } from './person_mesh';
import { applySocialMotion } from './social_motion';
import { companyFace, handoverFace, postureOf } from './tells';
import type { HandoverFace } from './tells';
import { leanToBedPoint } from './building_models';
import { crowdPlaces, isRestingFigure } from './crowd';
import type { CrowdBody, FirePit, FireSlots } from './crowd';
import { CRADLE, SHOULDER_HAND, backSlingDepth, backSlingPoint, blendHold, carryLayout, cradleBox, grippedShaft, groundWoodBeam, headQuad, hungVessel, layerDepth, palmCluster, screenForward, shoulderBeam, shoulderBeamBehindHead, staturePx, tracePoly, twoHandShaft } from './grip';
import type { ShoulderBeam } from './grip';

type V3 = readonly [number, number, number];

interface RigState {
  x: number;
  y: number;
  phase: number;
  moved: number;
  /** the animation being shown (animation.ts): one of the simulation's poses, or a richer one chosen from the person's record */
  pose: AnimId;
  poseT0: number;
  from: Rig;
  cur: Rig;
  display: Rig;
  /** Extra turn toward a handover, eased over the pose blend. */
  turn: number;
  reach: number;
  turnT: number;
  handRole: 'give' | 'receive' | null;
  /** eased 0..1: arms full of bricks, clay or bread / a jar balanced on the head */
  carry: number;
  jar: number;
  carryT: number;
}

/** the tool kind drawn in the right hand for a pose: 1 axe / pick / hoe, 2 rod, 3 hammer, 4 saw, 5 spade, 6 sledge, 7 bread peel */
const TOOL_OF: Partial<Record<AnimId, number>> = { chop: 1, mine: 1, till: 1, fish: 2, build: 3, craft: 3, hammer: 3, saw: 4, dig: 5, forge: 6, bake: 7, mend: 3, mend_cart: 3 };

function toolOccupiesHand(anim: AnimId): boolean {
  return anim === 'walk_work' || (TOOL_OF[anim] ?? 0) > 0 || (WORK_TOOL_OF[anim] ?? 0) > 0;
}

/** Idle, a point, and ordinary work. Strikes, a cart, and a run keep the reach the action needs. */
function softenPose(pose: PoseKind, anim: string): boolean {
  if (anim === 'idle' || anim === 'claim' || anim === 'rally' || anim === 'survey') return true;
  return pose === 'stand' || pose === 'talk' || pose === 'sit' || pose === 'build' || pose === 'craft'
    || pose === 'saw' || pose === 'plant' || pose === 'tend' || pose === 'give';
}

/** People drawn outdoors. Indoor residents, and sleepers under a roof before habitation, stay out of the crowd. */
export function isDrawnPerson(world: World, p: Person, alphaT: number): boolean {
  if (indoorHome(world, p)) return false;
  if (!hasHabitation(world) && p.pose === 'sleep') {
    const x = p.px + (p.x - p.px) * alphaT;
    const y = p.py + (p.y - p.py) * alphaT;
    for (const b of world.buildings ?? []) {
      if ((b.type === 'hut' || b.type === 'house') && Math.hypot(x - (b.x + b.w / 2), y - (b.y + b.h / 2)) < 2.4) return false;
    }
  }
  return true;
}

/**
 * Where a sleeper or a sheltering villager is drawn inside a lean-to.
 * The simulation leaves them on a tile beside the footprint. This only moves the picture.
 */
export function leanToAlcove(world: World, p: Person): { id: number; x: number; y: number } | null {
  if (!p.alive) return null;
  const a = p.activity;
  if (!a || a.phase !== 'work') return null;
  const data = a.data ?? {};
  const sheltering = a.kind === 'rest' && a.need === 'warmth'
    && data.vigil === undefined && data.grief === undefined && data.lyingIn === undefined
    && data.settle === undefined && data.side === undefined && !data.projectWait;
  if (a.kind !== 'sleep' && !sheltering) return null;
  const e = world.byId.get(a.targetId);
  if (!e || e.ent !== 'building' || e.type !== 'lean_to' || e.condition <= 0) return null;
  if (Math.hypot(p.x - (e.x + e.w / 2), p.y - (e.y + e.h / 2)) > 3.5) return null;
  return { id: e.id, ...leanToBedPoint(e, p.id) };
}

/** Sleep lies down. A warmth rest sits up and watches the rain. */
export function alcovePose(kind: string): 'sleep' | 'sit' {
  return kind === 'sleep' ? 'sleep' : 'sit';
}

/** Awake under the thatch: seated, eyes open, head up toward the opening. */
export function shelterWatch(r: Rig, t: number, id: number): void {
  r[R.EYES] = 1;
  r[R.LIE] = 0;
  r[R.SIT] = Math.max(r[R.SIT], 1);
  r[R.HEAD_Z] = 0.85 + Math.sin(t * 0.6 + id) * 0.2;
  r[R.HEAD_U] = 0.03;
}

/** Someone is drawn on this lean-to's straw, so the near eave can thin enough to see them. */
export function leanToOccupied(world: World, buildingId: number): boolean {
  for (const p of world.persons) {
    const bed = leanToAlcove(world, p);
    if (bed && bed.id === buildingId) return true;
  }
  return false;
}

function poseRig(pose: PoseKind, c: PoseCtx, r: Rig): void {
  setBase(r);
  const { t, p } = c;
  const pr = (n: number) => cycleOf(p, c.alphaT, n);
  const breathe = Math.sin(t * 2.1 + p.id) * 0.25;
  r[R.BOB] = breathe;
  switch (pose) {
    case 'walk':
    case 'run': {
      const run = pose === 'run';
      const s = Math.sin(c.walk * Math.PI * 2);
      const co = Math.cos(c.walk * Math.PI * 2);
      const stride = run ? 0.3 : c.stage === 'little' ? 0.15 : c.stage === 'child' ? 0.23 : 0.2;
      r[R.FLU] = s * stride;
      r[R.FRU] = -s * stride;
      r[R.FLL] = Math.max(0, co) * (run ? 4 : 2.4);
      r[R.FRL] = Math.max(0, -co) * (run ? 4 : 2.4);
      r[R.HLU] = -s * (run ? 0.22 : 0.15);
      r[R.HRU] = s * (run ? 0.22 : 0.15);
      r[R.HLZ] = run ? 15 : 11.5;
      r[R.HRZ] = run ? 15 : 11.5;
      r[R.BOB] = Math.abs(s) * (run ? 1.7 : 0.9);
      r[R.LEAN] = run ? 0.1 : 0.025;
      if (c.stage === 'little') {
        // a toddle: short quick steps, a big bob, arms held out a little for balance
        r[R.BOB] = Math.abs(s) * (run ? 2 : 1.5);
        r[R.HLV] = 0.19;
        r[R.HRV] = -0.19;
        r[R.HLZ] = run ? 15 : 13.5 + co * 0.8;
        r[R.HRZ] = run ? 15 : 13.5 - co * 0.8;
        r[R.LEAN] = run ? 0.08 : 0.04;
      } else if (c.stage === 'child') {
        // a bouncier step than a grown person's
        r[R.BOB] = Math.abs(s) * (run ? 1.9 : 1.2);
      }
      break;
    }
    case 'pick':
    case 'harvest': {
      const k = pr(pose === 'pick' ? 22 : 28);
      const reach = Math.sin(k * Math.PI * 2);
      r[R.CROUCH] = 3.4;
      r[R.LEAN] = 0.17;
      r[R.HEAD_U] = 0.05;
      r[R.HRU] = 0.3 + reach * 0.06;
      r[R.HRV] = -0.06;
      r[R.HRZ] = 4 + (reach * 0.5 + 0.5) * 7;
      r[R.HLU] = 0.22;
      r[R.HLV] = 0.07;
      r[R.HLZ] = 7 + Math.cos(k * 6.28) * 1.5;
      r[R.FLU] = -0.04;
      r[R.FRU] = 0.06;
      break;
    }
    case 'chop':
    case 'mine':
    case 'till': {
      const k = pr(pose === 'chop' ? 20 : pose === 'mine' ? 24 : 26);
      // wind up, strike, recover
      let up: number;
      let reach: number;
      if (k < 0.5) {
        const a = ease(k / 0.5);
        up = a;
        reach = -0.04 * a;
      } else if (k < 0.62) {
        const a = (k - 0.5) / 0.12;
        up = 1 - a;
        reach = -0.04 + 0.42 * a;
      } else {
        const a = ease((k - 0.62) / 0.38);
        up = 0;
        reach = 0.38 * (1 - a);
      }
      const hz = pose === 'till' ? 4 + up * 24 : 10 + up * 20;
      r[R.LEAN] = 0.06 + (1 - up) * 0.12;
      r[R.CROUCH] = (1 - up) * 1.2;
      r[R.HRU] = 0.08 + reach;
      r[R.HLU] = 0.06 + reach * 0.8;
      r[R.HRV] = -0.06;
      r[R.HLV] = 0.06;
      r[R.HRZ] = hz;
      r[R.HLZ] = hz - 3;
      r[R.FLU] = -0.12;
      r[R.FRU] = 0.12;
      r[R.TOOL] = (up * 1.5 - 0.35) * (pose === 'till' ? 0.8 : 1);
      break;
    }
    case 'fish': {
      const k = pr(44);
      const sway = Math.sin(k * 6.28 * 2);
      r[R.LEAN] = 0.03;
      r[R.HRU] = 0.22;
      r[R.HRV] = -0.1;
      r[R.HRZ] = 14 + sway * 0.8;
      r[R.HLU] = 0.1;
      r[R.HLV] = 0.08;
      r[R.HLZ] = 11;
      r[R.TOOL] = 0.9 + Math.sin(k * 6.28) * 0.12 + (k > 0.8 ? -0.35 : 0);
      break;
    }
    case 'drink': {
      const k = pr(30);
      const cup = Math.sin(k * 6.28 * 2) * 0.5 + 0.5;
      r[R.CROUCH] = 7;
      r[R.LEAN] = 0.3;
      r[R.HEAD_U] = 0.1;
      r[R.HRU] = 0.28 - cup * 0.12;
      r[R.HRV] = -0.05;
      r[R.HRZ] = 3 + cup * 12;
      r[R.HLU] = r[R.HRU];
      r[R.HLV] = 0.05;
      r[R.HLZ] = r[R.HRZ];
      r[R.FLU] = 0.06;
      r[R.FRU] = -0.08;
      r[R.MOUTH] = cup;
      break;
    }
    case 'eat': {
      const k = pr(10);
      const lift = Math.sin(k * Math.PI);
      r[R.HRU] = 0.1 + lift * 0.04;
      r[R.HRV] = -0.06;
      r[R.HRZ] = 12 + lift * 13;
      r[R.MOUTH] = lift > 0.7 ? 1 : 0;
      r[R.HEAD_Z] = -lift * 0.4;
      break;
    }
    case 'sleep': {
      r[R.LIE] = 1;
      r[R.EYES] = 0;
      r[R.BOB] = Math.sin(t * 1.3 + p.id) * 0.25;
      break;
    }
    case 'sit': {
      r[R.SIT] = 1;
      r[R.CROUCH] = 6.5;
      r[R.FLU] = 0.3;
      r[R.FRU] = 0.3;
      r[R.FLL] = 0;
      r[R.HLU] = 0.18;
      r[R.HRU] = 0.18;
      r[R.HLZ] = 8;
      r[R.HRZ] = 8;
      r[R.HEAD_U] = Math.sin(t * 0.6 + p.id) * 0.01;
      if (c.speaking) {
        r[R.HRU] = 0.12;
        r[R.HRZ] = 15 + Math.sin(t * 5) * 3;
        r[R.MOUTH] = Math.sin(t * 9) > 0 ? 1 : 0;
      }
      break;
    }
    case 'build':
    case 'craft': {
      const k = pr(pose === 'build' ? 14 : 12);
      const strike = Math.pow(Math.max(0, Math.sin(k * Math.PI * 2)), 2);
      r[R.LEAN] = 0.09;
      r[R.HRU] = 0.2 + strike * 0.12;
      r[R.HRV] = -0.07;
      r[R.HRZ] = 15 + (1 - strike) * 9;
      r[R.HLU] = 0.24;
      r[R.HLV] = 0.07;
      r[R.HLZ] = 14;
      r[R.TOOL] = 0.9 - strike * 1.5;
      r[R.FLU] = -0.05;
      r[R.FRU] = 0.07;
      break;
    }
    case 'plant':
    case 'tend': {
      const k = pr(pose === 'plant' ? 24 : 30);
      const dip = Math.sin(k * Math.PI);
      r[R.CROUCH] = 4.5;
      r[R.LEAN] = 0.2;
      r[R.HRU] = 0.3;
      r[R.HRV] = -0.06;
      r[R.HRZ] = pose === 'plant' ? 3 + (1 - dip) * 7 : 11 + dip * 3;
      r[R.HLU] = 0.18;
      r[R.HLZ] = 8;
      r[R.FLU] = 0.05;
      r[R.FRU] = -0.05;
      break;
    }
    case 'talk': {
      const sp = c.speaking;
      const g = Math.sin(t * (sp ? 6.2 : 1.7) + p.id * 1.7);
      r[R.HRU] = 0.12 + (sp ? Math.max(0, g) * 0.14 : 0);
      r[R.HRV] = -0.1;
      r[R.HRZ] = sp ? 15 + g * 4 : 11 + Math.max(0, g) * 2;
      r[R.HLZ] = sp ? 12 + Math.sin(t * 4.3 + 1) * 2 : 11;
      r[R.MOUTH] = sp ? (Math.sin(t * 11 + p.id) > -0.1 ? 1 : 0) : 0;
      r[R.HEAD_Z] = sp ? Math.sin(t * 6.2) * 0.35 : Math.sin(t * 1.1) * 0.25;
      r[R.LEAN] = sp ? 0.03 : 0;
      break;
    }
    case 'give': {
      const k = smoothstep(0, 0.45, p.activity ? p.activity.progress / Math.max(1, p.activity.duration) : 0);
      r[R.HRU] = 0.1 + 0.3 * k;
      r[R.HRV] = -0.05;
      r[R.HRZ] = 12 + 3 * k;
      r[R.HLU] = 0.1 + 0.26 * k;
      r[R.HLV] = 0.05;
      r[R.HLZ] = 12 + 3 * k;
      r[R.LEAN] = 0.05 * k;
      break;
    }
    case 'argue': {
      const j = Math.sin(t * 15 + p.id);
      r[R.HRU] = 0.2;
      r[R.HRV] = -0.14;
      r[R.HRZ] = 23 + j * 3;
      r[R.HLU] = 0.16;
      r[R.HLV] = 0.14;
      r[R.HLZ] = 21 - j * 3;
      r[R.LEAN] = 0.1;
      r[R.MOUTH] = Math.sin(t * 13) > 0 ? 1 : 0;
      r[R.HEAD_Z] = j * 0.4;
      break;
    }
    case 'store': {
      const k = p.activity ? clamp(p.activity.progress / Math.max(1, p.activity.duration), 0, 1) : 0;
      const lower = Math.sin(k * Math.PI);
      r[R.HRU] = 0.2;
      r[R.HLU] = 0.2;
      r[R.HRV] = -0.07;
      r[R.HLV] = 0.07;
      r[R.HRZ] = 13 - lower * 5;
      r[R.HLZ] = 13 - lower * 5;
      r[R.CROUCH] = lower * 3;
      r[R.LEAN] = 0.05 + lower * 0.08;
      break;
    }
    case 'saw': {
      // two hands on a long saw, drawing it back and forth through a log on a trestle
      const k = pr(14);
      const st = Math.sin(k * Math.PI * 2);
      r[R.LEAN] = 0.15 + Math.max(0, st) * 0.02;
      r[R.CROUCH] = 2.6;
      r[R.HEAD_U] = 0.05;
      r[R.HRU] = 0.3 + 0.1 * st;
      r[R.HRV] = -0.05;
      r[R.HRZ] = 12;
      r[R.HLU] = 0.27 + 0.1 * st;
      r[R.HLV] = 0.045;
      r[R.HLZ] = 11.5;
      r[R.FLU] = -0.1;
      r[R.FRU] = 0.1;
      r[R.PH] = k;
      break;
    }
    case 'hammer': {
      // bent over the work, one hand holding the board, the other driving a nail
      const k = pr(12);
      const strike = Math.pow(Math.max(0, Math.sin(k * Math.PI * 2)), 2);
      r[R.LEAN] = 0.17;
      r[R.CROUCH] = 3.4;
      r[R.HEAD_U] = 0.05;
      r[R.HRU] = 0.22 + strike * 0.12;
      r[R.HRV] = -0.06;
      r[R.HRZ] = 21 - strike * 16;
      r[R.HLU] = 0.34;
      r[R.HLV] = 0.06;
      r[R.HLZ] = 6;
      r[R.FLU] = -0.1;
      r[R.FRU] = 0.1;
      r[R.TOOL] = 1.0 - strike * 1.9;
      r[R.PH] = k;
      break;
    }
    case 'forge': {
      // tongs on the anvil, a heavy hammer swung high and brought down hard, then a lighter tap
      const k = pr(16);
      let up: number;
      if (k < 0.55) up = ease(k / 0.55);
      else if (k < 0.64) up = 1 - (k - 0.55) / 0.09;
      else up = 0;
      const rebound = k >= 0.64 && k < 0.8 ? Math.sin(((k - 0.64) / 0.16) * Math.PI) * 0.22 : 0;
      up = Math.max(up, rebound);
      r[R.LEAN] = 0.1 + (1 - up) * 0.1;
      r[R.CROUCH] = 1.2 + (1 - up) * 1.8;
      r[R.HRU] = 0.16 + (1 - up) * 0.2;
      r[R.HRV] = -0.07;
      r[R.HRZ] = 13 + up * 17;
      r[R.HLU] = 0.4;
      r[R.HLV] = 0.07;
      r[R.HLZ] = 11.5;
      r[R.FLU] = -0.12;
      r[R.FRU] = 0.12;
      r[R.TOOL] = up * 1.7 - 0.5;
      r[R.PH] = k;
      break;
    }
    case 'bake': {
      // slide a loaf in on a long peel, leave it, draw out a baked one
      const k = pr(26);
      let t: number;
      if (k < 0.28) t = ease(k / 0.28);
      else if (k < 0.48) t = 1;
      else if (k < 0.72) t = 1 - ease((k - 0.48) / 0.24);
      else t = 0;
      r[R.LEAN] = 0.06 + t * 0.1;
      r[R.CROUCH] = t * 1.5;
      r[R.HRU] = 0.1 + t * 0.2;
      r[R.HRV] = -0.06;
      r[R.HRZ] = 11 + t * 0.5;
      r[R.HLU] = 0.2 + t * 0.16;
      r[R.HLV] = 0.06;
      r[R.HLZ] = 12.5;
      r[R.FLU] = -0.05;
      r[R.FRU] = 0.09;
      r[R.TOOL] = t;
      r[R.PH] = k;
      break;
    }
    case 'dig': {
      // drive a spade in, lever it, lift a clod
      const k = pr(22);
      const down = Math.pow(Math.max(0, Math.sin(k * Math.PI * 2 - 0.4)), 1.5);
      const up = 1 - down;
      r[R.LEAN] = 0.1 + down * 0.14;
      r[R.CROUCH] = 1.5 + down * 3;
      r[R.HEAD_U] = 0.05;
      r[R.HRU] = 0.22 + down * 0.08;
      r[R.HRV] = -0.06;
      r[R.HRZ] = 15 + up * 6 - down * 4;
      r[R.HLU] = 0.2 + down * 0.1;
      r[R.HLV] = 0.07;
      r[R.HLZ] = 8 + up * 4 - down * 2;
      r[R.FLU] = 0.08;
      r[R.FRU] = -0.1;
      r[R.TOOL] = -1.0 - down * 0.25;
      r[R.PH] = down;
      break;
    }
    case 'pull': {
      // leaning into the shafts of a handcart, both hands on them, walking when the cart rolls
      const moving = c.moved > 0.004;
      const sn = Math.sin(c.walk * Math.PI * 2);
      const co = Math.cos(c.walk * Math.PI * 2);
      const mv = moving ? 1 : 0;
      r[R.FLU] = sn * 0.16 * mv;
      r[R.FRU] = -sn * 0.16 * mv;
      r[R.FLL] = Math.max(0, co) * 2.1 * mv;
      r[R.FRL] = Math.max(0, -co) * 2.1 * mv;
      r[R.BOB] = Math.abs(sn) * 0.7 * mv;
      r[R.LEAN] = moving ? 0.17 : 0.06;
      r[R.CROUCH] = moving ? 0.8 : 0;
      r[R.HEAD_U] = 0.04;
      r[R.HLU] = HAND_U;
      r[R.HLV] = HAND_V;
      r[R.HLZ] = HAND_Z;
      r[R.HRU] = HAND_U;
      r[R.HRV] = -HAND_V;
      r[R.HRZ] = HAND_Z;
      break;
    }
    case 'fear': {
      r[R.CROUCH] = 4;
      r[R.LEAN] = -0.04;
      r[R.HRU] = 0.1;
      r[R.HRV] = -0.1;
      r[R.HRZ] = 28 + Math.sin(t * 20) * 0.6;
      r[R.HLU] = 0.1;
      r[R.HLV] = 0.1;
      r[R.HLZ] = 28 + Math.sin(t * 21) * 0.6;
      r[R.MOUTH] = 1;
      break;
    }
    default: {
      // stand
      r[R.HEAD_U] = 0;
      r[R.HEAD_Z] = Math.sin(t * 0.8 + p.id) * 0.2;
    }
  }
}

function applyWave(r: Rig, t: number, strength: number): void {
  const k = strength;
  r[R.HRU] += (0.1 - r[R.HRU]) * k;
  r[R.HRV] += (-0.16 - r[R.HRV]) * k;
  r[R.HRZ] += (26 + Math.sin(t * 13) * 3 - r[R.HRZ]) * k;
}

// ───────────────────────── look-up of appearance ─────────────────────────
/** the two ages of childhood the figures show (the plan's bands): a little one under seven, a child of seven to eleven */
type YoungBand = 'little' | 'child' | null;
function youngBand(world: World, p: Person): YoungBand {
  const age = ageYears(world, p);
  return age < LITTLE_AGE ? 'little' : stageOf(world, p) === 'child' ? 'child' : null;
}

/**
 * Size and proportions. A little one is small, with a big head and short legs (`leg` shortens the legs only, so the body sits low
 * and the arms reach down less far); a child of seven to eleven is between that and a youth, longer in the leg.
 */
function bodyScale(world: World, p: Person): { s: number; head: number; stoop: number; leg: number; band: YoungBand } {
  const age = ageYears(world, p);
  const band = youngBand(world, p);
  const stage = stageOf(world, p);
  const sil = silhouetteOf(p.id, stage, p.sex);
  const kid = 0.99 + (sil.height - 1) * 0.35;
  if (band === 'little') {
    const k = clamp(age / LITTLE_AGE, 0, 1);
    return { s: (0.44 + 0.16 * k) * kid, head: 1.46 - 0.12 * k, stoop: 0, leg: 0.76 + 0.06 * k, band };
  }
  if (band === 'child') {
    const k = clamp((age - LITTLE_AGE) / (12 - LITTLE_AGE), 0, 1);
    return { s: (0.64 + 0.14 * k) * kid, head: 1.24 - 0.08 * k, stoop: 0, leg: 0.9 + 0.05 * k, band };
  }
  if (stage === 'youth') return { s: 0.86 * p.look.height * sil.height, head: 1.1, stoop: 0, leg: 1, band };
  return { s: p.look.height * sil.height, head: 1, stoop: stage === 'elder' ? 0.045 : 0, leg: 1, band };
}

/** a smaller body takes more steps over the same ground; grown people's steps are as they always were */
function stepScale(world: World, p: Person): number {
  const b = bodyScale(world, p);
  return b.band ? b.s / 0.78 : 1;
}

interface RigResult {
  rig: Rig;
  s: RigState;
  /** the pose actually shown (it can differ from person.pose: pulling a cart, digging clay) */
  pose: PoseKind;
  /** the animation drawn for it (animation.ts) */
  anim: AnimId;
  /** fever, injury, pregnancy, bereavement: drawn over whatever they are doing */
  cond: Condition;
  /** 0..1 how far the change into this pose has got, for fading its props in */
  bt: number;
  /** 0..1 how heavy the load is for this person */
  burden: number;
}

// ───────────────────────── the renderer ─────────────────────────
export class CharacterRenderer {
  private states = new Map<number, RigState>();
  private target = newRig();
  private meshes: PersonMeshAtlas | null | undefined;
  private drawPoses = new Map<number, ReturnType<CharacterRenderer['projectPose']>>();
  private meshTiles = new Map<number, number>();
  /** the conversations of this frame by id, so a talker's purpose is one look-up */
  private convs = new Map<number, Conversation>();
  private pc: PoseCtx | null = null;
  private basePose = (pose: PoseKind): void => poseRig(pose, this.pc!, this.target);
  /** Drawn places for one frame. Rebuilt when the world, the tick, the interpolation, or the frame changes. */
  private crowdWorld: World | null = null;
  private crowdTick = Number.NaN;
  private crowdAlpha = Number.NaN;
  private crowdSerial = -1;
  private frameSerial = 0;
  private frameDt = 0;
  private frameSnap = false;
  private crowdMap = new Map<number, { x: number; y: number }>();
  /** Seat each resting person keeps at a fire until they leave it. */
  private fireSlots: FireSlots = new Map();
  /** Drawn offset from the interpolated simulation point, eased toward the crowd target. */
  private offsets = new Map<number, { ox: number; oy: number }>();

  /** A different world is shown (a load, a new world): forget every person's animation history, which is keyed by id and timed in that
   *  world's clock, so a loaded earlier world does not show the old pose (review of 28 November 2026, finding 6). The mesh atlas is kept. */
  resetWorld(): void {
    this.states.clear();
    this.drawPoses.clear();
    this.meshTiles.clear();
    this.convs.clear();
    this.crowdWorld = null;
    this.crowdTick = Number.NaN;
    this.crowdAlpha = Number.NaN;
    this.crowdSerial = -1;
    this.crowdMap.clear();
    this.fireSlots.clear();
    this.offsets.clear();
  }

  /**
   * One displayed frame. `snap` is a camera cut or a world change: offsets jump to the
   * target instead of easing. The default frame has no snap and no elapsed time.
   */
  beginFrame(dt: number, snap: boolean): void {
    this.frameDt = dt > 0 ? dt : 0;
    this.frameSnap = snap;
    this.frameSerial++;
  }

  /** A scrub or a load jumped the clock. The pose finishes instead of blending across the gap. */
  noteCut(): void {
    this.frameSnap = true;
  }

  /**
   * Where this person is drawn. The simulation coordinate is unchanged.
   * Outdoor people are spaced together, once per frame, so a scroll cannot reshuffle them.
   * Omit `dt` to use the frame clock. A missing or zero `dt`, a snap, or a person seen
   * for the first time places them on the target immediately.
   */
  visualOrigin(world: World, p: Person, alphaT: number, dt?: number, snap?: boolean): { x: number; y: number } {
    const bed = leanToAlcove(world, p);
    if (bed) return { x: bed.x, y: bed.y };
    this.ensureCrowd(world, alphaT, dt ?? this.frameDt, snap ?? this.frameSnap);
    const at = this.crowdMap.get(p.id);
    if (at) return at;
    return { x: p.px + (p.x - p.px) * alphaT, y: p.py + (p.y - p.py) * alphaT };
  }

  private ensureCrowd(world: World, alphaT: number, dt: number, snap: boolean): void {
    if (this.crowdSerial === this.frameSerial && this.crowdWorld === world && this.crowdTick === world.tick && this.crowdAlpha === alphaT) return;
    this.crowdSerial = this.frameSerial;
    this.crowdWorld = world;
    this.crowdTick = world.tick;
    this.crowdAlpha = alphaT;
    const bodies: CrowdBody[] = [];
    for (const q of world.persons) {
      if (!isDrawnPerson(world, q, alphaT) || leanToAlcove(world, q)) continue;
      const moved = this.states.get(q.id)?.moved ?? 0;
      const conv = q.convId ? this.convs.get(q.convId) : undefined;
      const anim = animationOf(world, q, q.pose, conv);
      bodies.push({
        id: q.id,
        x: q.px + (q.x - q.px) * alphaT,
        y: q.py + (q.y - q.py) * alphaT,
        low: moved <= 0.004 && isRestingFigure(q.pose, anim),
      });
    }
    const fires: FirePit[] = [];
    for (const b of world.buildings ?? []) {
      if (b.type !== 'fire') continue;
      fires.push({ id: b.id, x: b.x + b.w / 2, y: b.y + b.h / 2 });
    }
    const targets = crowdPlaces(bodies, fires, this.fireSlots);
    const seen = new Set<number>();
    const tau = 0.25;
    const k = snap || dt <= 0 ? 1 : 1 - Math.exp(-dt / tau);
    const drawn = new Map<number, { x: number; y: number }>();
    for (const b of bodies) {
      seen.add(b.id);
      const target = targets.get(b.id) ?? { x: b.x, y: b.y };
      const tox = target.x - b.x;
      const toy = target.y - b.y;
      const prev = this.offsets.get(b.id);
      const off = !prev || snap || dt <= 0
        ? { ox: tox, oy: toy }
        : { ox: prev.ox + (tox - prev.ox) * k, oy: prev.oy + (toy - prev.oy) * k };
      this.offsets.set(b.id, off);
      drawn.set(b.id, { x: b.x + off.ox, y: b.y + off.oy });
    }
    for (const id of this.offsets.keys()) if (!seen.has(id)) this.offsets.delete(id);
    this.crowdMap = drawn;
  }

  /** Advance per-person animation state (walk phase, pose blending) using simulation time only. */
  updateAll(world: World, alphaT: number, simT: number): void {
    this.convs.clear();
    for (const c of world.conversations) this.convs.set(c.id, c);
    for (const p of world.persons) {
      let s = this.states.get(p.id);
      const x = p.px + (p.x - p.px) * alphaT;
      const y = p.py + (p.y - p.py) * alphaT;
      if (!s) {
        s = { x, y, phase: (p.id * 0.37) % 1, moved: 0, pose: p.pose, poseT0: simT - 10, from: newRig(), cur: newRig(), display: newRig(), carry: 0, jar: 0, carryT: simT, turn: 0, reach: 0, turnT: simT - 10, handRole: null };
        setBase(s.cur);
        setBase(s.from);
        this.states.set(p.id, s);
      }
      const moved = Math.hypot(x - s.x, y - s.y);
      // stride follows ground covered; clamped so very fast playback does not strobe.
      // cadence only slows or quickens that same step, so the feet still match the ground
      if (moved > 0 && moved < 3) s.phase = (s.phase + Math.min((moved * 1.55 * postureOf(p, world.tick).cadence) / stepScale(world, p), 0.45)) % 1;
      s.moved = moved;
      s.x = x;
      s.y = y;
    }
    if (this.states.size > world.persons.length + 40) {
      const alive = new Set(world.persons.map((q) => q.id));
      for (const id of this.states.keys()) if (!alive.has(id)) this.states.delete(id);
    }
  }

  private rigFor(world: World, p: Person, simT: number, alphaT: number): RigResult {
    const band = youngBand(world, p);
    const s = this.states.get(p.id)!;
    let pose: PoseKind = p.pose;
    const a = p.activity;
    // moving without a travel pose (e.g., just finished): a seated figure is shown standing
    if (s.moved > 0.004 && pose === 'sit') pose = 'stand';
    // a lean-to has no interior in the simulation; the picture still puts them on the straw
    const inAlcove = leanToAlcove(world, p);
    if (inAlcove) pose = alcovePose(a?.kind ?? 'rest');
    // whoever has hold of a handcart is pulling it, whatever the activity says about walking
    const cart = p.cartId ? world.byId.get(p.cartId) : undefined;
    if (cart && cart.ent === 'cart' && (pose === 'walk' || pose === 'run' || pose === 'stand')) pose = 'pull';
    // digging for clay is a spade job, breaking out ore or stone a pick job, wherever the activity's own pose says otherwise
    if (pose === 'pick' && a && a.kind === 'gather') {
      const st = a.data.stype as string | undefined;
      if (st === 'clay_pit') pose = 'dig';
      else if (st === 'ore_vein' || st === 'outcrop') pose = 'mine';
    }
    const speaking = !!(p.speech && p.speech.until > world.tick);
    const conv = p.convId ? this.convs.get(p.convId) : undefined;
    const pc: PoseCtx = { t: simT, alphaT, walk: s.phase, p, speaking, stage: band ?? '', moved: s.moved, elder: stageOf(world, p) === 'elder' };
    // the simulation's pose says little; what they are really doing is on their own record (animation.ts)
    const anim = animationOf(world, p, pose, conv);
    if (anim !== s.pose) {
      s.from.set(s.cur);
      s.pose = anim;
      s.poseT0 = simT;
    }
    if (isPose(anim)) poseRig(anim, pc, this.target);
    else {
      this.pc = pc;
      animRig(anim, pose, pc, this.target, this.basePose);
    }
    if (inAlcove && pose !== 'sleep') shelterWatch(this.target, simT, p.id);
    if (softenPose(pose, anim)) softenStiffArms(this.target);
    if (this.frameSnap) s.poseT0 = simT - 10;
    const bt = poseBlendAmount(simT - s.poseT0, this.frameSnap);
    blendPose(s.from, this.target, bt, s.cur);
    const out = s.display;
    out.set(s.cur);

    // what they are carrying changes how they move and what their arms are doing
    const inv = p.inv;
    const cap = carryCap(world, p);
    const burden = cap > 0 ? clamp(weightOf(inv) / cap, 0, 1) : 0;
    const onFoot = pose === 'walk' || pose === 'run';
    const free = onFoot || pose === 'stand';
    const cond = conditionOf(world, p);
    if (cond !== NO_CONDITION) applyCondition(out, cond, pc, isQuiet(anim), onFoot);
    if (burden > 0.06 && free) {
      out[R.LEAN] += 0.05 * burden;
      out[R.CROUCH] += 1.1 * burden;
      if (onFoot) {
        const k = 1 - 0.26 * burden;
        out[R.FLU] *= k;
        out[R.FRU] *= k;
        out[R.HLU] *= k;
        out[R.HRU] *= k;
        out[R.BOB] *= 1 + 0.4 * burden;
      }
    }
    const layout = carryLayout(inv);
    const armful = free && (layout.held === 'bricks' || layout.held === 'clay' || layout.held === 'bread' || layout.held === 'crate') ? 1 : 0;
    const jarOn = free && layout.held === 'jar' ? 1 : 0;
    const dt = Math.min(0.5, Math.max(0, simT - s.carryT));
    s.carryT = simT;
    s.carry += (armful - s.carry) * clamp(dt * 9, 0, 1);
    s.jar += (jarOn - s.jar) * clamp(dt * 9, 0, 1);
    if (s.carry > 0.01) {
      const k = s.carry;
      out[R.HLU] += (0.19 - out[R.HLU]) * k;
      out[R.HRU] += (0.19 - out[R.HRU]) * k;
      out[R.HLV] += (0.075 - out[R.HLV]) * k;
      out[R.HRV] += (-0.075 - out[R.HRV]) * k;
      out[R.HLZ] += (10.2 - out[R.HLZ]) * k;
      out[R.HRZ] += (10.2 - out[R.HRZ]) * k;
    }
    if (s.jar > 0.01) {
      // one hand steadies the jar on the head
      const k = s.jar;
      out[R.HRU] += (0.02 - out[R.HRU]) * k;
      out[R.HRV] += (-0.085 - out[R.HRV]) * k;
      out[R.HRZ] += (27 - out[R.HRZ]) * k;
    }
    if (p.wave > world.tick && pose !== 'sleep') {
      const left = (p.wave - world.tick) / 26;
      applyWave(out, simT, clamp(Math.min(1, left * 3, (1 - left) * 8 + 0.2), 0, 1));
    }
    // a small lean and a turn toward whoever they are with, after the walk and the condition overlay
    if (out[R.LIE] < 0.5 && pose !== 'sleep') {
      const post = postureOf(p, world.tick);
      out[R.HEAD_Z] += post.head * (out[R.SIT] < 0.5 ? 1 : 0.45);
      if (out[R.SIT] < 0.5) {
        out[R.LEAN] += post.lean;
        out[R.CROUCH] += post.shoulder;
      }
      if (onFoot) {
        out[R.BOB] *= post.bob;
        out[R.FLU] *= post.stride;
        out[R.FRU] *= post.stride;
      }
      const handsOnTool = toolOccupiesHand(anim);
      const frontLoad = layout.held === 'basket' || layout.held === 'crate' || layout.held === 'bricks' || layout.held === 'clay' || layout.held === 'bread' || s.carry >= 0.35;
      const shoulderLoad = layout.held === 'wood' || layout.held === 'planks' || layout.held === 'handles';
      if (!handsOnTool && s.jar < 0.4) {
        if (layout.held === 'basket' && s.carry < 0.35) blendHold(out, CRADLE, 1);
        else if (shoulderLoad && !frontLoad && out[R.SIT] < 0.5 && !isRestingFigure(pose, anim)) blendHold(out, SHOULDER_HAND, 1, true);
      }
      const hand: HandoverFace | null = pose === 'pull' || pose === 'run' ? null : handoverFace(world, p);
      if (hand) s.handRole = hand.role;
      const step = this.frameSnap ? 1 : clamp((simT - s.turnT) / POSE_BLEND_S, 0, 1);
      s.turnT = simT;
      const wantTurn = hand ? clamp(angleDiff(p.heading, Math.atan2(hand.y - p.y, hand.x - p.x)), -1.15, 1.15) : 0;
      s.turn += (wantTurn - s.turn) * step;
      s.reach += ((hand ? hand.reach : 0) - s.reach) * step;
      const roleNow = hand?.role ?? (s.reach > 0.02 ? s.handRole : null);
      if (!roleNow) s.handRole = null;
      if (Math.abs(s.turn) > 0.001) out[R.SPIN] += s.turn;
      if (roleNow && s.reach > 0.02 && !handsOnTool && s.jar < 0.4 && s.carry < 0.35) {
        const k = s.reach;
        if (roleNow === 'give') {
          out[R.HRU] += (0.34 - out[R.HRU]) * k;
          out[R.HLU] += (0.3 - out[R.HLU]) * k;
          out[R.HRZ] += (14 - out[R.HRZ]) * k * 0.65;
          out[R.HLZ] += (14 - out[R.HLZ]) * k * 0.65;
          out[R.ELB] = Math.max(out[R.ELB], 0.06 * k);
        } else {
          out[R.HRU] += (0.22 - out[R.HRU]) * k;
          out[R.HLU] += (0.16 - out[R.HLU]) * k;
          out[R.HRZ] += (16 - out[R.HRZ]) * k * 0.55;
          out[R.HLZ] += (13 - out[R.HLZ]) * k * 0.4;
          out[R.ELB] = Math.max(out[R.ELB], 0.07 * k);
        }
      }
      if (!hand && Math.abs(s.turn) < 0.08 && pose !== 'pull' && pose !== 'run' && Math.abs(out[R.SPIN]) < 0.25) {
        const face = companyFace(world, p, conv);
        if (face && (!face.quiet || s.moved < 0.04)) {
          const dx = face.x - p.x;
          const dy = face.y - p.y;
          if (dx * dx + dy * dy > 0.04) {
            const turn = clamp(angleDiff(p.heading, Math.atan2(dy, dx)), -0.42, 0.42);
            out[R.SPIN] += turn * (face.quiet ? 0.4 : 0.75);
          }
        }
      }
      // Fire seats, shared bites and talk tones. Hands that already hold a load or a tool stay on that load.
      if (s.jar < 0.4 && s.carry < 0.35 && !toolOccupiesHand(anim)) applySocialMotion(out, world, p, anim, simT, conv);
      if ((anim === 'idle' || anim === 'stand') && !speaking && !conv && s.moved < 0.01 && s.jar < 0.2 && s.carry < 0.2) {
        const handsFree = !toolOccupiesHand(anim) && layout.held == null && layout.stowed == null;
        const idle = idleDelta(p.id, stageOf(world, p), simT, p.needs?.energy ?? 80, handsFree);
        if (idle && idle.k > 0) {
          out[R.HEAD_Z] += idle.head;
          out[R.LEAN] += idle.lean;
          out[R.BOB] += idle.bob;
          out[R.SPIN] += idle.spin;
          out[R.HRZ] += idle.hand;
          out[R.HLZ] += idle.handL;
          out[R.ELB] += idle.elb;
          out[R.FLL] += idle.foot;
          out[R.FRL] += idle.foot;
        }
      }
      // Rules 315 plays. These activities do not exist below 315, so an older world draws as before.
      const play = p.activity?.data?.play;
      if (play === 'tag' || play === 'skip' || play === 'story') {
        const k = 0.5 + 0.5 * Math.sin(simT * 1.4 + p.id);
        if (play === 'tag') { out[R.BOB] += 1.6 * k; out[R.FLL] += k; out[R.FRL] += k; }
        else if (play === 'skip') { out[R.LEAN] += 0.12 * k; out[R.HRZ] += 4 * k; }
        else { out[R.MOUTH] = 0.4 + 0.3 * k; out[R.HEAD_Z] += 0.3 * k; }
      }
    }
    return { rig: out, s, pose, anim, cond, bt, burden };
  }

  prepareMeshes(world: World, visible: Iterable<Person>, alphaT: number, simT: number, zoom: number): void {
    this.drawPoses.clear();
    this.meshTiles.clear();
    if (this.meshes === undefined) {
      try {
        this.meshes = PersonMeshAtlas.create() ?? null;
      } catch (error) {
        console.warn('Character mesh rendering unavailable', error);
        this.meshes = null;
      }
    }
    if (!this.meshes) return;
    this.meshes.begin(zoom > 3.2);
    for (const p of visible) {
      const pose = this.projectPose(world, p, alphaT, simT);
      this.drawPoses.set(p.id, pose);
      const tile = this.meshes.add({
        base: pose.base, hip: pose.hip, shoulder: pose.shoulderC, head: pose.headC,
        arms: [[pose.shL, pose.elbowL, pose.handL], [pose.shR, pose.elbowR, pose.handR]],
        legs: [[pose.hipL, pose.kneeL, pose.footL], [pose.hipR, pose.kneeR, pose.footR]],
        heading: pose.heading, scale: pose.sc, build: pose.build, headScale: pose.bs.head,
        lying: pose.lie > 0.5, child: !!pose.bs.band, little: pose.little,
        shirt: pose.shirt, pants: pose.pants, skin: pose.skin, hair: pose.hairC, accent: pose.accent,
        cut: p.look.shirt + p.look.pants, hairStyle: p.look.hairStyle, hat: pose.bs.band ? 0 : p.look.hat,
        eyes: pose.rig[R.EYES], mouth: pose.rig[R.MOUTH], belly: pose.cond.belly,
        ornament: pose.ornament, cloak: pose.attire.cloak ? 1 : pose.attire.shawl ? 0.72 : 0, apron: pose.attire.apron ? 1 : 0,
        hood: pose.attire.hood ? 1 : 0, belt: pose.attire.belt ? 1 : 0,
      });
      if (tile !== undefined) this.meshTiles.set(p.id, tile);
    }
    this.meshes.finish();
  }

  private projectPose(world: World, p: Person, alphaT: number, simT: number) {
    const at = this.visualOrigin(world, p, alphaT);
    const x = at.x;
    const y = at.y;
    const { rig, s, anim, cond, bt, burden } = this.rigFor(world, p, simT, alphaT);
    const heading = p.pheading + angleDiff(p.pheading, p.heading) * alphaT + rig[R.SPIN];
    const bs = bodyScale(world, p);
    const sc = bs.s;
    const look = p.look;
    const stage = stageOf(world, p);
    const sil = silhouetteOf(p.id, stage, p.sex);
    const attire = attireOf({
      id: p.id,
      stage,
      skills: p.skills,
      trade: !!p.trade,
      temp: world.weather?.temp ?? 16,
      winter: winterDepth(world),
    });
    const ornament = sil.hair === 'braid' ? 1 : sil.hair === 'beard' ? 2 : sil.hair === 'scarf' ? 3 : 0;
    const build = look.build * sil.build;
    const hh = world.households.find((h) => h.id === p.hhId);
    const accent = HOUSEHOLD_COLORS[(hh ? hh.color : 0) % HOUSEHOLD_COLORS.length];
    const skin = SKIN[look.skin % SKIN.length];
    const elderly = stage === 'elder' || ageYears(world, p) >= 56;
    const hairC = elderly ? HAIR[5] : HAIR[look.hair % HAIR.length];
    const shirt = SHIRT[look.shirt % SHIRT.length];
    const little = bs.band === 'little';
    const pants = little ? skin : PANTS[look.pants % PANTS.length];
    const fx = Math.cos(heading);
    const fy = Math.sin(heading);
    const lx = -Math.sin(heading);
    const ly = Math.cos(heading);
    const lie = rig[R.LIE];
    const sit = rig[R.SIT];

    // local (u forward, v lateral, z up) -> iso-plane px, with body scale applied to the vertical and lateral extents
    const S = (u: number, v: number, z: number): V3 => {
      const wx = x + fx * u * sc + lx * v * sc;
      const wy = y + fy * u * sc + ly * v * sc;
      return [(wx - wy) * 32, (wx + wy) * 16 - z * sc, wx + wy];
    };

    // a little one's and a child's legs are shorter for their size: the hips and everything above sit lower, and the hands with them
    const legDrop = 10.2 * (1 - bs.leg) * (1 - lie);
    const hipZ = 10.2 - legDrop - rig[R.CROUCH] * (1 - lie) + rig[R.BOB];
    const shZ0 = 20.6 - legDrop - rig[R.CROUCH] * (1 - lie) * 0.7 + rig[R.BOB];
    // asleep: knees up, feet tucked, chest rising. Awake stays on the standing rig.
    const curl = lie > 0.5 ? curledSleep(rig[R.BOB]) : null;
    const hip: V3 = curl ? S(-0.1, curl.side, curl.hipZ) : S(0, 0, hipZ);
    const lean = rig[R.LEAN] + bs.stoop;
    const shoulderC: V3 = curl ? S(0.18, curl.side * 0.55, curl.chestZ) : S(lean, 0, shZ0);
    const headC: V3 = curl ? S(0.4, curl.side * 0.3, curl.headZ) : S(lean + rig[R.HEAD_U] + 0.01, 0, shZ0 + 5.3 * bs.head + rig[R.HEAD_Z]);
    const shL: V3 = curl ? S(0.16, curl.side + 0.08, curl.chestZ - 0.3) : S(lean, 0.1 * build, shZ0 - 0.6);
    const shR: V3 = curl ? S(0.16, curl.side - 0.06, curl.chestZ - 0.45) : S(lean, -0.1 * build, shZ0 - 0.6);
    const hipL: V3 = curl ? S(-0.08, curl.side + 0.05, curl.hipZ) : S(0, 0.055 * build, hipZ);
    const hipR: V3 = curl ? S(-0.08, curl.side - 0.04, curl.hipZ - 0.15) : S(0, -0.055 * build, hipZ);
    const handL: V3 = curl ? S(0.22, curl.side + 0.1, curl.hipZ) : S(rig[R.HLU], rig[R.HLV], rig[R.HLZ] - rig[R.CROUCH] * 0.4 - legDrop);
    let handR: V3 = curl ? S(0.2, curl.side - 0.08, curl.hipZ - 0.2) : S(rig[R.HRU], rig[R.HRV], rig[R.HRZ] - rig[R.CROUCH] * 0.4 - legDrop);
    const stature = staturePx(sc, bs.head);
    const child = stage === 'child' || bs.band === 'little';
    let shoulderGrip: ShoulderBeam | null = null;
    let groundGrip: ShoulderBeam | null = null;
    const loads = carryLayout(p.inv);
    const shoulderGoods = loads.held === 'wood' || loads.held === 'planks' || loads.held === 'handles';
    const handsFull = loads.held === 'basket' || loads.held === 'crate' || loads.held === 'bricks' || loads.held === 'clay' || loads.held === 'bread' || loads.held === 'food'
      || s.carry >= 0.35 || s.jar >= 0.4 || toolOccupiesHand(anim);
    const resting = lie >= 0.5 || sit >= 0.5 || isRestingFigure(p.pose, anim);
    if (!resting && shoulderGoods && !handsFull) {
      const { dirx, diry } = screenForward(fx, fy);
      shoulderGrip = shoulderBeam(shR, shR[0] - shL[0], shR[1] - shL[1], dirx, diry, stature);
      // Facing the viewer, the beam sits back on the shoulder so it does not cross the mouth.
      if (fx + fy > 0) shoulderGrip = shoulderBeamBehindHead(shoulderGrip, dirx, diry);
      handR = [shoulderGrip.grip[0], shoulderGrip.grip[1], shR[2]];
    }
    // The old knee was the screen midpoint of hip and foot, plus a small forward nudge, and a kneel
    // then dropped that midpoint to the ground while the foot stayed where the stride had put it.
    // A 0.2–0.3 tile step is longer than the leg, so the joint locked, kinked, or left a horizontal shin.
    const standHip = 10.2 * bs.leg;
    const kn = lie > 0.5 ? 0 : rig[R.KNEEL];
    const grounded = (hipV: number, fu: number, fv: number, fz: number, kneel: number) => placeLeg({
      hipU: 0, hipV, hipZ, standHip, footU: fu, footV: fv, footZ: fz,
      kneel, sit, knz: rig[R.KNZ],
    });
    const leftLeg = lie > 0.5 ? null : grounded(0.055 * build, rig[R.FLU], rig[R.FLV], rig[R.FLL], kn > 0.5 ? clamp(kn * 2 - 1, 0, 1) : 0);
    const rightLeg = lie > 0.5 ? null : grounded(-0.055 * build, rig[R.FRU], rig[R.FRV], rig[R.FRL], clamp(kn * 2, 0, 1));
    const footL: V3 = curl ? S(curl.footU, curl.side + 0.08, curl.footZ) : leftLeg ? S(leftLeg.footU, leftLeg.footV, leftLeg.footZ) : S(-0.4, 0.04, 2);
    const footR: V3 = curl ? S(curl.footU + 0.02, curl.side - 0.02, curl.footZ) : rightLeg ? S(rightLeg.footU, rightLeg.footV, rightLeg.footZ) : S(-0.4, -0.04, 2);
    const kneeL: V3 = curl ? S(curl.kneeU, curl.side + 0.1, curl.kneeZ) : leftLeg ? S(leftLeg.kneeU, leftLeg.kneeV, leftLeg.kneeZ) : footL;
    const kneeR: V3 = curl ? S(curl.kneeU + 0.02, curl.side + 0.02, curl.kneeZ - 0.35) : rightLeg ? S(rightLeg.kneeU, rightLeg.kneeV, rightLeg.kneeZ) : footR;
    // elbows: halfway, dropped a little, pushed out sideways for hands on the hips or up at the face
    const elbOut = rig[R.ELB] * sc;
    const elbow = (s0: V3, h: V3, down: number, side: number): V3 => {
      const lateral = elbOut * side;
      const depth = (lx + ly) * lateral;
      return [(s0[0] + h[0]) / 2 + (lx - ly) * 32 * lateral,
        (s0[1] + h[1]) / 2 + down + depth * 16, (s0[2] + h[2]) / 2 + depth];
    };
    const elbowL = elbow(shL, handL, 1.6, 1);
    const elbowR = elbow(shR, handR, 1.6, -1);

    const base = S(0, 0, 0);
    if (resting && shoulderGoods && !handsFull) groundGrip = groundWoodBeam(base, fx, fy, lx, ly, (p.id & 1) === 0 ? 1 : -1);
    return { rig, s, anim, cond, bt, burden, heading, bs, sc, look, stage, accent, skin, attire, ornament, build,
      hairC, shirt, little, pants, fx, fy, lx, ly, lie, S, hipZ, shZ0, hip, lean,
      shoulderC, headC, shL, shR, hipL, hipR, handL, handR, footL, footR,
      kneeL, kneeR, elbowL, elbowR, base, shoulderGrip, groundGrip, stature, child };
  }

  draw(ctx: CanvasRenderingContext2D, world: World, p: Person, alphaT: number, simT: number, opts: { selected: boolean; hovered: boolean; night: number }): { headX: number; headY: number } {
    const { rig, s, anim, cond, bt, burden, bs, sc, look, stage, accent, skin, hairC, shirt, little, pants,
      fx, fy, lx, ly, lie, S, hipZ, shZ0, hip, lean, shoulderC, headC, shL, shR, hipL, hipR,
      handL, handR, footL, footR, kneeL, kneeR, elbowL, elbowR, base, shoulderGrip, groundGrip, stature, child } =
      this.drawPoses.get(p.id) ?? this.projectPose(world, p, alphaT, simT);
    const tile = this.meshTiles.get(p.id);
    // ground shadow
    {
      const rx = 8.5 * sc * (lie > 0.5 ? 1.9 : 1);
      ctx.fillStyle = 'rgba(15,25,15,0.30)';
      ctx.beginPath();
      ctx.ellipse(lie > 0.5 ? S(-0.1, 0, 0)[0] : base[0], base[1] + 1, rx, rx * 0.42, lie > 0.5 ? -0.4 : 0, 0, Math.PI * 2);
      ctx.fill();
    }
    // selection / hover ring
    if (opts.selected || opts.hovered) {
      ctx.strokeStyle = opts.selected ? `rgba(255,214,120,${0.75 + 0.2 * Math.sin(simT * 4)})` : 'rgba(255,255,255,0.55)';
      ctx.lineWidth = opts.selected ? 2.2 : 1.4;
      ctx.beginPath();
      ctx.ellipse(base[0], base[1] + 1, 13, 6.4, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    // ── gather parts, sort back-to-front, draw ──
    interface Part {
      d: number;
      draw: () => void;
    }
    const parts: Part[] = [];
    const limb = (a: V3, b: V3, w: number, color: string, outline = true) => () => {
      ctx.lineCap = 'round';
      if (outline) {
        ctx.strokeStyle = 'rgba(25,18,12,0.38)';
        ctx.lineWidth = w + 1.1;
        ctx.beginPath();
        ctx.moveTo(a[0], a[1]);
        ctx.lineTo(b[0], b[1]);
        ctx.stroke();
      }
      // Soft, directional material shading turns the old flat strokes into rounded limbs.
      const g = ctx.createLinearGradient(a[0] - w, a[1] - w, b[0] + w, b[1] + w);
      g.addColorStop(0, shade(color, 1.14));
      g.addColorStop(0.48, color);
      g.addColorStop(1, shade(color, 0.76));
      ctx.strokeStyle = g;
      ctx.lineWidth = w;
      ctx.beginPath();
      ctx.moveTo(a[0], a[1]);
      ctx.lineTo(b[0], b[1]);
      ctx.stroke();
    };
    const lw = 3.45 * sc * look.build * (little ? 0.92 : 1);
    const aw = 2.8 * sc;

    if (tile !== undefined) {
      parts.push({ d: (hip[2] + shoulderC[2]) / 2 + 0.005, draw: () => this.meshes!.draw(ctx, tile, base) });
    } else {
      // legs
      for (const [h, k, f, side] of [[hipL, kneeL, footL, 1], [hipR, kneeR, footR, -1]] as [V3, V3, V3, number][]) {
        const dd = (h[2] + f[2]) / 2 - (side > 0 ? 0 : 0.01);
        parts.push({
          d: dd,
          draw: () => {
            limb(h, k, lw, pants)();
            limb(k, f, lw * 0.95, shade(pants, 0.92))();
            // shoe (a little one goes barefoot)
            ctx.fillStyle = little ? shade(skin, 0.86) : '#3a2c22';
            ctx.beginPath();
            ctx.ellipse(f[0] + (fx - fy) * 32 * 0.04 * sc, f[1] + 0.6, 2.4 * sc, 1.5 * sc, 0, 0, Math.PI * 2);
            ctx.fill();
          },
        });
      }

      // a little one's smock and a child's tunic: a hem below the hips, in the shirt's colour, drawn behind the torso
      if (bs.band && lie < 0.5) {
        // The higher knee only. Averaging in a knee on the ground pulled the smock over the standing thigh.
        const upper = kneeL[1] <= kneeR[1] ? kneeL : kneeR;
        const hemU = little ? 0.5 : 0.38;
        const hem: V3 = [hip[0] + (upper[0] - hip[0]) * hemU, hip[1] + (upper[1] - hip[1]) * hemU, hip[2] + (upper[2] - hip[2]) * hemU];
        const side = (v: number): [number, number] => [(lx - ly) * 32 * v * sc, (lx + ly) * 16 * v * sc];
        const [ox, oy] = side(little ? 0.16 : 0.12);
        const [tx, ty] = side(0.09 * look.build);
        parts.push({
          d: (hem[2] + hip[2]) / 2 + 0.0045,
          draw: () => {
            ctx.fillStyle = shade(shirt, 0.94);
            ctx.strokeStyle = 'rgba(25,18,12,0.38)';
            ctx.lineWidth = 0.9;
            ctx.beginPath();
            ctx.moveTo(hip[0] + tx, hip[1] + ty - 1);
            ctx.lineTo(hem[0] + ox, hem[1] + oy);
            ctx.quadraticCurveTo(hem[0], hem[1] + 1.2 * sc, hem[0] - ox, hem[1] - oy);
            ctx.lineTo(hip[0] - tx, hip[1] - ty - 1);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
          },
        });
      }

      // torso
      parts.push({
        d: (hip[2] + shoulderC[2]) / 2 + 0.005,
        draw: () => {
          const tw = 7.8 * sc * look.build * (little ? 1.08 : 1);
          const sideX = (lx - ly) * 32 * 0.105 * sc * look.build;
          const sideY = (lx + ly) * 16 * 0.105 * sc * look.build;
          const g = ctx.createLinearGradient(hip[0] - tw, hip[1], shoulderC[0] + tw, shoulderC[1]);
          g.addColorStop(0, shade(shirt, 0.72));
          g.addColorStop(0.28, shade(shirt, 1.08));
          g.addColorStop(0.7, shirt);
          g.addColorStop(1, shade(shirt, 0.7));
          // A tapered tunic gives the torso a shoulder line, waist and a readable silhouette.
          ctx.fillStyle = g;
          ctx.strokeStyle = 'rgba(25,18,12,0.52)';
          ctx.lineWidth = 0.9;
          ctx.beginPath();
          ctx.moveTo(shL[0] - sideX * 0.16, shL[1] - sideY * 0.16);
          ctx.quadraticCurveTo(shoulderC[0] - tw * 0.42, shoulderC[1] - 1.2 * sc, shoulderC[0], shoulderC[1] - 0.8 * sc);
          ctx.quadraticCurveTo(shoulderC[0] + tw * 0.42, shoulderC[1] - 1.2 * sc, shR[0] + sideX * 0.16, shR[1] - sideY * 0.16);
          ctx.lineTo(hipR[0] + sideX * 0.2, hipR[1] + sideY * 0.2);
          ctx.quadraticCurveTo(hip[0], hip[1] + 1.2 * sc, hipL[0] - sideX * 0.2, hipL[1] - sideY * 0.2);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          // Cloth highlight and a small stitched neckline catch the light at ordinary zoom.
          ctx.strokeStyle = 'rgba(255,244,210,0.28)';
          ctx.lineWidth = Math.max(0.8, tw * 0.17);
          ctx.beginPath();
          ctx.moveTo(shoulderC[0] - tw * 0.25, shoulderC[1] + 0.5 * sc);
          ctx.lineTo(hip[0] - tw * 0.26, hip[1] - 0.8 * sc);
          ctx.stroke();
          ctx.strokeStyle = 'rgba(45,30,20,0.42)';
          ctx.lineWidth = 0.8;
          ctx.beginPath();
          ctx.moveTo(shL[0] + (shR[0] - shL[0]) * 0.25, shL[1] + (shR[1] - shL[1]) * 0.25);
          ctx.quadraticCurveTo(shoulderC[0], shoulderC[1] + 2.3 * sc, shL[0] + (shR[0] - shL[0]) * 0.75, shL[1] + (shR[1] - shL[1]) * 0.75);
          ctx.stroke();
          ctx.strokeStyle = accent;
          ctx.lineWidth = Math.max(2, 2.4 * sc);
          ctx.beginPath();
          ctx.moveTo(shL[0], shL[1] + 0.5);
          ctx.lineTo((hip[0] + hipR[0]) / 2, (hip[1] + hipR[1]) / 2 - 0.5);
          ctx.stroke();
          // Two short seam marks and a simple clasp give garments a little authored character.
          ctx.strokeStyle = 'rgba(255,235,190,0.62)';
          ctx.lineWidth = 0.65;
          for (const t of [0.28, 0.38, 0.48]) {
            const sx = shL[0] + (hip[0] - shL[0]) * t;
            const sy = shL[1] + (hip[1] - shL[1]) * t;
            ctx.beginPath(); ctx.moveTo(sx - 0.55, sy); ctx.lineTo(sx + 0.55, sy + 0.65); ctx.stroke();
          }
          // belt (a smock has none)
          ctx.strokeStyle = little ? 'rgba(0,0,0,0)' : 'rgba(40,28,18,0.55)';
          ctx.lineWidth = 1.35;
          ctx.beginPath();
          ctx.moveTo(hip[0] - tw * 0.48, hip[1] - 0.7);
          ctx.lineTo(hip[0] + tw * 0.48, hip[1] - 0.7);
          ctx.stroke();
        },
      });

      // near her time: the belly, in front of the body (drawn from the record's own date, never a guess)
      if (cond.belly > 0 && lie < 0.5) {
        const bz = hipZ + (shZ0 - hipZ) * 0.36;
        const bc = S(lean * 0.36 + 0.085 * cond.belly, 0, bz);
        parts.push({
          d: bc[2] + 0.0055,
          draw: () => {
            const br = 3.5 * sc * look.build * cond.belly;
            ctx.fillStyle = shirt;
            ctx.strokeStyle = 'rgba(25,18,12,0.4)';
            ctx.lineWidth = 0.9;
            ctx.beginPath();
            ctx.ellipse(bc[0], bc[1], br, br * 1.12, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
          },
        });
      }
    }

    // which tool is in hand follows the animation being shown (not the blended rig, which would flicker between kinds)
    // walking (G): the tool carried to work is the one the record holds for that work (animation.ts walkToolOf)
    const toolKind = anim === 'walk_work' ? walkToolOf(world, p) : (anim==='fish'||anim==='fish_cast')&&hasRods(world)&&!toolFor(world,p,'fish')?0:TOOL_OF[anim]??WORK_TOOL_OF[anim]??0; // work (H): fish_cast, fell, raise keep what chop, fish and build had

    const bodyD = (hip[2] + shoulderC[2]) / 2 + 0.005;
    const frontHold = lie < 0.5 && (s.carry > 0.2 || (p.inv.basket ?? 0) > 0 || toolKind === 4);

    // carried goods on the back / hips, and anything cradled between the hands
    drawCarried(ctx, p, parts, sc, lie, rig, toolKind, s.carry, s.jar, headC, burden, simT, handL, handR, bodyD, shL, shR, shoulderC, fx, fy, stature, child, shoulderGrip, groundGrip, base[2]);

    // arms (a mourning band or a binding goes on the arm nearer the viewer, so it can be seen)
    const nearSide = shL[2] >= shR[2] ? 1 : -1;
    for (const [s0, e, h, side] of [[shL, elbowL, handL, 1], [shR, elbowR, handR, -1]] as [V3, V3, V3, number][]) {
      const near = side === nearSide;
      const armD = layerDepth(bodyD, near ? 'nearArm' : 'farArm');
      const handD = layerDepth(bodyD, frontHold ? 'frontHand' : near ? 'nearProp' : 'farProp') + (near ? 0.004 : 0.002);
      parts.push({
        d: armD,
        draw: () => {
          if (tile === undefined) {
            limb(s0, e, aw, shirt)();
            limb(e, h, aw * 0.9, skin)();
          }
          if (side === nearSide && lie < 0.5) {
            if (cond.mourning) {
              // bereaved: a dark band on the upper arm
              ctx.strokeStyle = '#231f1c';
              ctx.lineWidth = aw + 0.7;
              ctx.lineCap = 'butt';
              ctx.beginPath();
              ctx.moveTo(s0[0] + (e[0] - s0[0]) * 0.42, s0[1] + (e[1] - s0[1]) * 0.42);
              ctx.lineTo(s0[0] + (e[0] - s0[0]) * 0.78, s0[1] + (e[1] - s0[1]) * 0.78);
              ctx.stroke();
            }
            if (cond.cut) {
              // a bad cut, bound up (where it is the record does not say: the forearm, by convention)
              ctx.strokeStyle = '#ece5d4';
              ctx.lineWidth = aw * 0.9 + 0.5;
              ctx.lineCap = 'butt';
              ctx.beginPath();
              ctx.moveTo(e[0] + (h[0] - e[0]) * 0.3, e[1] + (h[1] - e[1]) * 0.3);
              ctx.lineTo(e[0] + (h[0] - e[0]) * 0.72, e[1] + (h[1] - e[1]) * 0.72);
              ctx.stroke();
            }
          }
          if (side > 0 && lie < 0.5) {
            if (cond.sling) {
              // a broken arm: a cloth from the neck holding the forearm
              ctx.fillStyle = '#ece5d4';
              ctx.strokeStyle = 'rgba(60,50,36,0.6)';
              ctx.lineWidth = 0.7;
              ctx.beginPath();
              ctx.moveTo(shoulderC[0], shoulderC[1] - 1);
              ctx.lineTo(h[0] + 1.2 * sc, h[1] + 1.6 * sc);
              ctx.lineTo(e[0] - 0.8 * sc, e[1] + 1.8 * sc);
              ctx.closePath();
              ctx.fill();
              ctx.stroke();
            }
          }
        },
      });
      parts.push({
        d: handD,
        draw: () => {
          if (tile !== undefined && !frontHold && toolKind === 0) return;
          ctx.fillStyle = skin;
          ctx.beginPath();
          ctx.arc(h[0], h[1], 1.55 * sc, 0, Math.PI * 2);
          ctx.fill();
        },
      });
    }

    // tool in the right hand, and the things set up in front of the worker (trestle, anvil, board, hole)
    if (toolKind > 0 && lie < 0.5) {
      const propD = layerDepth(bodyD, toolKind === 4 ? 'frontCarry' : nearSide < 0 ? 'nearProp' : 'farProp');
      drawTool(ctx, parts, p, toolKind, rig, handR, elbowR, handL, fx, fy, sc, simT, propD);
      drawProps(ctx, parts, p, isPose(anim) ? anim : 'stand', handL, S, fx, fy, sc, bt);
    } else if (p.pose === 'eat' && p.activity) {
      parts.push({
        d: handR[2] + 0.01,
        draw: () => {
          ctx.fillStyle = FOOD_DOT[p.activity!.data.food as string] ?? ((p.inv.fish ?? 0) > 0 ? '#9ac1d4' : (p.inv.fruit ?? 0) > 0 ? '#e0723a' : (p.inv.grain ?? 0) > 0 ? '#d9b44a' : '#a8294f');
          ctx.beginPath();
          const bite = palmCluster(handR, 1, sc, child)[0];
          ctx.arc(bite.x, bite.y, bite.r, 0, Math.PI * 2);
          ctx.fill();
        },
      });
    }

    // what the richer animations hold: a spear, a jar, a skin (each only if the person's record holds it)
    if (!isPose(anim) && lie < 0.5) drawAnimProps(ctx, parts, p, anim, rig, handL, handR, elbowL, elbowR, fx, fy, sc, bt, layerDepth(bodyD, nearSide < 0 ? 'nearProp' : 'farProp'));
    if (!isPose(anim) && lie < 0.5) drawWorkProps(ctx, parts, world, p, anim, rig, handL, handR, elbowL, elbowR, fx, fy, sc, bt, layerDepth(bodyD, 'frontCarry')); // work (H)

    // head
    const faceDirScreenX = (fx - fy) / Math.SQRT2; // + = facing screen-right
    const faceToward = (fx + fy) / Math.SQRT2; // + = facing the viewer
    const eyeDir = lie > 0.5 ? 0 : faceDirScreenX;
    parts.push({
      d: headC[2] + 0.02,
      draw: () => {
        const hr = 5.1 * sc * bs.head;
        if (tile === undefined) drawHead(ctx, headC[0], headC[1], hr, { skin, hair: hairC, style: look.hairStyle, hat: bs.band ? 0 : look.hat, shirt, eyeDir, toward: faceToward, eyes: rig[R.EYES], mouth: rig[R.MOUTH], child: stage === 'child' });
        if (coldBreath(world.weather?.temp ?? 16, winterDepth(world), p.pose === 'sleep' || lie > 0.5)) {
          const puff = 0.35 + 0.65 * Math.max(0, Math.sin(simT * 1.7 + p.id));
          if (puff > 0.55) {
            ctx.fillStyle = `rgba(230,240,248,${(puff - 0.55) * 0.7})`;
            ctx.beginPath();
            ctx.ellipse(headC[0] + eyeDir * hr * 0.25, headC[1] + hr * 0.2, 2.2 * puff, 1.3 * puff, 0, 0, Math.PI * 2);
            ctx.fill();
          }
        }
        if (cond.fever > 0 && faceToward >= -0.15) {
          // a fever: flushed cheeks and a bead of sweat
          ctx.fillStyle = `rgba(222,48,34,${0.8 * cond.fever})`;
          ctx.beginPath();
          ctx.arc(headC[0] + eyeDir * hr * 0.5 - hr * 0.42, headC[1] + hr * 0.42, hr * 0.36, 0, Math.PI * 2);
          ctx.arc(headC[0] + eyeDir * hr * 0.5 + hr * 0.42, headC[1] + hr * 0.42, hr * 0.36, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = 'rgba(170,215,240,0.9)';
          ctx.beginPath();
          ctx.arc(headC[0] + eyeDir * hr * 0.5 + hr * 0.62, headC[1] - hr * 0.1 + ((simT * 3 + p.id) % 1) * hr * 0.5, Math.max(0.6, hr * 0.14), 0, Math.PI * 2);
          ctx.fill();
        }
      },
    });

    parts.sort((a, b) => a.d - b.d);
    for (const pt of parts) pt.draw();

    // zzz over sleepers is drawn by the effects layer; return the head position for labels / bubbles
    return { headX: headC[0], headY: headC[1] - (lie > 0.5 ? 6 : 6.5 * sc) };
  }

  // ── wolves ──
  drawWolf(ctx: CanvasRenderingContext2D, a: Animal, alphaT: number, simT: number, selected: boolean): { headX: number; headY: number } {
    // the wolf's greys, or the deer's browns (rich worlds only have deer)
    const P = a.type === 'sheep' ? SHEEP_PALETTE : a.type === 'deer' ? DEER_PALETTE : WOLF_PALETTE;
    const x = a.px + (a.x - a.px) * alphaT;
    const y = a.py + (a.y - a.py) * alphaT;
    const heading = a.pheading + angleDiff(a.pheading, a.heading) * alphaT;
    const fx = Math.cos(heading);
    const fy = Math.sin(heading);
    const lx = -fy;
    const ly = fx;
    const S = (u: number, v: number, z: number): V3 => {
      const wx = x + fx * u + lx * v;
      const wy = y + fy * u + ly * v;
      return [(wx - wy) * 32, (wx + wy) * 16 - z, wx + wy];
    };
    if(a.sheep&&a.type!=='sheep')return drawFarmAnimal(ctx,a,(x-y)*32,(x+y)*16,heading,selected);
    const moving = a.state !== 'roam' || Math.hypot(a.x - a.px, a.y - a.py) > 0.005;
    const run = a.state === 'stalk' || a.state === 'retreat';
    const ph = simT * (run ? 7 : 4) + a.id;
    const crouch = a.state === 'stalk' ? 2.5 : 0;
    const bodyZ = 11 - crouch;
    const base = S(0, 0, 0);
    ctx.fillStyle = 'rgba(15,25,15,0.3)';
    ctx.beginPath();
    ctx.ellipse(base[0], base[1] + 1, 15, 6.2, 0, 0, Math.PI * 2);
    ctx.fill();
    if(a.sheep?.tether&&!a.sheep.housing){const t=a.sheep.tether; // a rope for an animal tied out; one kept in housing is not on a rope
ctx.strokeStyle='#74512e';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo((t.x-t.y)*32,(t.x+t.y)*16);ctx.lineTo(base[0],base[1]);ctx.stroke();ctx.fillStyle='#67442b';ctx.fillRect((t.x-t.y)*32-2,(t.x+t.y)*16-8,4,8);}
    if (selected) {
      ctx.strokeStyle = 'rgba(255,120,100,0.9)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(base[0], base[1] + 1, 17, 8, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    interface P {
      d: number;
      f: () => void;
    }
    const parts: P[] = [];
    const legs: [number, number, number][] = [
      [0.2, 0.07, 0],
      [0.2, -0.07, Math.PI],
      [-0.2, 0.07, Math.PI],
      [-0.2, -0.07, 0],
    ];
    for (const [u, v, off] of legs) {
      const sw = moving ? Math.sin(ph + off) * (run ? 0.17 : 0.1) : 0;
      const lift = moving ? Math.max(0, Math.cos(ph + off)) * (run ? 3.4 : 2) : 0;
      const top = S(u, v, bodyZ - 1);
      const foot = S(u + sw, v, lift);
      parts.push({
        d: (top[2] + foot[2]) / 2,
        f: () => {
          ctx.lineCap = 'round';
          ctx.strokeStyle = P.leg;
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(top[0], top[1]);
          ctx.lineTo(foot[0], foot[1]);
          ctx.stroke();
        },
      });
    }
    const rear = S(-0.3, 0, bodyZ + 0.4);
    const front = S(0.26, 0, bodyZ + 1.2);
    parts.push({
      d: (rear[2] + front[2]) / 2 + 0.01,
      f: () => {
        ctx.lineCap = 'round';
        ctx.strokeStyle = 'rgba(25,20,15,0.45)';
        ctx.lineWidth = 11;
        ctx.beginPath();
        ctx.moveTo(rear[0], rear[1]);
        ctx.lineTo(front[0], front[1]);
        ctx.stroke();
        const g = ctx.createLinearGradient(rear[0], rear[1] - 6, rear[0], rear[1] + 5);
        g.addColorStop(0, P.hi);
        g.addColorStop(1, P.lo);
        ctx.strokeStyle = g;
        ctx.lineWidth = a.type==='sheep'?12+Math.min(3,(a.sheep?.wool??0)*2):10;
        ctx.beginPath();
        ctx.moveTo(rear[0], rear[1]);
        ctx.lineTo(front[0], front[1]);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(45,42,38,0.55)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(rear[0], rear[1] - 3);
        ctx.lineTo(front[0], front[1] - 3);
        ctx.stroke();
      },
    });
    // tail
    const tailBase = S(-0.32, 0, bodyZ + 1);
    const tailTip = S(-0.55, Math.sin(ph * 0.5) * 0.04, bodyZ - 1 + (a.state === 'stalk' ? 0 : 3));
    parts.push({
      d: tailBase[2] - 0.05,
      f: () => {
        ctx.strokeStyle = P.lo;
        ctx.lineCap = 'round';
        ctx.lineWidth = 3.6;
        ctx.beginPath();
        ctx.moveTo(tailBase[0], tailBase[1]);
        ctx.quadraticCurveTo((tailBase[0] + tailTip[0]) / 2, (tailBase[1] + tailTip[1]) / 2 + 3, tailTip[0], tailTip[1]);
        ctx.stroke();
      },
    });
    // head and snout
    const lunge = a.state === 'stalk' && a.cooldown > 0 ? 0.04 : 0;
    const neck = S(0.34, 0, bodyZ + 3);
    const head = S(0.46 + lunge, 0, bodyZ + 3 - (a.state === 'stalk' ? 2 : 0));
    const snout = S(0.6 + lunge, 0, bodyZ + 1.6 - (a.state === 'stalk' ? 2 : 0));
    parts.push({
      d: head[2] + 0.02,
      f: () => {
        ctx.lineCap = 'round';
        ctx.strokeStyle = 'rgba(25,20,15,0.45)';
        ctx.lineWidth = 8;
        ctx.beginPath();
        ctx.moveTo(neck[0], neck[1]);
        ctx.lineTo(head[0], head[1]);
        ctx.stroke();
        ctx.strokeStyle = P.neck;
        ctx.lineWidth = 7;
        ctx.beginPath();
        ctx.moveTo(neck[0], neck[1]);
        ctx.lineTo(head[0], head[1]);
        ctx.stroke();
        ctx.strokeStyle = P.snout;
        ctx.lineWidth = 4.4;
        ctx.beginPath();
        ctx.moveTo(head[0], head[1]);
        ctx.lineTo(snout[0], snout[1]);
        ctx.stroke();
        ctx.fillStyle = '#1b1612';
        ctx.beginPath();
        ctx.arc(snout[0], snout[1], 1.3, 0, Math.PI * 2);
        ctx.fill();
        // ears
        ctx.fillStyle = P.ear;
        ctx.beginPath();
        ctx.moveTo(head[0] - 2.5, head[1] - 3);
        ctx.lineTo(head[0] - 1.5, head[1] - 8);
        ctx.lineTo(head[0] + 0.5, head[1] - 3.4);
        ctx.moveTo(head[0] + 0.8, head[1] - 3.2);
        ctx.lineTo(head[0] + 2.8, head[1] - 7.5);
        ctx.lineTo(head[0] + 3.6, head[1] - 2.6);
        ctx.fill();
        // eye
        ctx.fillStyle = a.state === 'stalk' ? P.eyeHot : P.eye;
        ctx.beginPath();
        ctx.arc(head[0] + (fx - fy) * 1.2, head[1] - 0.8, 1, 0, Math.PI * 2);
        ctx.fill();
      },
    });
    parts.sort((p1, p2) => p1.d - p2.d);
    for (const p of parts) p.f();
    return { headX: head[0], headY: head[1] - 10 };
  }
}

const WOLF_PALETTE = { leg: '#4a4742', hi: '#9b978f', lo: '#6f6b65', neck: '#8b877f', snout: '#a7a39a', ear: '#6d6962', eye: '#e8c24a', eyeHot: '#ffd23a' };
const SHEEP_PALETTE = {leg:'#554b40',hi:'#f2eddb',lo:'#bbb4a0',neck:'#d9d3bf',snout:'#5a5146',ear:'#8b806a',eye:'#24211e',eyeHot:'#24211e'};
const DEER_PALETTE = { leg: '#6b5236', hi: '#c49a66', lo: '#8a6238', neck: '#a87a4e', snout: '#d2ac82', ear: '#9a6f45', eye: '#2b1d12', eyeHot: '#2b1d12' };

// ───────────────────────── pieces ─────────────────────────
function drawHead(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  o: { skin: string; hair: string; style: number; hat: number; shirt: string; eyeDir: number; toward: number; eyes: number; mouth: number; child: boolean },
): void {
  const back = o.toward < -0.15; // facing away from the viewer: we see the back of the head
  const outline = 'rgba(25,18,12,0.5)';
  // hair behind the head (long styles)
  if (o.style === 1 || o.style === 3) {
    ctx.fillStyle = o.hair;
    ctx.beginPath();
    ctx.ellipse(x - o.eyeDir * 0.8, y + r * 0.45, r * (o.style === 3 ? 1.28 : 1.02), r * (o.style === 3 ? 1.2 : 1.35), 0, 0, Math.PI * 2);
    ctx.fill();
  }
  if (o.style === 2) {
    ctx.fillStyle = o.hair;
    ctx.beginPath();
    ctx.arc(x - o.eyeDir * 1.2, y - r * 1.1, r * 0.5, 0, Math.PI * 2);
    ctx.fill();
  }
  // skull
  const face = ctx.createRadialGradient(x - r * 0.34, y - r * 0.38, r * 0.08, x + r * 0.16, y + r * 0.12, r * 1.25);
  face.addColorStop(0, shade(o.skin, 1.12));
  face.addColorStop(0.62, o.skin);
  face.addColorStop(1, shade(o.skin, 0.76));
  ctx.fillStyle = face;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = outline;
  ctx.lineWidth = 0.9;
  ctx.stroke();
  // hair cap
  ctx.fillStyle = o.hair;
  ctx.beginPath();
  if (back) {
    ctx.arc(x, y, r * 1.02, 0, Math.PI * 2);
  } else {
    ctx.arc(x, y, r * 1.03, Math.PI * 1.05, Math.PI * 1.98);
    ctx.quadraticCurveTo(x + r * 0.7 + o.eyeDir * r * 0.3, y - r * 0.2, x + o.eyeDir * r * 0.15, y - r * 0.28 + (o.toward > 0.4 ? 0.8 : 0));
    ctx.quadraticCurveTo(x - r * 0.7 + o.eyeDir * r * 0.3, y - r * 0.2, x - r * 1.02, y - r * 0.05);
  }
  ctx.closePath();
  ctx.fill();
  if (o.style === 4 && !back) {
    // short crop: thin cap only
    ctx.fillStyle = o.skin;
    ctx.globalAlpha = 0.5;
    ctx.beginPath();
    ctx.arc(x, y - r * 0.2, r * 0.8, Math.PI * 1.1, Math.PI * 1.9);
    ctx.fill();
    ctx.globalAlpha = 1;
  }
  // face
  if (!back) {
    const ex = o.eyeDir * r * 0.5;
    const spread = r * 0.42 * (1 - Math.abs(o.eyeDir) * 0.5);
    const ey = y + r * 0.1;
    // A tiny lit bridge makes the profile legible without turning faces into photographic detail.
    ctx.strokeStyle = 'rgba(255,239,211,0.42)';
    ctx.lineWidth = Math.max(0.6, r * 0.15);
    ctx.beginPath();
    ctx.moveTo(x + ex * 0.72, ey + r * 0.02);
    ctx.lineTo(x + ex * 0.82, y + r * 0.38);
    ctx.stroke();
    if (o.eyes > 0.5) {
      ctx.fillStyle = 'rgba(30,22,18,0.9)';
      ctx.beginPath();
      ctx.arc(x + ex - spread, ey, Math.max(0.7, r * 0.16), 0, Math.PI * 2);
      if (Math.abs(o.eyeDir) < 0.85) ctx.arc(x + ex + spread, ey, Math.max(0.7, r * 0.16), 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.strokeStyle = 'rgba(30,22,18,0.8)';
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(x + ex - spread - 0.9, ey);
      ctx.lineTo(x + ex - spread + 0.9, ey);
      ctx.moveTo(x + ex + spread - 0.9, ey);
      ctx.lineTo(x + ex + spread + 0.9, ey);
      ctx.stroke();
    }
    // mouth
    if (o.toward > -0.1) {
      ctx.fillStyle = o.mouth > 0.5 ? 'rgba(90,30,30,0.85)' : 'rgba(110,50,40,0.55)';
      ctx.beginPath();
      ctx.ellipse(x + ex * 0.9, y + r * 0.58, r * 0.2, o.mouth > 0.5 ? r * 0.22 : r * 0.08, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    // rosy cheeks for children
    if (o.child) {
      ctx.fillStyle = 'rgba(230,110,110,0.25)';
      ctx.beginPath();
      ctx.arc(x + ex - spread * 1.3, y + r * 0.4, r * 0.22, 0, Math.PI * 2);
      ctx.arc(x + ex + spread * 1.3, y + r * 0.4, r * 0.22, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // hats
  if (o.hat === 1) {
    ctx.fillStyle = '#d9c067';
    ctx.beginPath();
    ctx.ellipse(x, y - r * 0.55, r * 1.7, r * 0.55, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(80,60,20,0.5)';
    ctx.lineWidth = 0.8;
    ctx.stroke();
    ctx.fillStyle = '#e8d283';
    ctx.beginPath();
    ctx.ellipse(x, y - r * 0.85, r * 0.95, r * 0.7, 0, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = o.shirt;
    ctx.fillRect(x - r * 0.95, y - r * 0.82, r * 1.9, 1.2);
  } else if (o.hat === 2) {
    ctx.fillStyle = shade(o.shirt, 0.78);
    ctx.beginPath();
    ctx.ellipse(x, y - r * 0.55, r * 1.04, r * 0.82, 0, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(x + o.eyeDir * r * 0.6, y - r * 0.45, r * 0.8, r * 0.22, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (o.hat === 3) {
    ctx.fillStyle = '#7d6a55';
    ctx.beginPath();
    ctx.arc(x, y - r * 0.05, r * 1.18, Math.PI * 0.95, Math.PI * 2.05);
    ctx.lineTo(x + r * 1.1, y + r * 0.7);
    ctx.lineTo(x - r * 1.1, y + r * 0.7);
    ctx.closePath();
    ctx.fill();
    if (!back) {
      ctx.fillStyle = o.skin;
      ctx.beginPath();
      ctx.ellipse(x + o.eyeDir * r * 0.4, y + r * 0.15, r * 0.7, r * 0.62, 0, 0, Math.PI * 2);
      ctx.fill();
      // redo the face on top of the hood opening
      const ex = o.eyeDir * r * 0.5;
      ctx.fillStyle = 'rgba(30,22,18,0.9)';
      ctx.beginPath();
      ctx.arc(x + ex - r * 0.3, y + r * 0.1, Math.max(0.7, r * 0.15), 0, Math.PI * 2);
      ctx.arc(x + ex + r * 0.3, y + r * 0.1, Math.max(0.7, r * 0.15), 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

type Part = { d: number; draw: () => void };
type SFn = (u: number, v: number, z: number) => V3;

function drawTool(ctx: CanvasRenderingContext2D, parts: Part[], p: Person, kind: number, rig: Rig, hand: V3, elbow: V3, handL: V3, fx: number, fy: number, sc: number, simT: number, depth: number): void {
  const ang = rig[R.TOOL];
  const { dirx, diry } = screenForward(fx, fy);
  // a tool carried over the shoulder (the angle is past the vertical) is drawn a little longer for a hammer and shorter for a rod: walking (G)
  const carried = rig[R.TOOL] > 1.5;
  const L = (kind === 2 ? (carried ? 24 : 30) : kind === 3 ? (carried ? 11 : 7) : kind === 6 ? 16 : 15) * sc;
  const back = (carried ? 0.34 : 0.22) * L;
  const forward = (carried ? 0.7 : 0.78) * L;
  const shaft = grippedShaft(hand, elbow, dirx, diry, ang, back, forward);
  const tipX = shaft.tip[0];
  const tipY = shaft.tip[1];
  const a = p.activity;

  if (kind === 4) {
    // a long saw: the handle runs through both hands, the blade on from the middle into the log
    const bar = twoHandShaft(handL, hand, dirx, diry, 20 * sc);
    parts.push({
      d: depth,
      draw: () => {
        const bx = bar.mx;
        const by = bar.my;
        const ex = bar.tip[0];
        const ey = bar.tip[1];
        const px = -diry;
        const py = dirx;
        ctx.lineCap = 'round';
        ctx.strokeStyle = '#6b4a2c';
        ctx.lineWidth = 3.2 * sc;
        ctx.beginPath();
        ctx.moveTo(bar.h0[0], bar.h0[1]);
        ctx.lineTo(bar.h1[0], bar.h1[1]);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(bx + px * 2.2 * sc, by + py * 2.2 * sc);
        ctx.lineTo(ex + px * 1.2 * sc, ey + py * 1.2 * sc);
        ctx.lineTo(ex - px * 1.4 * sc, ey - py * 1.4 * sc);
        ctx.lineTo(bx - px * 2.4 * sc, by - py * 2.4 * sc);
        ctx.closePath();
        ctx.fillStyle = '#c9ced5';
        ctx.fill();
        ctx.strokeStyle = 'rgba(20,22,28,0.7)';
        ctx.lineWidth = 0.7;
        ctx.stroke();
        ctx.strokeStyle = '#6f757d';
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        for (let i = 0; i < 10; i++) {
          const t = i / 9;
          const x = bx + (ex - bx) * t - px * 2.2 * sc;
          const y = by + (ey - by) * t - py * 2.2 * sc;
          ctx.moveTo(x, y);
          ctx.lineTo(x - px * 1.4, y - py * 1.4);
        }
        ctx.stroke();
      },
    });
    return;
  }

  if (kind === 5) {
    // a spade driven into the ground; a clod on it as it comes up
    const lift = rig[R.PH];
    parts.push({
      d: depth,
      draw: () => {
        const sx = tipX;
        const sy = tipY;
        ctx.lineCap = 'round';
        ctx.strokeStyle = '#7a5434';
        ctx.lineWidth = 1.9;
        ctx.beginPath();
        ctx.moveTo(shaft.butt[0], shaft.butt[1]);
        ctx.lineTo(sx, sy);
        ctx.stroke();
        // T grip, across the shaft at the hand
        const px = -shaft.uy;
        const py = shaft.ux;
        ctx.strokeStyle = '#5a3d26';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(hand[0] - px * 2.6, hand[1] - py * 2.6);
        ctx.lineTo(hand[0] + px * 2.6, hand[1] + py * 2.6);
        ctx.stroke();
        const bang = Math.atan2(sy - hand[1], sx - hand[0]);
        ctx.save();
        ctx.translate(sx, sy);
        ctx.rotate(bang);
        ctx.fillStyle = '#b9bdc3';
        ctx.strokeStyle = 'rgba(25,25,30,0.7)';
        ctx.lineWidth = 0.7;
        ctx.beginPath();
        ctx.moveTo(-1, -2.7 * sc);
        ctx.lineTo(5.4 * sc, -2.2 * sc);
        ctx.quadraticCurveTo(7.8 * sc, 0, 5.4 * sc, 2.2 * sc);
        ctx.lineTo(-1, 2.7 * sc);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        if (lift < 0.45) {
          const clay = a && a.data.stype === 'clay_pit';
          ctx.fillStyle = clay ? '#c47f4e' : '#6a4a2c';
          ctx.beginPath();
          ctx.ellipse(3.2 * sc, -0.4, 3.6 * sc, 2.5 * sc, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = clay ? 'rgba(255,225,190,0.5)' : 'rgba(255,255,255,0.14)';
          ctx.beginPath();
          ctx.ellipse(2.4 * sc, -1.4, 1.6 * sc, 0.9 * sc, 0, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      },
    });
    return;
  }

  if (kind === 7) {
    // a long baker's peel, with a loaf on it going in and coming out
    const ext = rig[R.TOOL];
    const k = rig[R.PH];
    const peel = grippedShaft(hand, elbow, dirx, diry, 0.35 + ext * 0.15, 3 * sc, (17 + 8 * ext) * sc);
    parts.push({
      d: depth,
      draw: () => {
        const ex = peel.tip[0];
        const ey = peel.tip[1];
        ctx.lineCap = 'round';
        ctx.strokeStyle = '#a67c4a';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(peel.butt[0], peel.butt[1]);
        ctx.lineTo(ex, ey);
        ctx.stroke();
        ctx.save();
        ctx.translate(ex, ey);
        ctx.rotate(Math.atan2(peel.uy, peel.ux));
        ctx.fillStyle = '#d3ad78';
        ctx.strokeStyle = 'rgba(70,45,20,0.7)';
        ctx.lineWidth = 0.7;
        ctx.beginPath();
        ctx.ellipse(1.5, 0, 5.2 * sc, 3 * sc, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        if (k < 0.3 || (k > 0.5 && k < 0.78)) {
          const baked = k > 0.4;
          const g = ctx.createRadialGradient(0.8, -1.4, 0.5, 1.5, 0, 5);
          g.addColorStop(0, baked ? '#f1c274' : '#f0dcae');
          g.addColorStop(1, baked ? '#b9772f' : '#cfb27a');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.ellipse(1.5, -1.3, 3.9 * sc, 2.4 * sc, 0, 0, Math.PI * 2);
          ctx.fill();
          if (baked) {
            ctx.strokeStyle = 'rgba(110,60,20,0.65)';
            ctx.beginPath();
            ctx.moveTo(-0.6, -2.9);
            ctx.lineTo(0.4, -0.2);
            ctx.moveTo(2.2, -3);
            ctx.lineTo(3.2, -0.4);
            ctx.stroke();
          }
        }
        ctx.restore();
      },
    });
    return;
  }

  parts.push({
    d: depth,
    draw: () => {
      ctx.lineCap = 'round';
      ctx.strokeStyle = '#7a5434';
      ctx.lineWidth = kind === 2 ? 1.3 : kind === 6 ? 2.4 : 1.9;
      ctx.beginPath();
      ctx.moveTo(shaft.butt[0], shaft.butt[1]);
      ctx.lineTo(tipX, tipY);
      ctx.stroke();
      if (kind === 1) {
        // axe / pick / hoe head across the end of the shaft, not a screen-aligned blob
        const act = a?.kind;
        ctx.fillStyle = act === 'gather' ? '#c8c8c0' : act === 'till' ? '#9a9890' : '#b9b9b1';
        ctx.strokeStyle = 'rgba(30,30,30,0.5)';
        ctx.lineWidth = 0.7;
        tracePoly(ctx, headQuad(shaft.tip, shaft.ux, shaft.uy, 1.6 * sc, 4.4 * sc));
        ctx.fill();
        ctx.stroke();
      } else if (kind === 3) {
        ctx.fillStyle = '#8f8f88';
        ctx.strokeStyle = 'rgba(20,20,24,0.55)';
        ctx.lineWidth = 0.7;
        tracePoly(ctx, headQuad(shaft.tip, shaft.ux, shaft.uy, 2 * sc, 3.2 * sc));
        ctx.fill();
        ctx.stroke();
      } else if (kind === 6) {
        // the smith's heavy hammer, across the shaft
        ctx.fillStyle = '#6f747d';
        ctx.strokeStyle = 'rgba(15,15,20,0.7)';
        ctx.lineWidth = 0.8;
        tracePoly(ctx, headQuad(shaft.tip, shaft.ux, shaft.uy, 2.6 * sc, 4.6 * sc));
        ctx.fill();
        ctx.stroke();
      } else if (kind === 2) {
        // fishing line to the water with a bobber (none while the rod is carried over the shoulder: walking (G))
        if (a && rig[R.TOOL] < 1.5) {
          const wx = a.tx + 0.5 - 0.5;
          const wy = a.ty;
          const gx = (wx - wy) * 32;
          const gy = (wx + wy) * 16 + 2;
          ctx.strokeStyle = 'rgba(255,255,255,0.7)';
          ctx.lineWidth = 0.7;
          ctx.beginPath();
          ctx.moveTo(tipX, tipY);
          ctx.quadraticCurveTo((tipX + gx) / 2, Math.max(tipY, gy) + 6, gx, gy);
          ctx.stroke();
          const bob = Math.sin(simT * 3) * 0.8;
          ctx.fillStyle = '#e8503a';
          ctx.beginPath();
          ctx.arc(gx, gy + bob, 1.8, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = 'rgba(255,255,255,0.55)';
          ctx.lineWidth = 0.8;
          ctx.beginPath();
          ctx.ellipse(gx, gy + 1 + bob, 4 + Math.sin(simT * 3) * 1, 1.8, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
    },
  });
}

/**
 * The things a worker has set up in front of them, drawn in the world with the worker so they sort correctly:
 * a log on a trestle for sawing, a plank to nail, the smith's anvil with its glowing bar and sparks, the hole being dug.
 */
function drawProps(ctx: CanvasRenderingContext2D, parts: Part[], p: Person, pose: PoseKind, handL: V3, S: SFn, fx: number, fy: number, sc: number, bt: number): void {
  const a = p.activity;
  const wood = '#8a6038';
  switch (pose) {
    case 'saw': {
      const c = S(0.7, 0, 6);
      const k = a ? (a.progress / 14) % 1 : 0;
      parts.push({
        d: c[2] + 0.01,
        draw: () => {
          ctx.globalAlpha = bt;
          ctx.lineCap = 'round';
          for (const v of [-0.2, 0.2]) {
            const a0 = S(0.64, v, 0);
            const a1 = S(0.76, v, 9);
            const b0 = S(0.76, v, 0);
            const b1 = S(0.64, v, 9);
            for (const [from, to] of [[a0, a1], [b0, b1]] as [V3, V3][]) {
              ctx.strokeStyle = 'rgba(25,14,6,0.55)';
              ctx.lineWidth = 3.6;
              ctx.beginPath();
              ctx.moveTo(from[0], from[1]);
              ctx.lineTo(to[0], to[1]);
              ctx.stroke();
              ctx.strokeStyle = wood;
              ctx.lineWidth = 2.4;
              ctx.beginPath();
              ctx.moveTo(from[0], from[1]);
              ctx.lineTo(to[0], to[1]);
              ctx.stroke();
            }
          }
          // the log, lying across the line of the cut
          const l0 = S(0.7, -0.34, 10.6);
          const l1 = S(0.7, 0.34, 10.6);
          ctx.strokeStyle = 'rgba(25,14,6,0.55)';
          ctx.lineWidth = 9;
          ctx.beginPath();
          ctx.moveTo(l0[0], l0[1]);
          ctx.lineTo(l1[0], l1[1]);
          ctx.stroke();
          ctx.strokeStyle = '#a2723f';
          ctx.lineWidth = 7.6;
          ctx.beginPath();
          ctx.moveTo(l0[0], l0[1]);
          ctx.lineTo(l1[0], l1[1]);
          ctx.stroke();
          ctx.strokeStyle = 'rgba(255,230,180,0.3)';
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.moveTo(l0[0], l0[1] - 2.2);
          ctx.lineTo(l1[0], l1[1] - 2.2);
          ctx.stroke();
          for (const e of [l0, l1]) {
            ctx.fillStyle = '#dcb67e';
            ctx.beginPath();
            ctx.ellipse(e[0], e[1], 3.4, 4.1, 0.3, 0, Math.PI * 2);
            ctx.fill();
          }
          // sawdust drifting from the kerf
          for (let i = 0; i < 4; i++) {
            const t = (k * 2 + i * 0.25) % 1;
            const kx = c[0] + (i - 1.5) * 1.8;
            ctx.fillStyle = `rgba(240,222,180,${0.8 * (1 - t)})`;
            ctx.fillRect(kx, c[1] + 6 + t * 7, 1.4, 1.2);
          }
          ctx.globalAlpha = 1;
        },
      });
      break;
    }
    case 'hammer': {
      const c = S(0.4, 0, 2);
      parts.push({
        d: c[2] + 0.01,
        draw: () => {
          ctx.globalAlpha = bt;
          orientedBox(ctx, S, fx, fy, 0.24, 0.56, -0.1, 0.1, 0, 2.4, { top: '#dcb987', lit: '#c29a64', dark: '#9a7544', stroke: 'rgba(60,38,14,0.55)' });
          const n1 = S(0.34, -0.03, 2.5);
          const n2 = S(0.46, 0.04, 2.5);
          ctx.fillStyle = '#2f3238';
          for (const n of [n1, n2]) ctx.fillRect(n[0] - 0.6, n[1] - 0.8, 1.3, 1.3);
          ctx.globalAlpha = 1;
        },
      });
      break;
    }
    case 'forge': {
      const c = S(0.46, 0, 5);
      const k = a ? (a.progress / 16) % 1 : 0;
      const cyc = a ? Math.floor(a.progress / 16) : 0;
      parts.push({
        d: c[2] + 0.01,
        draw: () => {
          ctx.globalAlpha = bt;
          // stump, anvil, glowing bar held in tongs
          const g = S(0.46, 0, 0);
          ctx.fillStyle = '#7a5430';
          ctx.beginPath();
          ctx.ellipse(g[0], g[1] - 3.5, 5.2, 2.6, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillRect(g[0] - 5.2, g[1] - 7, 10.4, 3.6);
          ctx.fillStyle = '#9b7040';
          ctx.beginPath();
          ctx.ellipse(g[0], g[1] - 7, 5.2, 2.6, 0, 0, Math.PI * 2);
          ctx.fill();
          const iron = { top: '#6b707a', lit: '#4d5058', dark: '#34373e', stroke: 'rgba(10,10,14,0.7)' };
          orientedBox(ctx, S, fx, fy, 0.38, 0.54, -0.08, 0.08, 7, 8.6, iron);
          orientedBox(ctx, S, fx, fy, 0.42, 0.5, -0.045, 0.045, 8.6, 10.2, iron);
          orientedBox(ctx, S, fx, fy, 0.3, 0.62, -0.075, 0.075, 10.2, 12.4, { ...iron, top: '#8a909b' });
          const a0 = S(0.34, 0, 13);
          const a1 = S(0.56, 0, 13);
          const heat = 0.55 + 0.45 * (1 - Math.min(1, Math.abs(k - 0.58) * 2.4));
          const gl = ctx.createRadialGradient(c[0], c[1] - 7, 0.5, c[0], c[1] - 7, 13);
          gl.addColorStop(0, `rgba(255,170,70,${0.55 * heat})`);
          gl.addColorStop(1, 'rgba(255,120,30,0)');
          ctx.fillStyle = gl;
          ctx.fillRect(c[0] - 14, c[1] - 21, 28, 28);
          ctx.lineCap = 'round';
          ctx.strokeStyle = `rgb(255,${Math.round(120 + 90 * heat)},60)`;
          ctx.lineWidth = 2.4;
          ctx.beginPath();
          ctx.moveTo(a0[0], a0[1]);
          ctx.lineTo(a1[0], a1[1]);
          ctx.stroke();
          ctx.strokeStyle = '#55595f';
          ctx.lineWidth = 1.1;
          ctx.beginPath();
          ctx.moveTo(handL[0], handL[1]);
          ctx.lineTo(a0[0], a0[1]);
          ctx.stroke();
          // sparks just after the hammer lands
          const t = (k - 0.6) / 0.25;
          if (t > 0 && t < 1) {
            ctx.lineWidth = 1;
            for (let i = 0; i < 8; i++) {
              const ang = hashUnit(cyc, i, 7) * Math.PI * 2;
              const sp = 6 + hashUnit(cyc, i, 8) * 14;
              const r0 = sp * t * 0.5;
              const r1 = sp * t;
              const ox = c[0] + 4 * (hashUnit(cyc, i, 9) - 0.5);
              ctx.strokeStyle = `rgba(255,${200 - Math.round(t * 80)},90,${1 - t})`;
              ctx.beginPath();
              ctx.moveTo(ox + Math.cos(ang) * r0, c[1] - 11 + Math.sin(ang) * r0 * 0.6 + t * t * 8);
              ctx.lineTo(ox + Math.cos(ang) * r1, c[1] - 11 + Math.sin(ang) * r1 * 0.6 + t * t * 10);
              ctx.stroke();
            }
          }
          ctx.globalAlpha = 1;
        },
      });
      break;
    }
    case 'dig': {
      const c = S(0.34, 0, 0);
      const clay = a && a.data.stype === 'clay_pit';
      parts.push({
        d: c[2] - 0.02,
        draw: () => {
          ctx.globalAlpha = bt;
          ctx.fillStyle = clay ? '#7d4a2a' : '#3f2a18';
          ctx.beginPath();
          ctx.ellipse(c[0], c[1], 7 * sc, 3 * sc, 0, 0, Math.PI * 2);
          ctx.fill();
          const m = S(0.3, 0.2, 0);
          ctx.fillStyle = clay ? '#c47f4e' : '#6a4a2c';
          ctx.beginPath();
          ctx.ellipse(m[0], m[1] - 1, 5.4 * sc, 2.8 * sc, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = clay ? 'rgba(255,225,190,0.4)' : 'rgba(255,255,255,0.1)';
          ctx.beginPath();
          ctx.ellipse(m[0] - 1, m[1] - 2, 2.4 * sc, 1.2 * sc, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.globalAlpha = 1;
        },
      });
      break;
    }
    default:
      break;
  }
}

const SACK_TONES: Partial<Record<ItemKind, [string, string, string]>> = {
  offcuts: ['#d5b783','#a38252','#6d5436'],
  flour: ['#f5eddc', '#d9ceb4', '#a89f88'],
  charcoal: ['#4a4641', '#2e2b28', '#171513'],
  clay: ['#d99a68', '#b6764a', '#85502e'],
  ore: ['#6b6a76', '#4a4954', '#2c2b33'],
  stone: ['#c9c8bf', '#9a9a95', '#6e6e6a'],
};

/** Visible carried goods: logs and planks on the shoulder, sacks on the back, armfuls, a basket of food, a jar, tools on the belt and back. */
function drawCarried(
  ctx: CanvasRenderingContext2D,
  p: Person,
  parts: Part[],
  sc: number,
  lie: number,
  rig: Rig,
  toolKind: number,
  carry: number,
  jar: number,
  headC: V3,
  burden: number,
  simT: number,
  handL: V3,
  handR: V3,
  bodyD: number,
  shL: V3,
  shR: V3,
  shoulderC: V3,
  fx: number,
  fy: number,
  stature: number,
  child: boolean,
  shoulderGrip: ShoulderBeam | null,
  groundGrip: ShoulderBeam | null,
  groundD: number,
): void {
  const resting = lie > 0.5 || rig[R.SIT] >= 0.5 || groundGrip !== null;
  const inv = p.inv;
  const wood = inv.wood ?? 0;
  const planks = inv.planks ?? 0;
  const handles = inv.handles ?? 0;
  const food = (inv.berries ?? 0) + (inv.fruit ?? 0) + (inv.fish ?? 0) + (inv.grain ?? 0);
  const bread = inv.bread ?? 0;
  const water = inv.water ?? 0;
  const layout = carryLayout(inv);
  const show = (slot: string): boolean => layout.held === slot || layout.stowed === slot;
  const { dirx, diry } = screenForward(fx, fy);
  const facingViewer = fx + fy > 0;
  const sling = backSlingPoint(shoulderC, shR, dirx, diry);
  const slingD = backSlingDepth(bodyD, shoulderC[2], facingViewer);
  // In front of the shoulder when we see the back. Behind the head when the face is toward us,
  // so a front-facing speaker's beam is covered by the head instead of cutting the chin.
  const shoulderD = facingViewer ? Math.min(headC[2], shR[2]) - 0.2 : shR[2] + 0.01;

  const paintBeam = (beam: ShoulderBeam, n: number, width: number, color: string, edge: string, depth: number) => {
    parts.push({
      d: depth,
      draw: () => {
        ctx.lineCap = 'round';
        const px = -beam.uy;
        const py = beam.ux;
        for (let i = 0; i < n; i++) {
          const off = (i - (n - 1) / 2) * (width + 0.35);
          const ax = beam.butt[0] + px * off;
          const ay = beam.butt[1] + py * off;
          const bx = beam.tip[0] + px * off;
          const by = beam.tip[1] + py * off;
          ctx.strokeStyle = edge;
          ctx.lineWidth = width + 0.65;
          ctx.beginPath();
          ctx.moveTo(ax, ay);
          ctx.lineTo(bx, by);
          ctx.stroke();
          ctx.strokeStyle = color;
          ctx.lineWidth = width;
          ctx.beginPath();
          ctx.moveTo(ax, ay);
          ctx.lineTo(bx, by);
          ctx.stroke();
        }
      },
    });
  };
  const tuck = (n: number, width: number, color: string, edge: string) => {
    paintBeam(shoulderBeam(sling, shR[0] - shL[0], shR[1] - shL[1], dirx, diry, stature, 0.36), n, width, color, edge, slingD);
  };

  // One timber only: wood, else planks, else handles. The others stay in the pack.
  // Standing, it crosses the shoulder. A seat or a sleep lays that one bundle beside the feet.
  const timber = layout.held === 'wood' || layout.held === 'planks' || layout.held === 'handles' ? layout.held : null;
  if (timber) {
    const spec = timber === 'wood'
      ? { n: Math.min(3, Math.ceil(wood / 2)), width: 1.7 * sc, color: '#b0804c', edge: 'rgba(25,15,8,0.45)' }
      : timber === 'planks'
        ? { n: Math.min(3, Math.ceil(planks / 2)), width: 1.15 * sc, color: '#e3c58f', edge: 'rgba(60,38,14,0.4)' }
        : { n: Math.min(4, 2 + Math.ceil(handles / 3)), width: 1.05 * sc, color: '#d8ae78', edge: 'rgba(40,25,10,0.4)' };
    if (resting && groundGrip) paintBeam(groundGrip, spec.n, spec.width, spec.color, spec.edge, groundD + 0.02);
    else if (!resting && shoulderGrip) paintBeam(shoulderGrip, spec.n, spec.width, spec.color, spec.edge, shoulderD);
    else tuck(spec.n, spec.width, spec.color, spec.edge);
  }
  if (lie > 0.5) return;

  // ── on the back: the heaviest of the sacked goods, and only when that sack is the one load shown there ──
  let sackKind: ItemKind | null = null;
  let sackW = 0;
  if (show('sack')) {
    for (const k of ['stone', 'ore', 'charcoal', 'flour', 'offcuts'] as ItemKind[]) {
      const w = (inv[k] ?? 0) * (k === 'charcoal' ? 3 : k === 'flour' ? 2 : 1);
      if (w > sackW) {
        sackW = w;
        sackKind = k;
      }
    }
  }
  if (sackKind) {
    const kind = sackKind;
    const n = inv[kind] ?? 0;
    const tones = SACK_TONES[kind] ?? SACK_TONES.stone!;
    const sx = sling[0];
    const sy = sling[1] + stature * 0.06;
    parts.push({
      d: slingD,
      draw: () => {
        const r = (2.5 + Math.min(n, 4) * 0.4) * sc;
        ctx.fillStyle = 'rgba(25,20,15,0.4)';
        ctx.beginPath();
        ctx.ellipse(sx, sy, r + 0.6, r * 0.92 + 0.6, 0, 0, Math.PI * 2);
        ctx.fill();
        const g = ctx.createRadialGradient(sx - r * 0.3, sy - r * 0.4, 0.5, sx, sy, r);
        g.addColorStop(0, tones[0]);
        g.addColorStop(0.65, tones[1]);
        g.addColorStop(1, tones[2]);
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.ellipse(sx, sy, r, r * 0.9, 0, 0, Math.PI * 2);
        ctx.fill();
        if (kind !== 'stone') {
          ctx.fillStyle = tones[2];
          ctx.fillRect(sx - 1.6, sy - r * 0.9 - 1.1, 3.2, 1.8);
        }
        if (kind === 'ore') {
          ctx.fillStyle = '#e0a04a';
          ctx.fillRect(sx - 1.4, sy - 0.6, 1.1, 1);
          ctx.fillRect(sx + 0.6, sy + 1, 1, 0.9);
        }
      },
    });
  }

  // iron bars on the upper back, when the layout chose iron and nothing else is already on that spot
  if (show('iron')) {
    const n = Math.min(3, inv.iron ?? 0);
    const beam = shoulderBeam(sling, shR[0] - shL[0], shR[1] - shL[1], dirx, diry, stature, 0.28);
    paintBeam(beam, n, 1.15 * sc, '#a3a9b8', 'rgba(10,10,16,0.55)', slingD + 0.001);
  }

  // ── armfuls: the one chest load. A crate does not ride on top of planks. ──
  const chest = layout.held === 'bricks' || layout.held === 'clay' || layout.held === 'bread' || layout.held === 'crate';
  if (chest) {
    const bricks = inv.bricks ?? 0;
    const clay = inv.clay ?? 0;
    const box = cradleBox(handL, handR);
    const chestAlpha = Math.min(1, Math.max(carry, 0.35) * 1.4);
    if (layout.held === 'bricks' && bricks > 0) {
      const layers = Math.min(3, Math.ceil(bricks / 3));
      parts.push({
        d: layerDepth(bodyD, 'frontCarry'),
        draw: () => {
          ctx.globalAlpha = chestAlpha;
          ctx.fillStyle = '#b4573f';
          ctx.strokeStyle = 'rgba(50,20,12,0.55)';
          ctx.lineWidth = 0.8;
          tracePoly(ctx, headQuad([box.cx, box.cy], box.ux, box.uy, 3.2 * sc * layers, Math.max(4.2 * sc, box.halfW)));
          ctx.fill();
          ctx.stroke();
          ctx.globalAlpha = 1;
        },
      });
    } else if (layout.held === 'clay' && clay > 0) {
      const lumps = Math.min(3, Math.ceil(clay / 2));
      parts.push({
        d: layerDepth(bodyD, 'frontCarry'),
        draw: () => {
          ctx.globalAlpha = chestAlpha;
          for (let i = 0; i < lumps; i++) {
            const q = [box.cx + box.ux * (i - (lumps - 1) / 2) * 3.2, box.cy + box.uy * (i - (lumps - 1) / 2) * 3.2 - (i % 2) * 1.4];
            ctx.fillStyle = 'rgba(60,34,20,0.4)';
            ctx.beginPath();
            ctx.ellipse(q[0] + 0.5, q[1] + 1.2, 3.8 * sc, 2.6 * sc, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = i % 2 ? '#b97444' : '#c98557';
            ctx.beginPath();
            ctx.ellipse(q[0], q[1], 3.5 * sc, 2.7 * sc, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = 'rgba(255,225,190,0.5)';
            ctx.beginPath();
            ctx.ellipse(q[0] - 1, q[1] - 1, 1.5 * sc, 0.9 * sc, 0, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.globalAlpha = 1;
        },
      });
    } else if (layout.held === 'bread' && bread > 0) {
      const loaves = Math.min(5, bread);
      parts.push({
        d: layerDepth(bodyD, 'frontCarry'),
        draw: () => {
          ctx.globalAlpha = chestAlpha;
          // a cloth with loaves in it, between the hands
          const q = [box.cx, box.cy];
          ctx.fillStyle = '#e9e1cf';
          ctx.strokeStyle = 'rgba(80,70,50,0.5)';
          ctx.lineWidth = 0.7;
          ctx.beginPath();
          ctx.ellipse(q[0], q[1], 7 * sc, 3 * sc, Math.atan2(box.uy, box.ux), 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          for (let i = 0; i < loaves; i++) {
            const lx = q[0] + (i - (loaves - 1) / 2) * 3.3 * sc;
            ctx.fillStyle = '#c4863c';
            ctx.beginPath();
            ctx.ellipse(lx, q[1] - 2.4 - (i % 2) * 1.2, 2.9 * sc, 2 * sc, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = 'rgba(246,200,130,0.7)';
            ctx.beginPath();
            ctx.ellipse(lx - 0.7, q[1] - 3 - (i % 2) * 1.2, 1.4 * sc, 0.8 * sc, 0, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.globalAlpha = 1;
        },
      });
    } else if (layout.held === 'crate') {
      parts.push({
        d: layerDepth(bodyD, 'frontCarry'),
        draw: () => {
          ctx.globalAlpha = chestAlpha;
          ctx.fillStyle = '#c9a46c';
          ctx.strokeStyle = 'rgba(40,25,10,0.55)';
          ctx.lineWidth = 0.8;
          tracePoly(ctx, headQuad([box.cx, box.cy], box.ux, box.uy, 3.4 * sc, Math.max(4.4 * sc, box.halfW)));
          ctx.fill();
          ctx.stroke();
          ctx.globalAlpha = 1;
        },
      });
    }
  }

  // ── basket between the hands, with whatever food is in it ──
  const foodCols = [(inv.berries ?? 0) > 0 ? '#a8294f' : '', (inv.fruit ?? 0) > 0 ? '#e0723a' : '', (inv.grain ?? 0) > 0 ? '#d9b44a' : '', (inv.fish ?? 0) > 0 ? '#9ac1d4' : '', bread > 0 ? '#c4863c' : ''].filter(Boolean);
  const foodN = food + bread;
  if (layout.held === 'basket') {
    const box = cradleBox(handL, handR);
    const across = -box.uy;
    const up = box.ux;
    parts.push({
      d: layerDepth(bodyD, 'frontCarry'),
      draw: () => {
        const hw = Math.max(4.2 * sc, box.halfW);
        const c0 = box.cx;
        const c1 = box.cy;
        ctx.fillStyle = '#b98a4f';
        ctx.strokeStyle = 'rgba(70,45,20,0.6)';
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        ctx.moveTo(c0 - box.ux * hw - across * 2.2 * sc, c1 - box.uy * hw - up * 2.2 * sc);
        ctx.lineTo(c0 + box.ux * hw - across * 2.2 * sc, c1 + box.uy * hw - up * 2.2 * sc);
        ctx.lineTo(c0 + box.ux * hw * 0.82 + across * 3.4 * sc, c1 + box.uy * hw * 0.82 + up * 3.4 * sc);
        ctx.lineTo(c0 - box.ux * hw * 0.82 + across * 3.4 * sc, c1 - box.uy * hw * 0.82 + up * 3.4 * sc);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.strokeStyle = 'rgba(70,45,20,0.45)';
        ctx.beginPath();
        ctx.moveTo(c0 - box.ux * hw * 0.8, c1 - box.uy * hw * 0.8);
        ctx.lineTo(c0 + box.ux * hw * 0.8, c1 + box.uy * hw * 0.8);
        ctx.stroke();
        if (foodN > 0) {
          for (let i = 0; i < Math.min(5, foodN); i++) {
            ctx.fillStyle = foodCols[i % foodCols.length];
            const fx0 = c0 + box.ux * ((i - 2) * 1.6);
            const fy0 = c1 + box.uy * ((i - 2) * 1.6) - 2.2 * sc;
            ctx.beginPath();
            if (foodCols[i % foodCols.length] === '#c4863c') ctx.ellipse(fx0, fy0, 2.1 * sc, 1.5 * sc, 0, 0, Math.PI * 2);
            else ctx.arc(fx0, fy0, 1.7 * sc, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      },
    });
  } else if (layout.held === 'food' && foodN > 0) {
    const palm = shoulderGrip ? handL : handR;
    const dots = palmCluster(palm, Math.min(4, foodN), sc, child);
    parts.push({
      d: layerDepth(bodyD, 'frontHand'),
      draw: () => {
        for (let i = 0; i < dots.length; i++) {
          ctx.fillStyle = foodCols[i % foodCols.length] || '#a8294f';
          ctx.beginPath();
          ctx.arc(dots[i].x, dots[i].y, dots[i].r, 0, Math.PI * 2);
          ctx.fill();
        }
      },
    });
  }

  // ── water: a full jar on the head, or one jug on the opposite hip ──
  const hasJar = (inv.jar ?? 0) > 0;
  if (layout.held === 'jar' && hasJar) {
    const hx = headC[0];
    const hy = headC[1];
    parts.push({
      d: headC[2] + 0.04,
      draw: () => {
        ctx.globalAlpha = Math.min(1, Math.max(jar, 0.35) * 1.5);
        const wobble = Math.sin(simT * 7 + p.id) * 0.4 * burden;
        const top = hy - 6.2 * sc;
        // pad of cloth
        ctx.fillStyle = '#d9cfae';
        ctx.beginPath();
        ctx.ellipse(hx + wobble, top + 0.6, 3.6, 1.5, 0, 0, Math.PI * 2);
        ctx.fill();
        const g = ctx.createRadialGradient(hx - 1.5 + wobble, top - 5, 0.5, hx + wobble, top - 3, 6);
        g.addColorStop(0, '#e2a273');
        g.addColorStop(1, '#a8623a');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(hx - 2.2 + wobble, top);
        ctx.quadraticCurveTo(hx - 5.4 + wobble, top - 3.5, hx - 3 + wobble, top - 7);
        ctx.lineTo(hx - 1.8 + wobble, top - 9);
        ctx.lineTo(hx + 1.8 + wobble, top - 9);
        ctx.lineTo(hx + 3 + wobble, top - 7);
        ctx.quadraticCurveTo(hx + 5.4 + wobble, top - 3.5, hx + 2.2 + wobble, top);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = 'rgba(70,35,18,0.65)';
        ctx.lineWidth = 0.8;
        ctx.stroke();
        ctx.fillStyle = '#6d3f22';
        ctx.beginPath();
        ctx.ellipse(hx + wobble, top - 9, 2.4, 0.9, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
      },
    });
  }
  if ((layout.held === 'jug' || layout.stowed === 'jug') && (hasJar || water > 0)) {
    // Left hip, below the shoulder, so a plank on the right shoulder does not share the drawing.
    const hip: [number, number] = [shL[0], shL[1] + stature * 0.45];
    const v = hungVessel(hip, sc, child);
    const fill = hasJar ? '#b6703f' : '#6b8fb3';
    const neck = hasJar ? '#6d3f22' : '#4b6784';
    const edge = hasJar ? 'rgba(70,35,18,0.6)' : 'rgba(30,40,60,0.55)';
    parts.push({
      d: layerDepth(bodyD, 'frontHand'),
      draw: () => {
        ctx.fillStyle = fill;
        ctx.strokeStyle = edge;
        ctx.lineWidth = 0.6;
        ctx.beginPath();
        ctx.ellipse(v.x, v.y, v.rx, v.ry, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = neck;
        ctx.beginPath();
        ctx.ellipse(hip[0], hip[1], v.rx * 0.45, 0.5 * sc, 0, 0, Math.PI * 2);
        ctx.fill();
      },
    });
  }

  // One stowed tool on the back. A second axe stays in the pack.
  if (toolKind === 0 && show('tool')) {
    const gear: { color: string; head: string; len: number }[] = [];
    if ((inv.axe ?? 0) > 0) gear.push({ color: '#7a5434', head: '#bcbcb4', len: stature * 0.22 });
    else if ((inv.pick ?? 0) > 0) gear.push({ color: '#7a5434', head: '#bcbcb4', len: stature * 0.22 });
    else if ((inv.hoe ?? 0) > 0) gear.push({ color: '#7a5434', head: '#9a9890', len: stature * 0.22 });
    else if ((inv.saw ?? 0) > 0) gear.push({ color: '#c4c9d0', head: '', len: stature * 0.24 });
    else if ((inv.hammer ?? 0) > 0) gear.push({ color: '#7a5434', head: '#8f8f88', len: stature * 0.16 });
    if (gear.length > 0) {
      const blade = sackKind ? shL : shR;
      const anchor = sackKind ? backSlingPoint(shoulderC, shL, dirx, diry) : sling;
      const sx0 = blade[0] - shoulderC[0];
      const sy0 = blade[1] - shoulderC[1];
      const span = Math.hypot(sx0, sy0) || 1;
      parts.push({
        d: slingD,
        draw: () => {
          for (let i = 0; i < gear.length; i++) {
            const g = gear[i];
            const ox = (sx0 / span) * (i - (gear.length - 1) / 2) * 1.5;
            const oy = (sy0 / span) * (i - (gear.length - 1) / 2) * 1.5;
            const x = anchor[0] + ox;
            const y = anchor[1] + oy;
            const butt: [number, number] = [x, y + g.len];
            ctx.lineCap = 'round';
            ctx.strokeStyle = g.color;
            ctx.lineWidth = 1.15 * sc;
            ctx.beginPath();
            ctx.moveTo(x, y);
            ctx.lineTo(butt[0], butt[1]);
            ctx.stroke();
            if (g.head) {
              ctx.fillStyle = g.head;
              ctx.strokeStyle = 'rgba(30,30,30,0.45)';
              ctx.lineWidth = 0.5;
              tracePoly(ctx, headQuad([x, y], 0, 1, 1.05 * sc, 2 * sc));
              ctx.fill();
              ctx.stroke();
            }
          }
        },
      });
    }
  }
}
