// Mood: how a person is doing, summed from what has happened to them, and what that does to what they choose.
//
// Only in worlds with `settings.dynamics === 'rich'`; every function here is a no-op in any other world, which therefore behaves, is saved
// and is hashed exactly as before.
//
// A person has THOUGHTS: things weighing on them or lifting them for a while (was bitten, argued with someone, went hungry, was given
// something, lost someone). Each has a signed value that fades linearly to nothing over its duration. The same kind of thought is refreshed,
// not stacked; different kinds add up. Mood is a base from how well their needs are met plus the fresh thoughts, from -100 to 100.
//
// What mood does (the couplings, deliberately few and legible):
//  * what they pick: a low mood pulls people away from each other and from effortful work, toward rest and idling; a high mood the reverse
//    (moodWeight, applied when options are ranked, decision.ts)
//  * whether they quarrel: a low mood makes a contested resource more likely to turn into a row, a high one less (quarrelFactor)
// Survival options (eating, drinking, sleeping, fleeing, keeping warm) are never weighted by mood.
import { runsRulesVersion, WELLBEING_FROM } from './rulesversion';
import { CRITICAL, DAY } from './constants';
import { moodOf } from './needs';
import type { ActivityKind, Person, Thought, World } from './types';
import { appraiseThought } from './rules_327';
import { appraiseMemoryThought } from './rules_328';

export const isRich = (world: World): boolean => world.settings.dynamics === 'rich';

/** An experiment switch (kept beside the world, not in it: not saved, not hashed): with it off, moods are kept but change nothing (the lab uses it to tell mood from stakes). */
let effects = true;
export function setMoodEffects(on: boolean): void {
  effects = on;
}

const MAX_THOUGHTS = 14;
/** ticks between recomputations of a person's mood and the checks of their present condition */
export const MOOD_EVERY = 30;

export const hasWellbeing = (w: World) => isRich(w) && runsRulesVersion(w,WELLBEING_FROM);
const limits = { comfort:8, home:10, pride:10, recognition:8, bond:12, fun:10, relief:8 };
type Category = keyof typeof limits;
const minorKind = (kind: string) => kind.startsWith('pride:') || kind.startsWith('lift:');
/** Exported for observers (rules 327 mood accounting by source); behaviour unchanged. */
export function remaining(w: World,t: Thought) {
  if (t.kind==='lift:home:settled') return t.until>w.tick ? t.value : 0;
  return t.value*Math.max(0,Math.min(1,(t.until-w.tick)/Math.max(1,t.until-t.since)));
}

// Earlier entries have priority. Use the identical allocation for the card and the decision level.
export function allocation(w: World, thoughts: Thought[]) {
  const room = {...limits};
  let total = 25;
  return thoughts.map(t=>{
    const raw = remaining(w,t);
    if (!minorKind(t.kind)) return raw;
    const cat = (t.kind.startsWith('pride:')?'pride':t.kind.split(':')[1]) as Category;
    const points = Math.min(raw,room[cat]??0,total);
    room[cat]-=points;
    total-=points;
    return points;
  });
}

export function lift(w: World,p: Person,cat: Category,key: string,base: number,ticks: number,why: string,
                     trait?: keyof Person['traits'], cooldown = ticks, participant?: number): boolean {
  if (!hasWellbeing(w) || !p.alive || base<=0) return false;
  const kind='lift:'+cat+':'+key;
  if ((p.cooldowns[kind]??0)>w.tick) return false;
  const value=Math.round(base*(trait ? .7+.6*p.traits[trait] : 1)*10)/10;
  if (!admit(w,p,kind,value)) return false;
  think(w,p,kind,value,ticks,why,participant);
  if (cooldown>0) p.cooldowns[kind]=w.tick+cooldown;
  return true;
}

function admit(w:World,p:Person,kind:string,value:number) {
  const m=p.mood;
  if (!m) return true;
  const live=m.thoughts.filter(t=>t.until>w.tick);
  const old=live.find(t=>t.kind===kind);
  if (old && remaining(w,old)>=value) return false;
  if (!old && live.length>=MAX_THOUGHTS) {
    const weak=live.filter(t=>minorKind(t.kind)&&remaining(w,t)<value)
      .sort((a,b)=>remaining(w,a)-remaining(w,b)||a.since-b.since)[0];
    if (!weak) return false;
    live.splice(live.indexOf(weak),1);
  }
  m.thoughts=live;
  return true;
}

function level(world: World, p: Person): number {
  const m = p.mood;
  let sum = (moodOf(p) - 70) * 0.5;
  if (m && hasWellbeing(world)) {
    const values=allocation(world,m.thoughts);
    let extra=0;
    m.thoughts.forEach((t,i)=>{if(minorKind(t.kind))extra+=values[i];else sum+=values[i]});
    const bounded=(n:number)=>Math.max(-100,Math.min(100,Math.round(n*10)/10));
    if (extra) m.withoutPride=bounded(sum);
    else delete m.withoutPride;
    return bounded(sum+extra);
  }
  let pride = 0;
  if (m) {
    for (const t of m.thoughts) {
      const span = Math.max(1, t.until - t.since);
      const left = (t.until - world.tick) / span;
      if (left > 0) {
        const points = t.value * Math.min(1, left);
        if (t.kind.startsWith('pride:')) pride += points;
        else sum += points;
      }
    }
  }
  const clamp = (v: number) => Math.max(-100, Math.min(100, Math.round(v * 10) / 10));
  if (m && pride) m.withoutPride = clamp(sum);
  else if (m?.withoutPride !== undefined) delete m.withoutPride;
  // Achievement is currently the sole new category.
  return clamp(sum + Math.min(25, Math.min(10, pride)));
}

/** End a short-lived thought as soon as its cause ends, including its cached effect on ranking. */
export function endThought(w: World, p: Person, kind: string): void {
  const m = p.mood;
  if (!m) return;
  const i = m.thoughts.findIndex(t => t.kind === kind);
  if (i < 0) return;
  m.thoughts.splice(i, 1);
  m.level = level(w, p);
}

/** Give a person a thought. Same `kind` replaces the earlier one (it is renewed, not doubled). */
export function think(world: World, p: Person, kind: string, value: number, ticks: number, why: string, participant?: number): void {
  if (!isRich(world) || !p.alive) return;
  const m = (p.mood ??= { level: 0, thoughts: [] });
  const t: Thought = { kind, value, since: world.tick, until: world.tick + ticks, why };
  const i = m.thoughts.findIndex((x) => x.kind === kind);
  // If a legacy thought needs its original seat back, sacrifice pride first.
  const minor = i < 0 && m.thoughts.length >= MAX_THOUGHTS ? m.thoughts.findIndex(x => minorKind(x.kind)) : -1;
  const displaced = minor < 0 ? 0 : minor;
  world.hooks?.onThoughtChange?.(p, t, i >= 0 ? m.thoughts[i] : m.thoughts.length >= MAX_THOUGHTS ? m.thoughts[displaced] : undefined);
  if (i >= 0) m.thoughts[i] = t;
  else {
    m.thoughts.push(t);
    if (m.thoughts.length > MAX_THOUGHTS) m.thoughts.splice(displaced, 1);
  }
  m.level = level(world, p);
  appraiseThought(world, p, kind, value, why, participant); // rules 327: an outcome whose cause names an area becomes one appraisal record
  appraiseMemoryThought(world, p, kind, value, why, participant); // rules 328: a loss, a birth or a narrow escape is remembered with no area
}

export function prideThought(w: World, p: Person, kind: string, value: number, why: string): void {
  if (!value || !isRich(w) || !p.alive) return;
  if (hasWellbeing(w)) {
    value=Math.round(value*(.7+.6*p.traits.diligence)*10)/10;
    if(admit(w,p,kind,value)) think(w,p,kind,value,DAY,why);
    return;
  }
  const m = p.mood;
  if (m) {
    const active = m.thoughts.filter(t => t.until > w.tick);
    const old = active.find(t => t.kind === kind);
    if (old ? old.value * (old.until - w.tick) / DAY >= value : active.length >= MAX_THOUGHTS) return;
    m.thoughts = active;
  }
  think(w,p,kind,value,DAY,why);
}

/** Called for each person every tick in a rich world; does its work every MOOD_EVERY ticks. */
export function updateMood(world: World, p: Person): void {
  if (!isRich(world) || (world.tick + p.id) % MOOD_EVERY !== 0) return;
  const m = (p.mood ??= { level: 0, thoughts: [] });
  m.thoughts = m.thoughts.filter((t) => t.until > world.tick);
  const n = p.needs;
  // present conditions keep renewing their thought for as long as they last, and fade after
  if (n.hunger < CRITICAL.hunger) think(world, p, 'hungry', -20, DAY, 'has gone hungry');
  if (n.thirst < CRITICAL.thirst) think(world, p, 'thirsty', -24, DAY, 'has gone thirsty');
  if (n.warmth < 20) think(world, p, 'cold', -10, DAY / 2, 'is cold');
  if (n.safety < 35) think(world, p, 'afraid', -12, DAY / 2, 'is frightened');
  if (p.health < 60) think(world, p, 'hurt', -12, DAY, 'is hurt');
  m.level = level(world, p);
}

const SOCIAL: ReadonlySet<ActivityKind> = new Set(['socialize', 'converse', 'visit', 'host_meal', 'attend_meal', 'attend', 'give', 'care']);
const EFFORT: ReadonlySet<ActivityKind> = new Set(['build', 'haul', 'repair', 'craft', 'till', 'plant', 'tend', 'harvest', 'gather', 'operate', 'tool_work', 'cart_haul', 'plan_site', 'explore', 'hunt', 'butcher', 'gear_work', 'animal_work']);
const IDLE: ReadonlySet<ActivityKind> = new Set(['rest', 'wander']);

/** A factor on an option's utility: below 1 for the things a low mood puts off, above 1 for what it favours. 1 for everything else. */
export function moodWeight(p: Person, kind: ActivityKind): number {
  const m = p.mood;
  if (!m || !effects) return 1;
  const x = m.level / 100;
  if (SOCIAL.has(kind)) return 1 + 0.6 * x;
  if (EFFORT.has(kind)) return 1 + 0.3 * x;
  if (IDLE.has(kind)) return 1 - 0.5 * x;
  return 1;
}

/** How much likelier (above 1) or less likely (below 1) this person is to let a contested resource become a row. */
export function quarrelFactor(world: World, p: Person): number {
  if (!isRich(world) || !p.mood || !effects) return 1;
  return 1 - 0.7 * (p.mood.level / 100);
}

/** What is weighing on, or lifting, a person, most important first (for the inspector). */
export function thoughtsOf(world: World, p: Person): { why: string; value: number }[] {
  if (hasWellbeing(world)) {
    const active=(p.mood?.thoughts??[]).filter(t=>t.until>world.tick);
    const values=allocation(world,active);
    return active.map((t,i)=>({
      why: t.why+(minorKind(t.kind)?' ('+Math.ceil((t.until-world.tick)*24/DAY)+'h left)':''),
      value: Math.round(values[i]*10)/10
    })).sort((a,b)=>Math.abs(b.value)-Math.abs(a.value));
  }
  return (p.mood?.thoughts ?? [])
    .filter((t) => t.until > world.tick)
    .map((t) => ({ why: t.kind.startsWith('pride:') ? t.why + ' (' + Math.ceil((t.until-world.tick)*24/DAY) + 'h left)' : t.why, value: Math.round(t.value * Math.min(1, (t.until - world.tick) / Math.max(1, t.until - t.since)) * 10) / 10 }))
    .sort((a, b) => Math.abs(b.value) - Math.abs(a.value));
}

/** A death weighs on those close to the one who died: partner, child and parent most, then siblings, the household, then friends. */
export function mourn(world: World, dead: Person): void {
  if (!isRich(world)) return;
  for (const q of world.persons) {
    if (!q.alive || q === dead) continue;
    const r = q.relations[dead.id];
    const kin = r?.kin ?? '';
    let v = 0;
    if (kin === 'partner' || kin === 'child') v = -50;
    else if (kin === 'parent') v = -35;
    else if (kin === 'sibling') v = -25;
    else if (q.hhId === dead.hhId) v = -15;
    else if (r && r.affinity > 50) v = -8;
    if (v) think(world, q, 'lost:' + dead.id, v, Math.round(DAY * (v <= -35 ? 5 : 3)), `${dead.name} has died`);
  }
}
