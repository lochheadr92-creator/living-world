// Gathering presence at rules 323, read-only: who is physically near each venue when a gathering is called, opens and runs, and how the first
// attendance came about. Written for the rules 324 observation question (docs/PLAN_GATHERING_KNOWLEDGE_324.md). One JSON line per finished gathering.
// Usage: vite-node scripts/gathering_presence_observe.ts <out> <meadow|river|forest> [days]
import { appendFileSync, existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { createWorld } from '../src/sim/factory';
import { currentWorldSettings } from '../src/sim/profiles';
import { hashWorld, stepWorld } from '../src/sim/world';
import { serializeWorld } from '../src/app/save';
import { DAY } from '../src/sim/constants';
import { presentAt } from '../src/sim/market_contact';
import { gitProvenance, sourceManifest } from './observers/provenance';
import type { Occasion, Person } from '../src/sim/types';
import { gatheringKnowledgeStats } from '../src/sim/gathering_knowledge';

const [out, seed, daysArg] = process.argv.slice(2);
const days = Number(daysArg ?? 45);
if (!out || existsSync(out) || !['meadow', 'river', 'forest'].includes(seed) || !Number.isInteger(days) || days < 1 || days > 100) throw new Error('Fresh output, registered seed and 1-100 days required');
mkdirSync(out, { recursive: true });
const paths = readdirSync('src', { recursive: true }).map(String).filter((p) => p.endsWith('.ts')).map((p) => 'src/' + p).concat(['scripts/gathering_presence_observe.ts']).sort();
const source = sourceManifest(paths);
const w = createWorld(currentWorldSettings('normal', seed as 'river', { immigration: false }));
writeFileSync(`${out}/provenance.json`, JSON.stringify({ ...gitProvenance(), source, rules: w.settings.rulesVersion, seed, days }, null, 2));
const log = (row: unknown): void => appendFileSync(`${out}/gatherings.jsonl`, JSON.stringify(row) + '\n');
const hyp = (a: number, b: number): number => Math.hypot(a, b);
const r1 = (n: number): number => Math.round(n * 10) / 10;

interface Rec {
  id: number; kind: string; place: string; called: number; at: number; until: number;
  calledWindow?: { nearby8: number; nearby20: number; nearby40: number; awakeOutdoor: number; knowVenue: number; adults: number };
  openNear?: { present8: number; awakeIndoorsNear8: number; within20: number; within40: number; adults: number; knowVenue: number };
  firstPresentTick?: number | null; peakPresent: number; presentTicks: number;
  attendees: { route?: string | null; pid: number; tick: number; distAtWindow: number | null; distAtOpen: number | null; distAtArrival: number; presentBefore: boolean }[];
  distAtWindow: Record<number, number>; distAtOpen: Record<number, number>; sawWindow: boolean; sawOpen: boolean; seenPresent: Set<number>;
}
const recs = new Map<number, Rec>();
const alive = (): Person[] => w.persons.filter((p) => p.alive);
const dist = (p: Person, o: Occasion): number => hyp(p.x - o.x, p.y - o.y);
const awakeOut = (p: Person): boolean => !p.indoors && p.pose !== 'sleep';

function finish(r: Rec, o: Occasion, reason: string): void {
  recs.delete(o.id);
  const { distAtWindow: _a, distAtOpen: _b, sawWindow: _c, sawOpen: _d, seenPresent: _e, ...rest } = r;
  log({ ...rest, ended: reason, attendedCount: o.attended.length, about: o.about.length, end: o.end, firstAttendDelay: r.attendees.length ? Math.min(...r.attendees.map((x) => x.tick)) - o.at : null });
}

const began = Date.now();
let stop = 'horizon';
while (w.tick < days * DAY) {
  stepWorld(w);
  for (const o of w.occasions ?? []) {
    let r = recs.get(o.id);
    if (!r && o.status !== 'done') {
      r = { id: o.id, kind: o.kind, place: o.placeName, called: o.called, at: o.at, until: o.until, peakPresent: 0, presentTicks: 0, attendees: [], distAtWindow: {}, distAtOpen: {}, sawWindow: false, sawOpen: false, seenPresent: new Set(), firstPresentTick: null };
      recs.set(o.id, r);
    }
    if (!r) continue;
    const people = alive();
    if (!r.sawWindow && w.tick >= o.at - 200) {
      r.sawWindow = true;
      for (const p of people) r.distAtWindow[p.id] = r1(dist(p, o));
      const ad = people.filter((p) => !p.indoors || true);
      r.calledWindow = { nearby8: ad.filter((p) => dist(p, o) <= 8).length, nearby20: ad.filter((p) => dist(p, o) <= 20).length, nearby40: ad.filter((p) => dist(p, o) <= 40).length, awakeOutdoor: ad.filter((p) => awakeOut(p) && dist(p, o) <= 40).length, knowVenue: people.filter((p) => !!p.beliefs[o.placeId]).length, adults: people.length };
    }
    if (o.status === 'gathering' && !r.sawOpen) {
      r.sawOpen = true;
      for (const p of people) r.distAtOpen[p.id] = r1(dist(p, o));
      r.openNear = { present8: people.filter((p) => presentAt(w, p, o)).length, awakeIndoorsNear8: people.filter((p) => p.indoors && dist(p, o) <= 8).length, within20: people.filter((p) => dist(p, o) <= 20).length, within40: people.filter((p) => dist(p, o) <= 40).length, adults: people.length, knowVenue: people.filter((p) => !!p.beliefs[o.placeId]).length };
    }
    if (o.status === 'gathering') {
      const here = people.filter((p) => presentAt(w, p, o));
      if (here.length) { r.presentTicks++; if (r.firstPresentTick === null) r.firstPresentTick = w.tick - o.at; }
      r.peakPresent = Math.max(r.peakPresent, here.length);
      for (const p of here) r.seenPresent.add(p.id);
    }
    if (o.attended.length > r.attendees.length) {
      for (const pid of o.attended.slice(r.attendees.length)) {
        const p = w.persons.find((q) => q.id === pid);
        r.attendees.push({ route: p?.knownGatherings?.find((e) => e.id === o.id)?.route ?? null, pid, tick: w.tick - 0, distAtWindow: r.distAtWindow[pid] ?? null, distAtOpen: r.distAtOpen[pid] ?? null, distAtArrival: p ? r1(dist(p, o)) : -1, presentBefore: r.seenPresent.size > 0 && !r.seenPresent.has(pid) || false });
      }
    }
    if (o.status === 'done') finish(r, o, 'done');
  }
  if (w.tick % DAY === 0) writeFileSync(`${out}/progress.json`, JSON.stringify({ day: w.tick / DAY, tick: w.tick, seconds: (Date.now() - began) / 1000, hash: hashWorld(w) }));
  if (w.tick % 2400 === 0) { const a = serializeWorld(w); if (a.length === 0) throw new Error('empty'); }
}
for (const r of [...recs.values()]) { const o = (w.occasions ?? []).find((x) => x.id === r.id); if (o) finish(r, o, 'horizon'); }
const sameSource = JSON.stringify(source) === JSON.stringify(sourceManifest(paths));
writeFileSync(`${out}/final.json`, JSON.stringify({ stop, sameSource, tick: w.tick, rules: w.settings.rulesVersion, knowledge: gatheringKnowledgeStats(w), hash: hashWorld(w), seconds: (Date.now() - began) / 1000 }));
console.log(JSON.stringify({ seed, stop, sameSource, tick: w.tick }));
if (!sameSource) process.exitCode = 1;
