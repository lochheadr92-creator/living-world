// Rules 316 (docs/CHILD_TALK_316.md): people stand close enough to talk, stay for the reply, and a child
// has their own topics. Construction, tools and deliveries stay with adults. The lab arm is
// `rich-no-close-talk`. Nothing here draws. Rules 315 and earlier, authored worlds, and the switch
// thrown take none of it.
import { runsRulesVersion } from './rulesversion';
import { stageOf } from './people';
import type { ItemKind, Person, Request, World } from './types';
import { hyp } from './util';

export const CLOSE_TALK_FROM = 316;
/** Close enough to start a conversation. */
export const SPEAK_MEET = 1.6;
/** Once a speaker is this close, the listener waits instead of walking off. */
export const SPEAK_WAIT = 3.5;
/** A talk that is not hide-and-seek ends if they drift farther than this. */
export const SPEAK_KEEP = 2.2;
/** Ticks both stay put and facing after the reply line. */
export const REPLY_BEAT = 18;

export type KidTopic = 'play' | 'find' | 'race' | 'howto' | 'story' | 'report';
export type KidRole = 'peer' | 'carer' | 'elder' | 'mentor';

const TOPICS = new Set<KidTopic>(['play', 'find', 'race', 'howto', 'story', 'report']);
const LOGISTICS = new Set<Request['kind']>(['wood', 'stone', 'goods', 'haul', 'tool', 'trade', 'repair', 'seeds', 'mend']);
const LOG_ITEMS = new Set<ItemKind>(['wood', 'planks', 'stone', 'bricks', 'handles', 'ore', 'clay']);

let enabled = true;
export const closeTalkOn = (): boolean => enabled;
/** Lab switch `rich-no-close-talk` (never saved or hashed). */
export function setCloseTalk(on: boolean): void { enabled = on; }

export const hasCloseTalk = (world: World): boolean =>
  enabled && world.settings.dynamics === 'rich' && runsRulesVersion(world, CLOSE_TALK_FROM);

/** Hungry, thirsty, cold, or hurt. A comfortable child does not get a care ask out of this. */
export function childNeedsCare(p: Person): boolean {
  return p.needs.hunger < 50 || p.needs.thirst < 50 || p.needs.warmth < 45 || !!p.injury || p.health < 60;
}

/**
 * Who a child may talk to as a child. A parent, or an adult or elder of the same household, is the
 * carer. Another child is a peer. A master is a mentor. Any other elder is an elder. A household
 * youth is none of these.
 */
export function kidRole(world: World, child: Person, q: Person): KidRole | null {
  if (!q.alive || q.id === child.id) return null;
  if (stageOf(world, q) === 'child') return 'peer';
  const stage = stageOf(world, q);
  const kin = child.relations[q.id]?.kin;
  if (kin === 'parent' || (q.hhId !== 0 && q.hhId === child.hhId && (stage === 'adult' || stage === 'elder'))) return 'carer';
  if (child.apprentice?.master === q.id) return 'mentor';
  if (stage === 'elder') return 'elder';
  return null;
}

/** A care ask stays only for a parent or a household adult or elder, and only while care is real. */
export function mayAskCare(world: World, child: Person, q: Person): boolean {
  return childNeedsCare(child) && kidRole(world, child, q) === 'carer';
}

/** A child does not promise wood, stone, tools, trade, or a delivery from the stores. */
export function childBlocksSupply(world: World, answerer: Person, req: Request): boolean {
  if (!hasCloseTalk(world) || stageOf(world, answerer) !== 'child') return false;
  if (LOGISTICS.has(req.kind)) return true;
  return !!req.item && LOG_ITEMS.has(req.item);
}

/** A child may hand over food or water they are holding. They do not promise to go and fetch it. */
export function childWillNotFetch(world: World, answerer: Person): boolean {
  return hasCloseTalk(world) && stageOf(world, answerer) === 'child';
}

/**
 * The listener's own travel waits once a speaker is close and still coming over. Mutual approaches
 * are not paused here: the caller leaves a speaker who is themselves walking over. No draw.
 */
export function approachingSpeaker(world: World, listener: Person): Person | null {
  if (!hasCloseTalk(world)) return null;
  if (listener.convId || listener.pose === 'sleep' || listener.pose === 'run' || listener.pose === 'fear') return null;
  let best: Person | null = null;
  let bestD = SPEAK_WAIT + 1;
  for (const s of world.persons) {
    // Asked for everybody walking, about everybody: what turns nearly all of them away is asked first.
    const a = s.activity;
    if (!a || a.kind !== 'socialize' || a.targetId !== listener.id) continue;
    if (!s.alive || s.id === listener.id || s.convId) continue;
    const d = hyp(s.x - listener.x, s.y - listener.y);
    if (d <= SPEAK_WAIT && d < bestD) { best = s; bestD = d; }
  }
  return best;
}

/** The other person, while the reply beat is still running. Null when the beat is over or absent.
 * A missing or dead partner drops the conversation and both talk marks, so the beat cannot dangle. */
export function replyHeld(world: World, p: Person): Person | null {
  if (!hasCloseTalk(world) || !p.convId) return null;
  const i = world.conversations.findIndex((x) => x.id === p.convId);
  if (i < 0) return null;
  const c = world.conversations[i];
  const until = c.data.replyHoldUntil;
  if (typeof until !== 'number' || world.tick >= until) return null;
  const otherId = c.a === p.id ? c.b : c.a;
  const other = world.byId.get(otherId);
  if (other?.ent === 'person' && other.alive) return other;
  world.conversations.splice(i, 1);
  for (const q of world.persons) {
    if (q.convId === c.id) q.convId = 0;
    if ((q.id === c.a || q.id === c.b) && q.activity?.kind === 'converse') q.activity.data.partnerGone = true;
  }
  return null;
}

export function kidAsk(topic: KidTopic, detail: string): string {
  const seen = detail || 'something';
  switch (topic) {
    case 'play': return 'Want to play?';
    case 'find': return `I spotted ${seen}!`;
    case 'race': return 'Race you!';
    case 'howto': return 'How do you do that?';
    case 'story': return 'Will you tell me a story?';
    case 'report': return `I spotted ${seen}!`;
  }
}

export function kidReply(topic: KidTopic, _name: string): string {
  switch (topic) {
    case 'play': return 'Yes! Let us play.';
    case 'find': return 'Show me!';
    case 'race': return 'You are on!';
    case 'howto': return 'Watch, and I will show you.';
    case 'story': return 'Once, when I was small...';
    case 'report': return 'Good eyes. We can go and see.';
  }
}

export function validateChildTalk(w: World): void {
  const eligible = hasCloseTalk(w);
  for (const c of w.conversations) {
    const topic = c.data.kidTopic as unknown;
    const detail = c.data.kidDetail as unknown;
    const hold = c.data.replyHoldUntil as unknown;
    if (topic === undefined && detail === undefined && hold === undefined) continue;
    if (!eligible) throw new Error('Unsupported child talk');
    if (topic !== undefined && (typeof topic !== 'string' || !TOPICS.has(topic as KidTopic))) throw new Error('Invalid child talk');
    if (detail !== undefined && (typeof detail !== 'string' || topic === undefined)) throw new Error('Invalid child talk');
    if (hold !== undefined && (typeof hold !== 'number' || !Number.isSafeInteger(hold) || hold < c.start)) throw new Error('Invalid child talk');
    const a = w.persons.find((p) => p.alive && p.id === c.a);
    const b = w.persons.find((p) => p.alive && p.id === c.b);
    if (!a || !b || a.convId !== c.id || b.convId !== c.id) throw new Error('Invalid child talk');
  }
}
