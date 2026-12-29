import { choices } from './choice_parts';
import { intentFor } from './intent';
import type { Ctx, Option } from './optutil';
import { AREA_WORDS, areaOfOption, boredom, hasPreferences, MEANINGFUL, PREF_REACH, prefersQuiet, pullOf } from './rules_327';
import { hyp } from './util';

type Score = { o: Option; s: number };
export function feeling(ctx: Ctx, { o, s }: Score) {
  const area = areaOfOption(ctx.p, o);
  const v = area ? pullOf(ctx.world, ctx.p, area)?.v ?? 0 : 0;
  const tired = area ? boredom(ctx.world, ctx.p.taste?.areas[area]) : 0;
  const value = Math.abs(v) >= MEANINGFUL ? v : 0;
  return { label: o.label, key: o.key, score: s, area, value, tired,
    strength: value - (tired >= MEANINGFUL ? tired : 0) };
}
type Feeling = ReturnType<typeof feeling>;
export interface Choice {
  practical: Feeling;
  alternative?: Feeling;
  reason: string;
  blocked: boolean;
  cause?: 'like' | 'dislike' | 'boredom';
}

// Only comparable discretionary jobs and pastimes can replace one another.
// Household food gathering may change source, but must still bring food home.
export function group(ctx: Ctx, o: Option) {
  if (o.blocked || (o.need && o.need !== 'social') || o.purposeSite || o.journeyFor ||
      o.preservesFood) return null;
  const plan = intentFor(ctx.p, o);
  if (o.tag === 'food' && o.kind === 'gather' && (!plan || plan.stepKind === 'forage')) return 'food';
  if (plan || ctx.p.commitments.some(c => c.status === 'active' &&
      ((o.yields && c.item === o.yields) || (o.targetId && (c.destId === o.targetId || c.siteId === o.targetId))))) return null;
  if (o.kind === 'alone' && o.tag === 'rest') return 'free';
  if (o.tag && !['social', 'idle', 'leisure', 'play', 'explore', 'craft', 'farm'].includes(o.tag)) return null;
  if (o.kind === 'socialize') return o.key.endsWith(':chat') ? 'free' : null;
  return ['alone', 'explore', 'wander', 'gather', 'craft', 'tool_work', 'till', 'plant', 'tend'].includes(o.kind)
    || o.key.startsWith('play:') ? 'free' : null;
}

// The result belongs only to this ranking. No writes to candidate options, including previews.
const decisions = new WeakMap<Option[], Choice>();
export const choiceOf = (ranked: Option[]) => decisions.get(ranked);
export function personalChoice(ctx: Ctx, scored: Score[], practical: Option[]): Option[] {
  const { world, p } = ctx;
  if (!choices(world, 'selection') || !hasPreferences(world) || !practical.length) return practical;
  const first = practical[0], base = scored[0];
  if (first !== base.o) return practical; // batch or warmth override
  const kind = group(ctx, first);
  const urgent = prefersQuiet(ctx, scored) || ctx.drives.energy > 45 || p.health < 45 || !!p.illness;
  const top = feeling(ctx, base);
  if (!kind || urgent) {
    if (first.goal && top.area && (top.value < 0 || top.tired >= MEANINGFUL) &&
        (first.need && first.need !== 'social' || first.tag === 'promise' || first.tag === 'care' || intentFor(p, first))) {
      const why = top.tired >= MEANINGFUL ? "I've had enough of " : "I don't enjoy ";
      decisions.set(practical, { practical: top, blocked: true,
        reason: why + AREA_WORDS[top.area] + ', but this comes first: ' + first.goal + '.' });
    }
    return practical;
  }
  let best: Feeling | undefined, winner: Option | undefined;
  for (let i = 1; i < scored.length; i++) {
    const x = scored[i], o = x.o;
    if (base.s - x.s > 6) break;
    if (group(ctx, o) !== kind) continue;
    const b = p.beliefs[o.targetId];
    if (b && hyp(b.x - p.x, b.y - p.y) > PREF_REACH) continue;
    const f = feeling(ctx, x);
    if (!best || f.strength > best.strength) { best = f; winner = o; }
  }
  if (!best || !winner) return practical;
  const result: Choice = { practical: top, alternative: best, reason: '', blocked: false };
  if (best.strength - top.strength < MEANINGFUL) {
    decisions.set(practical, result);
    return practical;
  }
  const cause = best.value - top.value < MEANINGFUL ? 'boredom' : best.value > 0 ? 'like' : 'dislike';
  const words = top.area && AREA_WORDS[top.area];
  const why = cause === 'boredom' ? (top.value > 0 ? 'I usually enjoy ' + words + ', but ' : '') +
    "I've had enough of " + words + ' for now.' : cause === 'like' ? 'I enjoy ' + AREA_WORDS[best.area!] + '.'
      : "I don't enjoy " + words + '.';
  const ranked = [winner, ...practical.filter(o => o !== winner)];
  decisions.set(ranked, { ...result, cause, reason: 'Chose “' + best.label + '” over “' + top.label + '”. ' + why });
  return ranked;
}
