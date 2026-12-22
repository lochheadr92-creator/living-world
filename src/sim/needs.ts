import {hasNourishment,spendNourishment} from './nourishment';
import { earlierCompanyBands } from './quiet_company';
import {clothingWarmth} from './clothing';
import {hearthWarmth} from './hearth';
import { DRIVE_BANDS, ENERGY_RATE, REST_RECOVER, SLEEP_RECOVER, SOCIAL_RATE } from './constants';
import { SLEEP_WARMTH } from './cold_waking';
import { hungerRate, thirstRate } from './metabolism';
import { nearLitFire } from './perception';
import { stageOf } from './people';
import { elderFactor } from './life';
import { isThreat } from './wildlife';
import { hasHabitation, indoorHome } from './habitation';
import { hasHomeProtection, homeProtection } from './rules_340';
import { openRoofsOf } from './registry';
import { runsRulesVersion } from './rulesversion';
import type { NeedKey, Person, Stage, World } from './types';
import { clamp, hyp } from './util';

/** 0..100 pressure a need puts on decisions (0 = comfortable). */
export function drive(level: number, key: NeedKey, world?: World): number {
  let [t1, t2] = DRIVE_BANDS[key];
  // version 9: people tolerate a little cold before the warmth drive starts (a band 46 -> 26 instead of 52 -> 30)
  if (world && key === 'warmth' && runsRulesVersion(world, 9)) [t1, t2] = [46, 26];
  // rules 284 (quiet_company.ts, part earlier): the want of company draws a person before they are lonely
  if (world && key === 'social') [t1, t2] = earlierCompanyBands(world) ?? [t1, t2];
  if (level >= t1) return 0;
  if (level >= t2) return (60 * (t1 - level)) / (t1 - t2);
  return 60 + (40 * (t2 - Math.max(0, level))) / t2;
}

/** Equilibrium with current protection. A forecast never applies the per-tick change. */
export function warmthTarget(world: World, sh: Pick<Shelter, 'cover' | 'bonus'>, fire: number, hearth: number, clothing: number): number {
  const w = world.weather;
  const wet = w.rain * 3.6 * (1 - sh.cover);
  const eff = w.temp + 2 + sh.bonus + fire + hearth + clothing - wet;
  return clamp(50 + (eff - 10) * 5, 0, 100);
}

export interface Shelter {
  /** warmth bonus in degrees */
  bonus: number;
  /** 0..1 protection against rain/wind */
  cover: number;
  kind: 'none' | 'lean_to' | 'hut';
}

/** Cover at a position: huts keep rain and cold out, lean-tos help a bit. Poorly kept buildings protect less. */
export function shelterAt(world: World, x: number, y: number, person?: Person): Shelter {
  const room = person ? indoorHome(world, person) : null;
  if (room) {
    if (hasHomeProtection(world)) return homeProtection(room);
    const q = room.condition < 30 ? 0.5 : 1;
    return { bonus: (room.type === 'house' ? 14 : 10) * q, cover: q, kind: 'hut' };
  }
  let bonus = 0;
  let cover = 0;
  let kind: Shelter['kind'] = 'none';
  // Nobody asked about here is indoors (a room was answered above), so where homes have an inside they shelter nobody outside it.
  const closed = hasHabitation(world);
  for (const b of closed ? openRoofsOf(world) : world.buildings) {
    if (b.type === 'hut' || b.type === 'house' || b.type === 'hall') {
      const d = hyp(x - (b.x + b.w / 2), y - (b.y + b.h / 2));
      if (d < (b.type === 'hall' ? 3.2 : 2.4)) {
        const q = b.condition < 30 ? 0.5 : 1;
        const base = b.type === 'house' ? 14 : b.type === 'hall' ? 9 : 10;
        if (base * q > bonus) {
          bonus = base * q;
          cover = (b.type === 'hall' ? 0.85 : 1) * q;
          kind = 'hut';
        }
      }
    } else if (b.type === 'lean_to') {
      const d = hyp(x - (b.x + 0.5), y - (b.y + 0.5));
      if (d < 1.9) {
        const q = b.condition < 30 ? 0.5 : 1;
        if (5 * q > bonus) {
          bonus = 5 * q;
          cover = 0.55 * q;
          kind = 'lean_to';
        }
      }
    }
  }
  return { bonus, cover, kind };
}

export function fireWarmth(world: World, x: number, y: number): number {
  const f = nearLitFire(world, x, y, 4.6);
  if (!f) return 0;
  const d = hyp(f.x + 0.5 - x, f.y + 0.5 - y);
  // version 9: a fire at close range warms like a hut wall (13 degrees) instead of half a lean-to (9); in a light cold
  // spell it now lifts the equilibrium target to the same comfort a lean-to's bonus did, so warming up takes fewer ticks
  const peak = runsRulesVersion(world, 9) ? 13 : 9;
  return peak * (1 - d / 4.8);
}

function isHeavyWork(kind: string): boolean {
  return kind === 'animal_work' || kind === 'gear_work' || kind === 'butcher' || kind === 'gather' || kind === 'build' || kind === 'till' || kind === 'harvest' || kind === 'repair' || kind === 'haul' || kind === 'craft';
}

/** Shared age and climate multiplier for food and water demand. */
export function demandMultiplier(world: World, stage: Stage): number {
  return (stage === 'child' ? 0.85 : 1) * (world.settings.harsh ? 1.18 : 1);
}

export function updateNeeds(world: World, p: Person): void {
  const n = p.needs;
  const stage = stageOf(world, p);
  const a = p.activity;
  const sleeping = p.pose === 'sleep';
  const resting = p.pose === 'sit' && (!a || a.kind === 'rest' || a.kind === 'warm');
  const heavy = !!a && a.phase === 'work' && isHeavyWork(a.kind);
  const running = p.pose === 'run';
  const w = world.weather;

  // hunger / thirst
  const kidMul = demandMultiplier(world, stage);
  const foodDemand = hungerRate(world) * kidMul * (sleeping ? 0.55 : heavy ? 1.25 : running ? 1.3 : 1); // rules 195: the base rate is the world's (metabolism.ts)
  n.hunger -= foodDemand;
  let starvationFraction=1;
  if(hasNourishment(world)){const deficit=Math.max(0,-n.hunger),covered=spendNourishment(world,p,deficit,'shortage');if(deficit>0)starvationFraction=1-covered/deficit;}
  world.hooks?.onFoodDemand?.(p, stage, foodDemand, Math.max(0, -n.hunger) * starvationFraction);
  const heat = Math.max(0, w.temp - 19) * 0.04;
  n.thirst -= thirstRate(world) * kidMul * (sleeping ? 0.6 : heavy ? 1.3 : running ? 1.4 : 1) * (1 + heat);

  // warmth
  const sh = shelterAt(world, p.x, p.y, p);
  const fire = indoorHome(world, p) ? 0 : fireWarmth(world, p.x, p.y);
  const target = warmthTarget(world, sh, fire, hearthWarmth(world, p), clothingWarmth(world, p));
  const thermalChange = (target - n.warmth) * 0.006;
  n.warmth += thermalChange < 0 ? thermalChange * (world.settings.experiment?.runtime.warmthLoss ?? 1) : thermalChange;
  if (p.taskExperience?.coldWake !== undefined && n.warmth >= SLEEP_WARMTH) delete p.taskExperience.coldWake;

  // energy
  if (sleeping) {
    const comfort = 0.72 + 0.28 * sh.cover + (fire > 0 ? 0.08 : 0);
    n.energy += SLEEP_RECOVER * comfort * (0.7 + 0.3 * clamp(n.warmth / 60, 0, 1));
  } else if (resting) {
    n.energy += REST_RECOVER;
  } else {
    n.energy -= (world.settings.experiment?.runtime.fatigueAccumulation ?? 1) * ENERGY_RATE * (heavy ? 1.35 : running ? 1.5 : 1) * (stage === 'child' ? 0.8 : stage === 'elder' ? 1.15 : 1);
  }

  // safety
  let safetyTarget = 84;
  const hurtRecently = world.tick - (p.cooldowns.hurt ?? -9999) < 700;
  let nearThreat = 99;
  for (const s of p.seen) if (isThreat(world, s)) nearThreat = Math.min(nearThreat, hyp(s.x - p.x, s.y - p.y));
  if (nearThreat < 14) safetyTarget -= 70 * (1 - nearThreat / 14);
  const dangers = p.bykind.danger;
  if (dangers) for (let i = 0; i < dangers.length; i++) {
    const b = p.beliefs[dangers[i]];
    if (b.amount > 0 && world.tick - b.seen < 500) {
      const d = hyp(b.x - p.x, b.y - p.y);
      if (d < 14) safetyTarget -= 22 * (1 - d / 14) * (0.6 + 0.8 * p.traits.caution);
    }
  }
  if (hurtRecently) safetyTarget -= 22;
  if (world.light < 0.3) {
    let companions = 0;
    for (const s of p.seen) if (s.ent === 'person' && hyp(s.x - p.x, s.y - p.y) < 5) companions++;
    if (!fire && sh.kind !== 'hut') safetyTarget -= (companions >= 2 ? 6 : 18) * (0.6 + 0.8 * p.traits.caution);
  }
  if (w.storm > 0.5 && sh.cover < 0.5) safetyTarget -= 24 * (0.6 + 0.8 * p.traits.caution);
  if (fire > 0) safetyTarget += 8;
  if (sh.kind === 'hut') safetyTarget += 10;
  safetyTarget = clamp(safetyTarget, 0, 100);
  n.safety += (safetyTarget - n.safety) * (safetyTarget < n.safety ? 0.08 : 0.02);

  // social
  n.social -= (world.settings.experiment?.runtime.socialDecay ?? 1) * SOCIAL_RATE * (0.55 + 0.9 * p.traits.sociability) * (sleeping ? 0.3 : 1);
  if (!sleeping) {
    let near = 0;
    for (const s of p.seen) {
      if (s.ent !== 'person') continue;
      if (hyp(s.x - p.x, s.y - p.y) < 4.5) near++;
    }
    if (near > 0) n.social += 0.0035 * Math.min(near, 3);
  }

  n.hunger = clamp(n.hunger, 0, 100);
  n.thirst = clamp(n.thirst, 0, 100);
  n.energy = clamp(n.energy, 0, 100);
  n.warmth = clamp(n.warmth, 0, 100);
  n.safety = clamp(n.safety, 0, 100);
  n.social = clamp(n.social, 0, 100);

  // health
  let dh = 0;
  if (n.hunger <= 0) dh -= 0.022*starvationFraction;
  if (n.thirst <= 0) dh -= 0.05;
  if (n.warmth <= 6) dh -= 0.035;
  if (n.energy <= 0) dh -= 0.01;
  if (dh === 0 && n.hunger > 40 && n.thirst > 40 && n.warmth > 35) dh = sleeping ? 0.03 : resting ? 0.02 : 0.009;
  // an elder mends slower (rich only; 1 otherwise)
  if (dh > 0 && stage === 'elder') dh *= elderFactor(world, p);
  if(dh>0&&hasNourishment(world))dh=spendNourishment(world,p,Math.max(0,Math.min(dh,100-p.health)),'recovery');
  // Only deprivation damage stops at one health. A prior injury below one is never healed by this floor.
  const floor = dh < 0 && world.settings.experiment?.runtime.lethalNeeds === false ? Math.min(p.health, 1) : 0;
  p.health = clamp(p.health + dh, floor, 100);
}

/** Single number for UI: how well is this person doing right now? */
export function moodOf(p: Person): number {
  const n = p.needs;
  const worst = Math.min(n.hunger, n.thirst, n.energy, n.warmth, n.safety);
  const avg = (n.hunger + n.thirst + n.energy + n.warmth + n.safety + n.social) / 6;
  return clamp(avg * 0.6 + worst * 0.4, 0, 100);
}
