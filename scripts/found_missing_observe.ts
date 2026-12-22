// Rules 360 observer: an ordinary world, every matter of missing food counted against what really happened to the store.
// Reads only. The true taker is known here and nowhere in src/sim.
//   npx vite-node scripts/found_missing_observe.ts -- --seed meadow --days 60 [--off] [--plant 4] [--out file.json]
// --plant N is STAGED: from day 5, three times a day, N portions vanish from one home nobody is near, to see how often such a loss is noticed.
import { createHash } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { serializeWorld } from '../src/app/save';
import { DAY } from '../src/sim/constants';
import { conservationReport, consume, foodUnits } from '../src/sim/economy';
import { createWorld } from '../src/sim/factory';
import { currentWorldSettings } from '../src/sim/profiles';
import type { MissingEnd } from '../src/sim/found_missing';
import type { ItemKind, Items } from '../src/sim/types';
import { stepWorld } from '../src/sim/world';
import { parseIntervention } from './lab/lab';

const arg = (k: string, d = ''): string => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : process.argv[i + 1]; };
const seed = arg('seed', 'meadow'), days = Number(arg('days', '60')), off = process.argv.includes('--off'), plant = Number(arg('plant', '0')), out = arg('out');
if (off) parseIntervention('rich-no-found-missing').install!();
const w = createWorld(currentWorldSettings('normal', seed, { immigration: true }));

interface Flow { t: number; b: number; n: number; why: string }
interface Matter { p: string; hh: number; mates: number; b: number; since: number; at: number; counted: number; found: number; n: number; worried?: number; asked: number; named?: string; how?: string; raised?: boolean; end?: MissingEnd | 'open' | 'gone'; endAt?: number; theft: number; truth: Record<string, number>; recalled?: string[] }
const flows: Flow[] = [], thefts: { t: number; hh: string; b: number; n: number; seen: boolean }[] = [], matters: Matter[] = [];
const open = new Map<number, Matter>(), logged = new Map<number, number>(), lastFood = new Map<number, number>();
const why = new Map<number, number>();
w.hooks = { ...(w.hooks ?? {}), onTransfer: (x: { from: string; to: string; item: string; n: number; reason: string }) => {
  const food = foodUnits({ [x.item]: 1 } as Items) > 0;
  for (const [tag, sign] of [[x.from, 1], [x.to, -1]] as const) if (food && tag.startsWith('building:')) {
    const b = Number(tag.slice(9));
    why.set(b, (why.get(b) ?? 0) + sign * x.n);
    if (sign > 0) flows.push({ t: w.tick, b, n: x.n, why: x.reason });
  }
} } as typeof w.hooks;
let ms = 0;
const events: Record<string, number> = {}, lines: string[] = [];
let lastEvent = 0;
const planted: { t: number; b: number; mates: number; left: number }[] = [];
while (w.tick < days * DAY) {
  if (plant && w.tick >= 5 * DAY && w.tick % 800 === 401) {
    const free = w.buildings.filter((b) => b.hhId && foodUnits(b.store.items) >= plant && !planted.some((x) => x.b === b.id && w.tick - x.t < 2 * DAY)
      && !w.persons.some((p) => p.alive && (p.indoors === b.id || Math.hypot(p.x - b.x, p.y - b.y) < 9)));
    const b = free[(w.tick / 7 | 0) % Math.max(1, free.length)];
    if (b) {
      let left = plant;
      for (const k of Object.keys(b.store.items).sort() as ItemKind[]) if (left && foodUnits({ [k]: 1 } as Items)) left -= consume(w, b.store.items, k, left, 'planted loss');
      planted.push({ t: w.tick, b: b.id, mates: (w.households.find((h) => h.id === b.hhId)?.members.length ?? 1) - 1, left: foodUnits(b.store.items) });
      lastFood.set(b.id, foodUnits(b.store.items));
    }
  }
  why.clear();
  const t0 = performance.now();
  stepWorld(w);
  ms += performance.now() - t0;
  // what left a store by no hand: spoilage, animals, and bites eaten standing at the store
  for (const b of w.buildings) if (b.hhId) {
    const now = foodUnits(b.store.items), was = lastFood.get(b.id) ?? now, rest = was - now - (why.get(b.id) ?? 0);
    if (rest > 0) flows.push({ t: w.tick, b: b.id, n: rest, why: (w.tick - 1) % 120 === 59 || w.tick % 120 === 59 ? 'spoiled' : 'eaten there or fed' });
    lastFood.set(b.id, now);
  }
  for (const p of w.persons) {
    for (let i = p.log.length - 1; i >= 0 && p.log[i].tick >= (logged.get(p.id) ?? -1) + 1; i--) {
      const m = /^Took (\d+) food from the (.+) household's store([.;].*)$/.exec(p.log[i].text);
      if (m) { const hh = w.households.find((h) => h.name === m[2]); thefts.push({ t: p.log[i].tick, hh: m[2], b: hh?.homeId ?? 0, n: Number(m[1]), seen: !m[3].includes('Nobody saw') }); }
    }
    logged.set(p.id, w.tick);
    const o = open.get(p.id), m = p.missing;
    if (o && (!m || m.at !== o.at)) { o.end = p.missingPast?.at === o.at ? p.missingPast.end : 'gone'; o.endAt = w.tick; open.delete(p.id); }
    if (m && !open.has(p.id)) {
      const truth: Record<string, number> = {};
      for (const f of flows) if (f.b === m.id && f.t >= m.since && f.t <= m.at) truth[f.why] = (truth[f.why] ?? 0) + f.n;
      const o2: Matter = { p: p.name, hh: p.hhId, mates: (w.households.find((h) => h.id === p.hhId)?.members.length ?? 1) - 1, b: m.id, since: m.since, at: m.at, counted: m.counted, found: m.found, n: m.n, asked: 0,
        theft: thefts.filter((x) => x.b === m.id && x.t >= m.since && x.t <= m.at).reduce((n, x) => n + x.n, 0), truth };
      open.set(p.id, o2); matters.push(o2);
    }
    const o3 = open.get(p.id);
    if (o3 && m) { o3.asked = m.asked.length; if (m.worried !== undefined && !o3.recalled) o3.recalled = w.persons.filter((q) => q.hhId === p.hhId && q !== p).map((q) => `${q.name}: ${JSON.stringify((q.homeUse ?? []).filter((u) => u.id === m.id).map((u) => [u.at, u.n, u.how]))}`); o3.worried = m.worried; if (m.name) { o3.named = String(m.name.id); o3.how = m.name.how; if (m.name.raised !== undefined) o3.raised = true; } }
  }
  for (const e of w.events) if (e.id > lastEvent) {
    lastEvent = e.id;
    if (/missing/.test(e.text)) { lines.push(`d${(e.tick / DAY).toFixed(2)} ${e.text}`); const k = /found food missing/.test(e.text) ? 'worry' : /accounted for/.test(e.text) ? 'accounted' : /owned up/.test(e.text) ? 'owned up' : /accepted that/.test(e.text) ? 'denied, accepted' : 'denied'; events[k] = (events[k] ?? 0) + 1; }
  }
  if (flows.length > 20000) flows.splice(0, 10000);
  if (w.tick % (10 * DAY) === 0) console.log(`${seed} ${off ? 'off' : 'on'} day ${w.tick / DAY}: matters ${matters.length}, thefts ${thefts.length}, ${(ms / w.tick).toFixed(2)} ms/tick`);
}
for (const o of open.values()) o.end = 'open';
const by = (f: (m: Matter) => string): Record<string, number> => matters.reduce<Record<string, number>>((r, m) => { const k = f(m); r[k] = (r[k] ?? 0) + 1; return r; }, {});
const hit = (x: { t: number; b: number }, f: (m: Matter) => boolean): boolean => matters.some((m) => m.b === x.b && x.t >= m.since && x.t < m.at && f(m));
const size = (list: typeof planted) => ({ planted: list.length, noticed: list.filter((x) => hit(x, () => true)).length, worried: list.filter((x) => hit(x, (m) => m.worried !== undefined)).length });
const worried = matters.filter((m) => m.worried !== undefined);
const save = serializeWorld(w);
const summary = {
  seed, days, arm: off ? 'rich-no-found-missing' : '360', people: w.persons.filter((p) => p.alive).length, thefts: thefts.length, theftsUnseen: thefts.filter((t) => !t.seen).length,
  notices: matters.length, noticesAfterTheft: matters.filter((m) => m.theft > 0).length, worries: worried.length, falseWorries: worried.filter((m) => !m.theft).length,
  ends: by((m) => `${m.worried !== undefined ? 'worried' : 'asked'}:${m.end}`), named: matters.filter((m) => m.named).length, raised: matters.filter((m) => m.raised).length, alone: matters.filter((m) => !m.mates).length,
  ...(plant ? { planted: { alone: size(planted.filter((x) => !x.mates)), oneMate: size(planted.filter((x) => x.mates === 1)), more: size(planted.filter((x) => x.mates > 1)) } } : {}),
  events, conserved: conservationReport(w).ok, msPerTick: +(ms / w.tick).toFixed(3), saveBytes: save.length, stateBytes: JSON.stringify(w.persons.map((p) => [p.missing, p.missingPast, p.homeUse])).length,
  hash: createHash('sha256').update(save).digest('hex').slice(0, 16),
};
console.log(JSON.stringify(summary, null, 1));
if (out) writeFileSync(out, JSON.stringify({ summary, thefts, matters, lines }, null, 1));
