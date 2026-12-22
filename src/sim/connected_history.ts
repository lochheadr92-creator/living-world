// Viewer-only joins of retained evidence. No actor knowledge, events, RNG, caches or world writes.
import { BUILD_DEF, NUTRITION } from './constants';
import { deceasedById } from './historical_index';
import { communityReceipts, communityWindow, type CommunityReceipt } from './settlement_economy';
import { linkedHistoryEvent } from './history';
import type { Building, Person, World } from './types';

export type ConnectionKind = 'shared-food' | 'building-use' | 'loan-follow-up' | 'rating-factor' | 'event-link';
export interface ConnectionStep {
  tick: number;
  until?: number;
  text: string;
  people: number[];
  eventId?: number;
}
export interface ConnectionLink { id: number; label: string; available: boolean }
export interface ConnectedStory {
  key: string;
  group: string;
  kind: ConnectionKind;
  tick: number;
  title: string;
  connection: string;
  complete: boolean;
  placeId?: number;
  targetId: number;
  people: number[];
  steps: ConnectionStep[];
  additional: ConnectionStep[];
  links: ConnectionLink[];
  limits: string[];
}
export interface ConnectedHistoryView {
  stories: ConnectedStory[];
  retention: string;
}

const food = new Set<string>(Object.keys(NUTRITION));
const personName = (w: World, id: number): string => w.persons.find(p => p.id === id)?.name ?? deceasedById(w, id)?.name ?? `Person #${id}`;
const amount = (n: number): string => { const rounded = Number(n.toFixed(4)); return n !== 0 && rounded === 0 ? n.toPrecision(2) : rounded.toString(); };
const measuredAmount = (n: number): string => n > 0 && n < 0.0001 ? 'less than 0.0001' : Number(amount(n)) === n ? amount(n) : `about ${amount(n)}`;
const order = (a: ConnectedStory, b: ConnectedStory): number => b.tick - a.tick || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0);
const recent = (a: CommunityReceipt, b: CommunityReceipt): number => b.lastTick - a.lastTick || b.firstTick - a.firstTick || a.activityId - b.activityId || a.personId - b.personId;
const isUse = (r: CommunityReceipt): boolean => ['eat', 'withdraw', 'drink', 'draw'].includes(r.kind);
const placeName = (w: World, id: number): string => { const b = w.byId.get(id); return b?.ent === 'building' ? `${BUILD_DEF[b.type].label} #${id}` : `shared place #${id}`; };
const ids = (steps: ConnectionStep[]): number[] => [...new Set(steps.flatMap(s => s.people))];

function receiptStep(w: World, r: CommunityReceipt): ConnectionStep {
  const who = personName(w, r.personId), goods = `${amount(r.amount)} ${r.item ?? ''}`.trim();
  const action = r.kind === 'deposit' ? `put ${goods} into this shared store` : r.kind === 'withdraw' ? `took ${goods} from this shared place` : r.kind === 'eat' ? `ate ${goods} from this shared store` : r.kind === 'drink' ? `drank ${goods} here` : r.kind === 'draw' ? `drew ${goods} here` : `repaired this building, raising its condition by ${measuredAmount(r.amount)} points`;
  return { tick: r.firstTick, ...(r.lastTick !== r.firstTick ? { until: r.lastTick } : {}), text: `${who} ${action}.`, people: [r.personId] };
}
function finishStory(w: World, s: Omit<ConnectedStory, 'links' | 'targetId'>): ConnectedStory {
  const links: ConnectionLink[] = [
    ...(s.placeId ? [{ id: s.placeId, label: placeName(w, s.placeId), available: w.byId.has(s.placeId) }] : []),
    ...s.people.map(id => ({ id, label: personName(w, id), available: w.byId.has(id) })),
  ];
  return { ...s, links, targetId: links.find(l => l.available)?.id ?? 0 };
}
function otherSteps(w: World, rows: CommunityReceipt[], selected: CommunityReceipt[]): ConnectionStep[] {
  return rows.filter(r => !selected.includes(r)).sort((a, b) => a.firstTick - b.firstTick || a.lastTick - b.lastTick || a.activityId - b.activityId).map(r => receiptStep(w, r));
}

function foodStory(w: World, place: number, rows: CommunityReceipt[], focus?: number): ConnectedStory | null {
  const facts = rows.filter(r => r.amount > 0 && food.has(r.item ?? '') && ['deposit', 'eat', 'withdraw'].includes(r.kind));
  const deposits = facts.filter(r => r.kind === 'deposit').sort(recent);
  const uses = facts.filter(r => r.kind !== 'deposit').sort(recent);
  let deposit: CommunityReceipt | undefined, use: CommunityReceipt | undefined;
  for (const u of uses) {
    const d = deposits.find(d => d.lastTick < u.firstTick && d.personId !== u.personId && (focus === undefined || d.personId === focus || u.personId === focus));
    if (d) { deposit = d; use = u; break; }
  }
  deposit ??= deposits.find(d => focus === undefined || d.personId === focus);
  if (!deposit) return null;
  const selected = use ? [deposit, use] : [deposit];
  const steps = selected.map(r => receiptStep(w, r));
  const additional = otherSteps(w, facts, selected);
  return finishStory(w, {
    key: `food:${place}`, group: `place:${place}`, kind: 'shared-food', placeId: place,
    tick: use?.lastTick ?? deposit.lastTick, title: `Food shared at ${placeName(w, place)}`,
    connection: use ? 'A contribution, followed by another person using the same shared store.' : 'A contribution is recorded; later use is unknown.',
    complete: !!use, steps, additional, people: ids([...steps, ...additional]),
    limits: ['Shared stock can mix, spoil or change between these records. They do not identify whose food units were consumed or whom a contributor intended to feed.', ...(!use ? ['No later use by another person is retained in this recording window. This does not establish that nobody benefited.'] : [])],
  });
}

interface WorkAnchor { tick: number; people: number[]; step: ConnectionStep; receipt?: CommunityReceipt; limits: string[] }
function completionAnchor(w: World, b: Building): WorkAnchor | null {
  if (b.built === undefined || !b.builtBy?.length) return null;
  const names = b.builtBy.map(id => personName(w, id)).join(', ');
  const q = w.civicProjects?.find(q => q.buildingId === b.id && q.status === 'completed');
  const contributions = q?.participants.filter(p => p.work > 0 || Object.values(p.materials).some(n => (n ?? 0) > 0));
  const people = [...new Set([...b.builtBy, ...(contributions?.map(p => p.personId) ?? [])])];
  const work = contributions?.map(p => `${personName(w, p.personId)}: ${measuredAmount(p.work)} work${Object.entries(p.materials).filter(([, n]) => (n ?? 0) > 0).map(([k, n]) => `, ${amount(n!)} ${k}`).join('')}`).join('; ');
  return {
    tick: b.built, people,
    step: { tick: b.built, people, text: `${b.builtAll ? 'Recorded construction contributors' : 'Finished by'}: ${names}.${work ? ` Shared project records: ${work}.` : ''}` },
    limits: b.builtAll ? [] : ['The finishing record does not identify every earlier contributor. It is not sole-creator credit.'],
  };
}
function buildingStory(w: World, place: number, rows: CommunityReceipt[], focus?: number): ConnectedStory | null {
  const entity = w.byId.get(place), b = entity?.ent === 'building' ? entity : undefined;
  const anchors: WorkAnchor[] = rows.filter(r => r.kind === 'repair' && r.amount > 0).map(r => ({ tick: r.lastTick, people: [r.personId], step: receiptStep(w, r), receipt: r, limits: ['Recorded condition gain does not establish that this repair was necessary for the later use.'] }));
  const built = b ? completionAnchor(w, b) : null;
  if (built) anchors.push(built);
  anchors.sort((a, b) => b.tick - a.tick || a.people[0] - b.people[0]);
  const uses = rows.filter(r => isUse(r) && r.amount > 0).sort(recent);
  let anchor: WorkAnchor | undefined, use: CommunityReceipt | undefined;
  for (const u of uses) {
    const a = anchors.find(a => a.tick < u.firstTick && a.people.some(id => id !== u.personId) && (focus === undefined || a.people.includes(focus) || u.personId === focus));
    if (a) { anchor = a; use = u; break; }
  }
  anchor ??= anchors.find(a => focus === undefined || a.people.includes(focus));
  if (!anchor) return null;
  const steps = [anchor.step, ...(use ? [receiptStep(w, use)] : [])];
  const selected = [anchor.receipt, use].filter((r): r is CommunityReceipt => !!r);
  const additional = otherSteps(w, rows.filter(r => isUse(r) || r.kind === 'repair'), selected);
  return finishStory(w, {
    key: `building:${place}`, group: `place:${place}`, kind: 'building-use', placeId: place,
    tick: use?.lastTick ?? anchor.tick, title: `Work and later use of ${placeName(w, place)}`,
    connection: use ? 'Recorded work, followed by another person physically using this place.' : 'Work is recorded; later public use is unknown.',
    complete: !!use, steps, additional, people: ids([...steps, ...additional]),
    limits: [...anchor.limits, 'Positive use is recorded separately from completion of the visitor\'s whole activity.', ...(!use ? ['No later public use by another person is retained. Missing records do not establish that the building went unused.'] : [])],
  });
}

function loanSource(w: World, p: Person, other: number, at: number) {
  const direct = p.socialMemory?.find(m => m.role === 'asker' && m.otherId === other && m.task?.kind === 'food' && m.task.receipt?.tick === at && m.task.receipt.amount > 0);
  if (direct) return direct;
  return w.persons.find(q => q.id === other)?.socialMemory?.find(m => m.role === 'helper' && m.otherId === p.id && m.task?.kind === 'food' && m.task.receipt?.tick === at && m.task.receipt.amount > 0);
}
function decisionStories(w: World, p: Person, focus?: number): ConnectedStory[] {
  const result: ConnectedStory[] = [];
  for (const d of p.decisions ?? []) {
    const influence = d.socialInfluence;
    if (!influence || (focus !== undefined && focus !== p.id && focus !== influence.otherId)) continue;
    const other = influence.otherId, pair = [p.id, other].sort((a, b) => a - b);
    if (influence.help) {
      const gift = influence.help, name = personName(w, other);
      const steps: ConnectionStep[] = [
        { tick: gift.at, people: [other, p.id], text: name + ' gave ' + gift.amount + ' ' + gift.item + ' to ' + p.name + '.' },
        { tick: d.tick, people: [p.id, other], text: p.name + ' chose “' + d.chosen + '”. Remembering that gift counted for +' + amount(influence.value) + '.' },
      ];
      if (d.outcome) steps.push({ tick: d.endedAt!, people: [p.id, other], text: d.detail || d.outcome });
      result.push(finishStory(w, {
        key: 'decision:' + p.id + ':' + d.tick + ':' + d.activityId, group: 'pair:' + pair.join(':'),
        kind: 'rating-factor', tick: d.endedAt ?? d.tick, title: p.name + ' remembered help from ' + name,
        connection: 'An earlier handover counted towards a later offer.', complete: !!d.outcome,
        steps, additional: [], people: [p.id, other],
        limits: ['The rating alone cannot establish whether the gift changed the choice. An offer can end without a handover.'],
      }));
      continue;
    }
    const loan = influence.reason === 'a portion owed';
    const source = loan && influence.loanAt !== undefined ? loanSource(w, p, other, influence.loanAt) : undefined;
    const receipt = source?.task?.receipt;
    const steps: ConnectionStep[] = [];
    if (receipt) steps.push({ tick: receipt.tick, people: [other, p.id], text: `${personName(w, other)} handed ${receipt.amount} ${receipt.item} to ${p.name}, recorded on food request #${source!.requestId}.` });
    steps.push({ tick: d.tick, people: [p.id, other], text: `${p.name} chose “${d.chosen}”. ${loan ? `The selected option referred to the portion owed to ${personName(w, other)}${influence.loanAt !== undefined ? ` since tick ${influence.loanAt}` : ''}.` : `The recorded rating included +${amount(influence.value)} for a recent kindness involving ${personName(w, other)}.`}` });
    if (d.outcome) steps.push({ tick: d.endedAt!, people: [p.id, other], text: `The attempt ended ${d.outcome}${d.detail ? `: ${d.detail}` : '.'}` });
    else steps.push({ tick: d.tick, people: [p.id], text: p.activity?.id === d.activityId || p.suspended?.id === d.activityId ? 'This attempt is still under way.' : 'The ending of this attempt is not retained.' });
    result.push(finishStory(w, {
      key: `decision:${p.id}:${d.tick}:${d.activityId}`, group: `pair:${pair.join(':')}`,
      kind: loan ? 'loan-follow-up' : 'rating-factor', tick: d.endedAt ?? d.tick,
      title: loan ? `${p.name} and a portion owed to ${personName(w, other)}` : `${p.name} considered a recent kindness`,
      connection: loan ? 'A recorded obligation was part of a later autonomous choice.' : 'A recorded rating factor; its decisive effect is unknown.',
      complete: loan && !!receipt && !!d.outcome, steps, additional: [], people: [p.id, other],
      limits: [
        ...(loan && !receipt ? ['The original food handover is not retained as a matching receipt. An obligation can also come from lodging; its source is not inferred.'] : []),
        ...(loan ? ['An activity ending is not by itself proof that repayment goods were handed over.'] : ['The source of the recent kindness is not identified by this rating record. A nearby gift is not assigned as its cause.']),
        'This record does not establish that removing the rating factor would have changed the winning choice.',
      ],
    }));
  }
  return result;
}

/** Connect retained physical evidence and decision records. An optional focus selects a relevant chain. */
export function connectedStories(w: World, focusPersonId?: number): ConnectedStory[] {
  const grouped = new Map<number, CommunityReceipt[]>();
  for (const r of communityReceipts(w)) { const rows = grouped.get(r.buildingId) ?? []; rows.push(r); grouped.set(r.buildingId, rows); }
  for (const b of w.buildings) if (b.hhId === 0 && b.builtBy?.length && !grouped.has(b.id)) grouped.set(b.id, []);
  const result: ConnectedStory[] = [];
  for (const [place, rows] of grouped) {
    const a = foodStory(w, place, rows, focusPersonId), b = buildingStory(w, place, rows, focusPersonId);
    if (a) result.push(a); if (b) result.push(b);
  }
  for (const p of w.persons) result.push(...decisionStories(w, p, focusPersonId));
  return result.sort(order);
}

function eventStories(w: World, p: Person): ConnectedStory[] {
  const result: ConnectedStory[] = [], seen = new Set<number>();
  const relations = Object.entries(p.relations).sort(([, a], [, b]) => b.lastMet - a.lastMet).slice(0, 12);
  for (const [otherText, relation] of relations) for (const note of relation.history.slice(-2).reverse()) {
    if (note.eventId === undefined || seen.has(note.eventId)) continue;
    seen.add(note.eventId);
    const other = Number(otherText), ev = linkedHistoryEvent(w, note.eventId);
    const people = [...new Set([p.id, other, ...(ev?.ids.filter(id => w.byId.get(id)?.ent === 'person' || deceasedById(w, id)) ?? [])])];
    result.push(finishStory(w, {
      key: `event:${p.id}:${note.eventId}`, group: `event:${note.eventId}`, kind: 'event-link', tick: note.tick,
      title: `${p.name} remembers an identified event`, connection: ev ? 'An explicit recorded event link.' : 'The event was identified, but its record is no longer retained.',
      complete: false, people, steps: [{ tick: note.tick, text: note.text, people: [p.id, other] }, ...(ev ? [{ tick: ev.tick, text: `Event #${ev.id}: ${ev.text}`, people, eventId: ev.id }] : [{ tick: note.tick, text: `Event #${note.eventId} is no longer retained.`, people: [] }])],
      additional: [], limits: ['The link is retained evidence, not a new inference about anyone\'s motivation.'],
    }));
  }
  return result;
}

export function connectedHistory(w: World, subjectId: number): ConnectedHistoryView {
  const p = w.byId.get(subjectId);
  const stories = p?.ent === 'person' ? [...connectedStories(w, p.id), ...eventStories(w, p)].sort(order) : connectedStories(w).filter(s => s.placeId === subjectId);
  const window = communityWindow(w);
  const retention = window.since === null ? 'No bounded shared-use records are available in this save. Earlier contributions and use may still have happened.' : `Shared-use records whose last operation is within ticks ${window.windowFrom}–${w.tick} are shown (four-day window, up to 192 rows). An aggregated segment may have started earlier.${window.dropped ? ` ${window.dropped} earlier recorded rows are no longer retained (age or capacity).` : ''} Missing records do not mean nothing happened.`;
  return { stories, retention };
}

/** Fixed manual-panel selection: latest complete continuation, stable key ties, one per place/pair, never more than three. */
export function connectedReel(w: World): ConnectedStory[] {
  const seen = new Set<string>(), result: ConnectedStory[] = [];
  for (const s of connectedStories(w)) if (s.complete && s.targetId && !seen.has(s.group)) {
    seen.add(s.group); result.push(s); if (result.length === 3) break;
  }
  return result;
}
