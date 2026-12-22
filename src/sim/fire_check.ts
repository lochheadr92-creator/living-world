import { newActivity } from './activities';
import { PERCEIVE_EVERY, REVIEW_EVERY } from './constants';
import { nightMult, weatherMult } from './options_work';
import { addOption, eta, pen, Scorer, spotNear, type Ctx } from './optutil';
import { RULES_358_FROM, runsRulesVersion } from './rulesversion';
import type { Belief, Person, World } from './types';
import { hyp } from './util';

let enabled = true;
export const fireCheckOn = () => enabled;
export function setFireCheck(on: boolean): void { enabled = on; }

export const hasFireCheck = (w: World) =>
  enabled && w.settings.dynamics === 'rich' && runsRulesVersion(w, RULES_358_FROM);

/** optWarmth has already classified these fires using the ordinary fuel estimate. */
export function preferredFire(p: Person, a: Belief | undefined, b: Belief): Belief {
  if (!a || b.seen > a.seen) return b;
  if (a.seen > b.seen) return a;
  const distance = hyp(b.x - p.x, b.y - p.y) - hyp(a.x - p.x, a.y - p.y);
  return distance < 0 || (distance === 0 && b.id < a.id) ? b : a;
}

/** A last resort. A warmth candidate would otherwise exclude a defence-only response
 * in the critical filter. Flight already survives that filter and always wins. */
export function offerFireCheck(ctx: Ctx, b: Belief): void {
  const { world, p } = ctx;
  if (ctx.options.some(o => o.make && o.util > 0 && (o.need === 'warmth' || o.kind === 'defend'))) return;
  const key = `fire_check:${b.id}`;
  // rankOptions can fall back to cooled options when nothing else is fresh.
  if ((p.cooldowns['opt:' + key] ?? 0) > world.tick) return;
  // A direct sight of embers is already a check, even if another fire nearby is giving heat.
  if (p.activity?.data.optKey !== key && b.src === 'seen' && (b.fuel ?? 0) <= 60 && world.tick - b.seen < REVIEW_EVERY) return;

  const walk = eta(ctx, b.x, b.y);
  const sc = new Scorer().add('cold', ctx.drives.warmth * 0.58).add('walking', -pen(walk));
  const util = sc.total * nightMult(ctx) * weatherMult(ctx);
  const label = 'Go and see if the fire is still lit';
  const goal = 'to find out whether a fire I remember can still warm me';
  addOption(ctx, {
    kind: 'warm', need: 'warmth', tag: 'warmth', key, label, goal, targetId: b.id,
    util, parts: sc.parts, eta: walk + PERCEIVE_EVERY,
    make: () => {
      const spot = spotNear(world, p, b);
      if (!spot) return null;
      // The regular warm handler checks for heat on the first work tick. No heat
      // ends it partial and applies the existing option cooldown. Only sight updates b.
      return newActivity(world, p, {
        kind: 'warm', need: 'warmth', label, goal, targetType: 'building', targetId: b.id,
        tx: b.x, ty: b.y, spotX: spot.x, spotY: spot.y, utility: util,
        amount: PERCEIVE_EVERY, minCommit: 0, maxTicks: 700,
      });
    },
  });
}
