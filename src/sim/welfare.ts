import { markFailure } from './failure_lessons';
import { hasReviewFix } from './review_fixes';
import { FARM_FOODS } from './constants';
import { noteFed } from './child_feeding';
import {hasPromiseExpectations} from './promise_expectations';
import { onLookedInOnBereaved } from './lifechanges';
import { hasGriefSitting } from './kin_scenes';
import { griefSitOption } from './grief_sit';
import { hasPracticalCare, watchTick } from './responsibilities';
import { birthHelpWork, onLookedInOnMother } from './birth_help';
import {restoreWatchProgress} from './care_handback';
import { faceToward, newActivity, registerHandler } from './activities';
import type { WorkResult } from './activities';
import { DAY, workRules } from './constants';
import { carryCap, isAdultWorker, isDependent } from './people';
import { seemsDependent } from './known_people';
import { isRich } from './mood';
import { runsRulesVersion } from './rulesversion';
import { addEvent, addLog } from './events';
import { transfer } from './economy';
import { Scorer, addBlocked, addOption, eta, pen, traitMods, whereIs } from './optutil';
import type { Ctx } from './optutil';
import { knowsDeath } from './death_knowledge';
import { hasKnownWorry } from './known_worry';
import { hasKnownWelfare, knownDependent } from './known_welfare';
import { fetchBegin, fetchEnd, fetchWork, hasFetchData } from './fetch_home';
import { personById } from './registry';
import { PARENT_UNSEEN, noteParentVisit, parentsLeft } from './leaving_home';
import { isFood, onGift, surplusOf } from './social';
import type { Concern, ItemKind, Items, Person, World } from './types';

import { hyp } from './util';
/**
 * Looking after each other.
 *
 * A worry about someone exists only because the worrier saw them in a bad way, or was told by someone who had (with the
 * original sighting's age carried along). Nobody knows about an injury, a hunger or a death they have not seen or been
 * told of. A worry leads to a visit only if the worrier can actually do something (they carry food or water, are not in need
 * themselves, and are close enough to the person to care); the visit looks at how things really are — if help is needed,
 * the supplies change hands; if not, the worry is dropped and nobody checks on that person again for a while.
 */
export const MAX_CONCERNS = 6;
export const CONCERN_LIFE = Math.round(DAY * 0.7);
export const CHECK_COOLDOWN = Math.round(DAY * 0.6);
/** how long a sighting of a grown person who was hungry, thirsty or cold stays worth walking over for: by then they will have seen to it themselves */
export const SELF_FIX_WINDOW = 480;

const KIND_WORD: Record<Concern['kind'], string> = { hungry: 'hungry', thirsty: 'thirsty', cold: 'cold', hurt: 'hurt', tired: 'worn out', missing: 'out of sight', bereaved: 'bereaved', newborn: 'with a new baby' };

/** a worry about someone who can look after themselves, over a need they will have met by now */
function outOfDate(world: World, c: Concern, subject: Person | undefined, knower?: Person): boolean {
  if (knower && hasKnownWorry(world) && (!subject || !subject.alive)) {
    if (world.tick - c.seen >= CONCERN_LIFE) return true;
    return knowsDeath(knower, c.about);
  }
  if (!subject) return true;
  const age = world.tick - c.seen;
  if (age >= CONCERN_LIFE) return true;
  const known = hasKnownWelfare(world); // rules 179: what the worrier knows of someone out of sight, not their live life event or health
  if (c.kind === 'newborn') return false; // rules 261 (birth_help.ts): kept for the concern's life, whatever she looks like now
  if (c.kind === 'bereaved') return known ? false : !subject.lifeEvent || subject.lifeEvent.kind !== 'bereaved';
  return c.kind !== 'hurt' && c.kind !== 'missing' && age > SELF_FIX_WINDOW && !(known ? knownDependent(world, subject, c) : isDependent(world, subject));
}

/** Called now and then for each person: note anyone in view who looks to be in a bad way, and let go of worries that are out of date. */
export function noteConcerns(world: World, p: Person): void {
  const tick = world.tick;
  p.concerns = p.concerns.filter((c) => !outOfDate(world, c, personById(world, c.about), p));
  for (const s of p.seen) {
    if (s.ent !== 'person') continue;
    const have = p.concerns.find((c) => c.about === s.id);
    if (have && have.kind === 'bereaved' && hasGriefSitting(world)) continue; // rules 263 (grief_sit.ts): seeing them again, well enough, settles no worry of this kind: the sit is for being with them
    const kind: Concern['kind'] | null = s.hurt ? 'hurt' : s.thirsty ? 'thirsty' : s.hungry ? 'hungry' : null;
    if (!kind) {
      // they are fine now: whatever worry there was is settled by what was just seen
      if (have && have.seen < tick && have.kind !== 'newborn') p.concerns = p.concerns.filter((c) => c.about !== s.id); // rules 261: a look-in after a birth is not settled by seeing her well
      continue;
    }
    if (have) {
      have.kind = kind;
      have.seen = tick;
      have.src = 'seen';
      have.from = p.id;
    } else {
      p.concerns.push({ about: s.id, kind, seen: tick, src: 'seen', from: p.id, checked: -99999 });
      if (p.concerns.length > MAX_CONCERNS) p.concerns.sort((a, b) => b.seen - a.seen), (p.concerns.length = MAX_CONCERNS);
    }
  }
}

/** A worry passed on: the listener keeps the original sighting's time and who first saw it. */
export function shareConcerns(world: World, S: Person, L: Person): number {
  let n = 0;
  for (const c of S.concerns) {
    if (c.about === L.id || c.about === S.id) continue;
    if (c.kind === 'missing') continue;
    if (world.tick - c.seen > CONCERN_LIFE * 0.7) continue;
    // worth saying only if the listener would care: family, housemate, or a friend of the person
    const subject = personById(world, c.about);
    if (!hasKnownWorry(world)) {
      if (!subject || outOfDate(world, c, subject)) continue;
    } else if (outOfDate(world, c, subject, L)) continue;
    const living = subject && subject.alive ? subject : undefined;
    const name = hasKnownWorry(world) ? (living?.name ?? world.deceased.find((d) => d.id === c.about)?.name) : subject!.name;
    if (!name) continue;
    const rel = L.relations[c.about];
    const sameHouse = hasKnownWorry(world) ? (!!living && living.hhId === L.hhId) : subject!.hhId === L.hhId;
    const cares = sameHouse || !!rel?.kin || (rel?.affinity ?? 0) >= 15;
    if (!cares) continue;
    if (L.concerns.some((x) => x.about === c.about && x.seen >= c.seen)) continue;
    L.concerns = L.concerns.filter((x) => x.about !== c.about);
    const first = hasReviewFix(world, 'witness') ? c.first ?? (c.src === 'seen' ? c.from : undefined) : undefined;
    L.concerns.push({ about: c.about, kind: c.kind, seen: c.seen, src: 'told', from: S.id, checked: -99999, ...(first ? { first } : {}) });
    if (L.concerns.length > MAX_CONCERNS) L.concerns.sort((a, b) => b.seen - a.seen), (L.concerns.length = MAX_CONCERNS);
    addLog(world, L, 'social', `${S.name} told me ${name} ${c.kind === 'newborn' ? 'has a new baby' : `looked ${KIND_WORD[c.kind]}`} not long ago.`);
    n++;
    break;
  }
  return n;
}

function suppliesFor(world: World, p: Person, kind: Concern['kind']): Items | null {
  const items: Items = {};
  if (kind === 'hungry' || kind === 'hurt') {
    for (const k of ['bread', 'meat', 'fish', 'fruit', 'grain', 'berries', 'dried_fish', 'smoked_fish', 'dried_meat', 'smoked_meat', 'rendered_fat', ...FARM_FOODS] as ItemKind[]) {
      const sur = surplusOf(world, p, k);
      if (sur >= 1) {
        items[k] = Math.min(sur, 2);
        break;
      }
    }
  }
  if (kind === 'thirsty' || kind === 'hurt') {
    if (surplusOf(world, p, 'water') >= 1) items.water = 1;
  }
  return Object.keys(items).length ? items : null;
}

export function welfareOptions(ctx: Ctx): void {
  const { world, p } = ctx;
  if (ctx.stage === 'child' || !workRules(world.settings.scene)) return;
  if (ctx.drives.hunger > 30 || ctx.drives.thirst > 30 || ctx.drives.energy > 45 || ctx.criticals.length) return;
  const tm = traitMods(p);
  // dependents that nobody has laid eyes on for a good while are worth a look (the inspector asking works on a copy of what they
  // are worried about, so that looking at them does not add a worry they would not otherwise have had yet)
  const concerns = ctx.observer ? [...p.concerns] : p.concerns;
  for (const d of ctx.dependents) {
    const wh = p.whereabouts[d.id];
    const unseen = !wh || world.tick - wh.tick > 1100;
    const known = concerns.some((c) => c.about === d.id);
    if (unseen && !known && (p.cooldowns['check' + d.id] ?? 0) <= world.tick) concerns.push({ about: d.id, kind: 'missing', seen: world.tick - 600, src: 'seen', from: p.id, checked: -99999 });
  }
  // rules 359 (leaving_home.ts): so are the parents somebody left when they set up a home of their own
  const left = parentsLeft(world, p);
  for (const id of left) {
    if (knowsDeath(p, id)) continue;
    const wh = p.whereabouts[id];
    if (world.tick - Math.max(wh?.tick ?? 0, p.leavingHome!.ended!) > PARENT_UNSEEN && !concerns.some((c) => c.about === id) && (p.cooldowns['check' + id] ?? 0) <= world.tick) concerns.push({ about: id, kind: 'missing', seen: world.tick - 600, src: 'seen', from: p.id, checked: -99999 });
  }
  if (concerns.length > MAX_CONCERNS) concerns.length = MAX_CONCERNS;
  for (const c of concerns) {
    const subject = personById(world, c.about);
    const living = subject && subject.alive ? subject : undefined;
    if (!living && !hasKnownWorry(world)) continue;
    if (hasKnownWorry(world) && knowsDeath(p, c.about)) continue;
    const name = living?.name ?? world.deceased.find((d) => d.id === c.about)?.name;
    if (!name) continue;
    if ((p.cooldowns['check' + c.about] ?? 0) > world.tick) {
      continue;
    }
    if (outOfDate(world, c, subject, p)) continue;
    // already in sight: the ordinary offering and caring options deal with it
    if (ctx.seenPersons.some((s) => s.id === c.about) && !(c.kind === 'bereaved' && hasGriefSitting(world))) continue; // rules 263: a sit may be made beside somebody already in sight
    const rel = p.relations[c.about];
    const kin = !!rel?.kin || (!!living && living.hhId === p.hhId);
    const dependent = !!living && (hasKnownWelfare(world) ? knownDependent(world, living, c) : isDependent(world, living));
    const aff = rel?.affinity ?? 0;
    const cares = kin || aff >= 15 || (dependent && p.traits.generosity > 0.6);
    if (!cares) {
      addBlocked(ctx, 'visit', `Check on ${name}`, c.about, 'they are not close enough to go looking', 'care');
      continue;
    }
    const supplies = c.kind === 'missing' && left.includes(c.about) ? suppliesFor(world, p, 'hurt') : c.kind === 'missing' || c.kind === 'bereaved' || c.kind === 'newborn' ? null : suppliesFor(world, p, c.kind);
    if (c.kind !== 'missing' && c.kind !== 'bereaved' && c.kind !== 'newborn' && !supplies) {
      addBlocked(ctx, 'visit', `Bring something to ${name}`, c.about, `has nothing to spare for someone ${KIND_WORD[c.kind]}`, 'care');
      continue;
    }
    const loc = whereIs(ctx, c.about, 0);
    if (!loc) {
      addBlocked(ctx, 'visit', `Check on ${name}`, c.about, 'does not know where they are', 'care');
      continue;
    }
    const age = world.tick - c.seen;
    const sev = c.kind === 'hurt' ? 1 : c.kind === 'thirsty' ? 0.9 : c.kind === 'hungry' ? 0.75 : c.kind === 'bereaved' ? 0.7 : c.kind === 'newborn' ? 0.6 : c.kind === 'missing' ? 0.45 : 0.4;
    const fresh = Math.max(0.25, 1 - age / CONCERN_LIFE);
    const e = eta(ctx, loc.x, loc.y);
    const sc = new Scorer()
      .add(c.kind === 'missing' ? `has not seen ${name} for a while` : c.kind === 'bereaved' ? `${name} has lost someone` : c.kind === 'newborn' ? `${name} has a new baby` : `${name} looked ${KIND_WORD[c.kind]}${c.src === 'told' ? ` (so I was told)` : ''}`, (12 + 26 * sev * fresh) * tm.give)
      .add('walking', -pen(e));
    if (kin) sc.add('family', 7);
    if (dependent) sc.add('someone who cannot manage alone', 6);
    if (ctx.night && !kin) sc.add('night', -8);
    if (sc.total < 8) continue;
    if (c.kind === 'bereaved' && hasGriefSitting(world)) { griefSitOption(ctx, c, name, loc, sc, e); continue; } // rules 263 (grief_sit.ts): the look-in made a sit
    const goal = supplies ? `to bring ${Object.keys(supplies).join(' and ')} to ${name}` : `to see how ${name} is`;
    addOption(ctx, {
      kind: 'visit',
      label: supplies ? `Bring ${Object.keys(supplies).join(' and ')} to ${name}` : `Look in on ${name}`,
      goal,
      need: null,
      util: sc.total,
      parts: sc.parts,
      eta: e + 40,
      key: `visit:${c.about}`,
      targetId: c.about,
      tag: 'care',
      make: () =>
        newActivity(world, p, {
          kind: 'visit',
          label: supplies ? `Taking ${Object.keys(supplies).join(' and ')} to ${name}` : `Looking in on ${name}`,
          goal,
          targetId: c.about,
          targetType: 'person',
          tx: loc.x,
          ty: loc.y,
          spotX: loc.x,
          spotY: loc.y,
          utility: sc.total,
          minCommit: 40,
          maxTicks: 700,
          data: { about: c.about, concern: c.kind, items: supplies ?? {}, since: c.seen, from: c.src, sticky: true }, // seeing them on the way is no reason to turn back: the visit is what looks at how they really are
        }),
    });
  }
}

/**
 * Rules 45: a dependant who is hungry or thirsty, sees no good way to see to it alone and has no household adult in sight,
 * may go to where they believe one is - in sight, last seen lately, at home, or last seen long ago (whereIs), their own
 * knowledge and nothing else. Arriving is the whole of it: once the adult is in view, the ordinary ask (options_social.ts
 * optRequest, a `care` request) and the adult's ordinary care option (options_work.ts optCare) take over, and both can still
 * say no. Going to the wrong place fails as every visit does ("was not where I expected"), forgets the stale whereabouts and
 * waits before looking again. Nothing here feeds anyone, moves food, or reads the adult's pack: the dependant does not know
 * whether they carry anything, only that they are the people who look after them.
 */
export const SEEK_RETRY = 600;
let seekCarer = true;
/** Lab switch `rich-no-seek-carer`: removes only the dependant's step of going to find a household adult; no effect below rules 45. */
export function setSeekCarer(on: boolean): void {
  seekCarer = on;
}
export const seekCarerOn = (): boolean => seekCarer;
export function seekCarerOptions(ctx: Ctx): void {
  const { world, p } = ctx;
  if (!seekCarer || !isRich(world) || !runsRulesVersion(world, 45) || !workRules(world.settings.scene)) return;
  if (ctx.stage !== 'child' && !isDependent(world, p)) return;
  const need: 'hunger' | 'thirst' | null = ctx.drives.hunger >= 40 ? 'hunger' : ctx.drives.thirst >= 40 ? 'thirst' : null;
  if (!need) return;
  const dr = ctx.drives[need];
  // only when there is no good way to see to it alone: the same rule the ask for food uses (options_social.ts)
  let self = 0;
  for (const o of ctx.options) if (o.need === need && o.util > self && (o.tag === 'food' || o.tag === 'water')) self = o.util;
  if (self > dr * 0.62) return;
  const adults = ctx.members.filter((m) => m.id !== p.id && m.alive && isAdultWorker(world, m) && !seemsDependent(world, p, m));
  if (!adults.length) return;
  if (adults.some((m) => ctx.seenPersons.some((s) => s.id === m.id))) return; // in sight already: asking and caring take it from here
  let best: { m: Person; loc: { x: number; y: number; how: string }; e: number } | null = null;
  for (const m of adults) {
    if ((p.cooldowns['seek' + m.id] ?? 0) > world.tick) {
      addBlocked(ctx, 'visit', `Go and find ${m.name}`, m.id, 'looked for them lately and they were not there', 'care');
      continue;
    }
    const loc = whereIs(ctx, m.id, 0);
    if (!loc) {
      addBlocked(ctx, 'visit', `Go and find ${m.name}`, m.id, 'does not know where they are', 'care');
      continue;
    }
    const e = eta(ctx, loc.x, loc.y);
    if (!best || e < best.e) best = { m, loc, e };
  }
  if (!best) return;
  const { m, loc, e } = best;
  const sc = new Scorer()
    .add(need === 'hunger' ? 'hungry, and nothing to eat in reach' : 'thirsty, and no water in reach', dr * 0.55)
    .add(`${m.name} would see to me (${loc.how})`, 6)
    .add('walking', -pen(e));
  if (sc.total < 8) return;
  const goal = `to find ${m.name}, who can see to me`;
  addOption(ctx, {
    kind: 'visit',
    label: `Go and find ${m.name}`,
    goal,
    need,
    util: sc.total,
    parts: sc.parts,
    eta: e + 12,
    key: `seek:${m.id}`,
    targetId: m.id,
    tag: 'care',
    make: () =>
      newActivity(world, p, {
        kind: 'visit',
        label: `Going to find ${m.name}`,
        goal,
        need,
        targetId: m.id,
        targetType: 'person',
        tx: loc.x,
        ty: loc.y,
        spotX: loc.x,
        spotY: loc.y,
        utility: sc.total,
        minCommit: 60,
        maxTicks: 900,
        data: { seek: true, about: m.id, items: {}, sticky: true },
      }),
  });
}

registerHandler('visit', {
  availability: 0.5,
  pose: () => 'stand',
  begin(world, p, a) {
    const t = personById(world, a.targetId);
    if (!t) {if(hasPromiseExpectations(world)&&a.data.commitmentId){delete p.whereabouts[a.targetId];p.cooldowns['check'+a.targetId]=world.tick+240;return 'they were not where I expected';}return 'they are no longer around';}
    // rules 264 (fetch_home.ts): a walk out after dark with somebody, a walk beside them, or a walk home with them
    if (hasFetchData(a)) return fetchBegin(world, p, a);
    a.duration = 12;
    restoreWatchProgress(world,a);
    // rules 261 (birth_help.ts): told to come to her door, the helper has come to the door, and whether she is there is for the wait to find out
    if (a.data.birth && a.data.told !== undefined) return;
    // arrived at where they were expected: look around (the ordinary perception has just refreshed what is in view)
    // standing where they were expected, they can see (or not) who is there: anyone this close is in plain view
    if (hyp(t.x - p.x, t.y - p.y) > 5) {
      // not there: forget the old place, and worry less (not more) each time they cannot be found
      delete p.whereabouts[t.id];
      const c = p.concerns.find((x) => x.about === t.id);
      if (c) {
        c.checked = world.tick;
        if (c.kind === 'missing') p.concerns = p.concerns.filter((x) => x !== c);
      }
      p.cooldowns['check' + t.id] = world.tick + Math.round(CHECK_COOLDOWN * 0.5);
      if (a.data.seek) p.cooldowns['seek' + t.id] = world.tick + SEEK_RETRY;
      return `${t.name} was not where I expected`;
    }
    a.tx = t.x;
    a.ty = t.y;
  },
  work(world, p, a): WorkResult {
    const t = personById(world, a.targetId);
    if (!t) return 'fail:they are no longer around';
    // rules 264 (fetch_home.ts): the search, or the follower beside it
    if (hasFetchData(a)) return fetchWork(world, p, a);
    // rules 261 (birth_help.ts): a promised wait beside a woman until her child has come
    if (a.data.birth) return birthHelpWork(world, p, a, t);
    // New watches establish local contact before even orienting toward the child.
    if (a.data.watch && hasPracticalCare(world)) return watchTick(world, p, a, t);
    faceToward(p, t.x, t.y);
    // a promised watch over a child (responsibilities.ts; rich only): stay, see to them, keep the promise
    if (a.data.watch) return watchTick(world, p, a, t);
    a.progress++;
    if (a.progress < a.duration) return 'continue';
    // rules 45: a dependant who came looking for this adult has found them; what follows is the ordinary ask and care
    if (a.data.seek) {
      addLog(world, p, 'social', `Found ${t.name}.`);
      a.data.outcome = 'found';
      a.cycle = 1;
      return 'done';
    }
    // come to see the bereaved: being there is the visit (rich only: the concern is never raised elsewhere)
    if (a.data.concern === 'newborn') {
      onLookedInOnMother(world, p, t);
      p.concerns = p.concerns.filter((c) => c.about !== t.id);
      p.cooldowns['check' + t.id] = world.tick + CHECK_COOLDOWN * 2;
      a.data.outcome = 'looked in';
      a.cycle = 1;
      return 'done';
    }
    if (a.data.concern === 'bereaved') {
      onLookedInOnBereaved(world, p, t);
      p.concerns = p.concerns.filter((c) => c.about !== t.id);
      p.cooldowns['check' + t.id] = world.tick + CHECK_COOLDOWN * 2;
      a.data.outcome = 'looked in';
      a.cycle = 1;
      return 'done';
    }
    // how are they, really?
    const needs = { hungry: t.needs.hunger < 48, thirsty: t.needs.thirst < 46, hurt: t.health < 62 };
    const wanted = (a.data.items ?? {}) as Record<string, number>;
    const give: Items = {};
    if (needs.hungry || needs.hurt) for (const k of Object.keys(wanted) as ItemKind[]) if (k !== 'water') give[k] = Math.min(wanted[k], p.inv[k] ?? 0);
    if ((needs.thirsty || needs.hurt) && (wanted.water ?? 0) > 0) give.water = Math.min(wanted.water, p.inv.water ?? 0);
    const concern = p.concerns.find((c) => c.about === t.id);
    // nothing wrong after all: the worry is dropped, and nobody goes to check on them again for a while
    if (!needs.hungry && !needs.thirsty && !needs.hurt) {
      p.concerns = p.concerns.filter((c) => c.about !== t.id);
      p.cooldowns['check' + t.id] = world.tick + CHECK_COOLDOWN * 2;
      addLog(world, p, 'social', `Looked in on ${t.name}: they were fine.`);
      a.data.outcome = 'fine';
      a.cycle = 1;
      noteParentVisit(world, p, t);
      return 'done';
    }
    let moved = 0;
    const got: Items = {};
    for (const k of Object.keys(give) as ItemKind[]) {
      const n = give[k] ?? 0;
      if (n <= 0) continue;
      const m = transfer(world, p.inv, t.inv, carryCap(world, t), k, n, 'person:' + p.id, 'person:' + t.id, 'looked after');
      if (m > 0) got[k] = m;
      moved += m;
    }
    if (moved > 0) {
      onGift(world, p, t, got, 'care');
      const what = (Object.keys(got) as ItemKind[]).map((k) => `${got[k]} ${k}`).join(' and ');
      if (a.data.concern === 'missing' && parentsLeft(world, p).includes(t.id)) addEvent(world, 'social', `${p.name} went back to look in on ${t.name} and brought ${what}.`, [p.id, t.id], t.x, t.y);
      else addEvent(world, 'social', `${p.name} looked in on ${t.name}, who had looked ${KIND_WORD[(a.data.concern as Concern['kind'] | undefined) ?? concern?.kind ?? 'hungry']}, and brought ${what}.`, [p.id, t.id], t.x, t.y);
      t.cooldowns.fedUntil = world.tick + 120;
      noteFed(world, p, t, (Object.keys(got) as ItemKind[]).some((k) => isFood(k) && (got[k] ?? 0) > 0)); // rules 214 (child_feeding.ts)
      p.concerns = p.concerns.filter((c) => c.about !== t.id);
      p.cooldowns['check' + t.id] = world.tick + CHECK_COOLDOWN;
      a.data.outcome = 'helped';
      a.cycle = 1;
      noteParentVisit(world, p, t, a.data.concern === 'missing');
      return 'done';
    }
    // in need, and nothing to give after all
    if (concern) concern.checked = world.tick;
    p.cooldowns['check' + t.id] = world.tick + Math.round(CHECK_COOLDOWN * 0.7);
    markFailure(world, a, 'unmet');
    return 'fail:they needed something I did not have on me';
  },
  onEnd(world, p, a, outcome, detail) {
    if (hasFetchData(a)) fetchEnd(world, p, a, outcome, detail); // rules 264 (fetch_home.ts)
    const t = personById(world, a.targetId);
    if (!t) return;
    if (hasFetchData(a)) return;
    if (a.data.outcome === 'helped') addLog(world, p, 'social', `Found ${t.name} in need and helped.`);
    else if (outcome === 'failed') addLog(world, p, 'social', `Went to see ${t.name}: ${detail}.`);
  },
});
