// Cart lifecycle baseline (docs/CART_BASELINE_METHOD_323.md): read-only. Writes events.jsonl, daily.jsonl and progress.json as it goes.
// Usage: vite-node scripts/cart_lifecycle_baseline.ts <out> <meadow|river|forest> [days]
import { appendFileSync, existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { createWorld } from '../src/sim/factory';
import { currentWorldSettings } from '../src/sim/profiles';
import { hashWorld, stepWorld } from '../src/sim/world';
import { serializeWorld } from '../src/app/save';
import { DAY } from '../src/sim/constants';
import { conservationReport, weightOf } from '../src/sim/economy';
import { stageOf } from '../src/sim/people';
import { generateOptions } from '../src/sim/decision';
import { demandsOf } from '../src/sim/production';
import { gitProvenance, sourceManifest } from './observers/provenance';
import type { Items } from '../src/sim/types';

const [out, seed, daysArg] = process.argv.slice(2);
const days = Number(daysArg ?? 45);
if (!out || existsSync(out) || !['meadow', 'river', 'forest'].includes(seed) || !Number.isInteger(days) || days < 1 || days > 100) throw new Error('Fresh output, registered seed and 1-100 days required');
mkdirSync(out, { recursive: true });
const paths = readdirSync('src', { recursive: true }).map(String).filter((p) => p.endsWith('.ts')).map((p) => 'src/' + p).concat(['scripts/cart_lifecycle_baseline.ts']).sort();
const source = sourceManifest(paths);
const w = createWorld(currentWorldSettings('normal', seed as 'river', { immigration: false }));
writeFileSync(`${out}/provenance.json`, JSON.stringify({ ...gitProvenance(), source, rules: w.settings.rulesVersion, seed, days, method: 'docs/CART_BASELINE_METHOD_323.md' }, null, 2));
const log = (file: string, row: unknown): void => appendFileSync(`${out}/${file}`, JSON.stringify(row) + '\n');
const r1 = (n: number): number => Math.round(n * 10) / 10;

interface Trip { id: number; kind: string; pid: number; start: number; from: number; to: number; toType: string; dist: number; planned: number; loaded: number; ticks: Record<string, number>; walked: number }
const trips = new Map<number, Trip>();
const entType = (id: number): string => { const e = w.byId.get(id); return !e ? 'gone' : e.ent === 'building' || e.ent === 'site' ? `${e.ent}:${e.type}` : e.ent; };
const itemsWeight = (v: unknown): number => (v && typeof v === 'object' ? weightOf(v as Items) : 0);
const posOf = (id: number): { x: number; y: number } | null => { const e = w.byId.get(id) as { x?: number; y?: number } | undefined; return e && typeof e.x === 'number' && typeof e.y === 'number' ? { x: e.x, y: e.y } : null; };

const planSeen = new Map<number, { pid: number; name: string; since: number; status: string; reason: string }>();
const demandPeople = new Set<number>();
const planPeople = new Set<number>();
const counts = { adultSamples: 0, demandSamples: 0 };
const cartIds = new Set<number>();
const cartDay = new Map<number, { pulled: number; loadedParked: number; emptyParked: number }>();
const sites = new Map<number, { type: string; x: number; y: number; first: number; cartWeight: number; handWeight: number }>();
let carts0 = 0;

w.hooks = {
  onActivityStart(p, a) {
    if (a.kind !== 'cart_haul' && a.kind !== 'haul') return;
    const from = Number(a.data.fromId ?? 0), to = Number(a.data.toId ?? a.targetId ?? 0);
    const f = posOf(from), t = posOf(to);
    trips.set(a.id, { id: a.id, kind: a.kind, pid: p.id, start: w.tick, from, to, toType: entType(to), dist: f && t ? r1(Math.hypot(f.x - t.x, f.y - t.y)) : -1, planned: r1(itemsWeight(a.data.items)), loaded: 0, ticks: {}, walked: 0 });
  },
  onActivityEnd(p, a, outcome, detail) {
    const t = trips.get(a.id);
    if (!t) return;
    trips.delete(a.id);
    const total = w.tick - t.start;
    const delivered = outcome === 'success' ? (t.kind === 'cart_haul' ? t.loaded || t.planned : t.planned) : 0;
    log('events.jsonl', { ev: 'trip', tick: w.tick, ...t, walked: r1(t.walked), total, outcome, detail: String(detail).slice(0, 120), delivered });
    const s = sites.get(t.to);
    if (s && delivered > 0) { if (t.kind === 'cart_haul') s.cartWeight += delivered; else s.handWeight += delivered; }
  },
};

const began = Date.now();
let stop = 'horizon';
let mutated = false;
while (w.tick < days * DAY) {
  stepWorld(w);
  for (const p of w.persons) {
    const a = p.activity;
    if (!a) continue;
    const t = trips.get(a.id);
    if (!t) continue;
    const k = `${a.data.leg ?? '-'}:${a.phase}`;
    t.ticks[k] = (t.ticks[k] ?? 0) + 1;
    t.walked += Math.hypot(p.x - p.px, p.y - p.py);
    if (t.kind === 'cart_haul' && a.data.leg === 2 && t.loaded === 0) { const c = w.carts.find((x) => x.puller === p.id); if (c) t.loaded = r1(weightOf(c.load)); }
  }
  for (const c of w.carts) {
    if (!cartIds.has(c.id)) { cartIds.add(c.id); log('events.jsonl', { ev: 'cart_built', tick: w.tick, day: r1(w.tick / DAY), id: c.id, ownerHh: c.ownerHh, nth: cartIds.size }); }
    const d = cartDay.get(c.id) ?? { pulled: 0, loadedParked: 0, emptyParked: 0 };
    if (c.puller) d.pulled++; else if (weightOf(c.load) > 0.01) d.loadedParked++; else d.emptyParked++;
    cartDay.set(c.id, d);
  }
  if (w.carts.length < carts0) {
    const live = new Set(w.carts.map((c) => c.id));
    for (const id of cartIds) if (!live.has(id) && cartDay.has(id)) { log('events.jsonl', { ev: 'cart_gone', tick: w.tick, id, ...cartDay.get(id) }); cartDay.delete(id); }
  }
  carts0 = w.carts.length;
  if (w.tick % 60 === 0) {
    for (const s of w.sites) if (!sites.has(s.id)) sites.set(s.id, { type: s.type, x: s.x, y: s.y, first: w.tick, cartWeight: 0, handWeight: 0 });
    const live = new Set(w.sites.map((s) => s.id));
    for (const [id, s] of sites) {
      if (live.has(id)) continue;
      const built = w.buildings.some((b) => b.x === s.x && b.y === s.y);
      log('events.jsonl', { ev: 'site_end', tick: w.tick, id, type: s.type, first: s.first, ticks: w.tick - s.first, completed: built, cartWeight: r1(s.cartWeight), handWeight: r1(s.handWeight) });
      sites.delete(id);
    }
    for (const p of w.persons) {
      for (const i of p.intentions) {
        if (i.makes !== 'cart') continue;
        const prev = planSeen.get(i.id);
        if (!prev) { planPeople.add(p.id); log('events.jsonl', { ev: 'cart_plan', tick: w.tick, id: i.id, pid: p.id, name: p.name, since: i.since }); }
        if (!prev || prev.status !== i.status) { planSeen.set(i.id, { pid: p.id, name: p.name, since: i.since, status: i.status, reason: String(i.reason ?? '') }); if (prev) log('events.jsonl', { ev: 'cart_plan_status', tick: w.tick, id: i.id, status: i.status, reason: String(i.reason ?? '').slice(0, 160), step: i.step }); }
      }
    }
  }
  if (w.tick % 240 === 0) {
    const before = w.tick % 2400 === 0 ? serializeWorld(w) : '';
    for (const p of w.persons) {
      if (!p.alive || stageOf(w, p) !== 'adult') continue;
      counts.adultSamples++;
      if (demandsOf(generateOptions(w, p, true, true)).some((d) => d.item === 'cart')) { counts.demandSamples++; demandPeople.add(p.id); }
    }
    if (before && serializeWorld(w) !== before) { mutated = true; stop = 'observer mutated state'; break; }
  }
  if (w.tick % DAY === 0) {
    const day = w.tick / DAY;
    log('daily.jsonl', { day, carts: w.carts.length, alive: w.persons.filter((p) => p.alive).length, sites: w.sites.length, counts, demandPeople: demandPeople.size, planPeople: planPeople.size, plans: planSeen.size, cartDay: Object.fromEntries([...cartDay].map(([id, d]) => [id, d])) });
    writeFileSync(`${out}/progress.json`, JSON.stringify({ day, tick: w.tick, seconds: (Date.now() - began) / 1000, hash: hashWorld(w) }));
    if (!conservationReport(w).ok) { stop = 'conservation'; break; }
  }
}
const sourceNow = sourceManifest(paths);
const sameSource = JSON.stringify(source) === JSON.stringify(sourceNow);
const open = [...planSeen].filter(([, v]) => v.status === 'active').length;
log('events.jsonl', { ev: 'final', tick: w.tick, stop, mutated, sameSource, seconds: (Date.now() - began) / 1000, carts: w.carts.length, counts, demandPeople: demandPeople.size, planPeople: planPeople.size, plans: planSeen.size, plansActiveAtEnd: open, finalStatuses: [...planSeen].map(([id, v]) => ({ id, ...v })), hash: hashWorld(w), conservation: conservationReport(w).ok });
console.log(JSON.stringify({ seed, stop, sameSource, tick: w.tick, carts: w.carts.length, plans: planSeen.size }));
if (stop !== 'horizon' || !sameSource) process.exitCode = 1;
