// Read-only diagnosis of walking and of the cart chain (22 December 2026). It reuses observers/trip_shape.ts for the walks and adds, for each
// activity at its first walking sample, the planned path, the nearest known alternative and what the planner offered nearer; and for the cart,
// a funnel of adult samples plus a record of every cart plan. With --observe off it only steps the world, so the two hashes can be compared.
//   npx vite-node scripts/trips_carts_diag.ts -- --seed meadow --days 50 --windows 12,24,36,48 --len 2 --out <dir> [--observe off] [--compare <save dir>]
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { argsOf, worldFromArgs } from './world_args';
import { serializeWorld } from '../src/app/save';
import { DAY, SOURCE_ITEM, WEIGHT, BASE_SPEED } from '../src/sim/constants';
import { hashWorld, stepWorld } from '../src/sim/world';
import { ageYears, stageOf } from '../src/sim/people';
import { generateOptions, rankOptions } from '../src/sim/decision';
import { demandsOf, facilitiesOf, toolAvailable } from '../src/sim/production';
import { batchWanted, BATCH_MIN_BASE } from '../src/sim/batch_plan';
import { compileProject } from '../src/sim/project_compile';
import { nextProjectStep } from '../src/sim/project_step';
import { cartExperience } from '../src/sim/transport';
import { benchStock } from '../src/sim/site_supply';
import { setSeenStock } from '../src/sim/seen_stock';
import { terrainSpeed } from '../src/sim/pathfinding';
import { moveSpeed } from '../src/sim/activities';
import { conservationReport, weightOf } from '../src/sim/economy';
import { carryCap } from '../src/sim/people';
import { RECIPE_BY_ID } from '../src/sim/recipes';
import { timeCategory } from './observers/time_budget';
import { TripShape } from './observers/trip_shape';
import type { Belief, Person, World } from '../src/sim/types';

const { opt } = argsOf(process.argv);
const out = opt('out', ''), observe = opt('observe', 'on') !== 'off', len = Number(opt('len', '2')), days = Number(opt('days', '50'));
if (!out) throw new Error('--out needed');
mkdirSync(out, { recursive: true });
const windows = opt('windows', '12,24,36,48').split(',').filter(Boolean).map(Number);
const { w } = worldFromArgs(opt, 'meadow');
if (opt('arm', '') === 'rich-no-seen-stock') setSeenStock(false); // the existing lab switch, nothing new
else if (opt('arm', '')) throw new Error('unknown arm');
const seed = w.settings.seed, compare = opt('compare', '');
const r2 = (x: number) => Math.round(x * 100) / 100;
const hy = (x: number, y: number) => Math.hypot(x, y);
const isSource = (k: string) => Object.hasOwn(SOURCE_ITEM, k);

// ---- walks
interface Extra {
  actId: number; person: number; kind: string; tick: number; key: string; planned: number; straight: number; targetKind: string; item: string;
  chosenDist: number; knownNearer: number | null; knownNearerSeenAge: number | null; realNearest: number | null;
  offered: boolean; offeredUtil: number | null; offeredNearer: { key: string; eta: number; util: number; chosenEta: number } | null; sameKindOffers: number;
  srcBelieved: number | null; srcReal: number | null; room: number; parts: unknown; planStep: string; planMakes: string; needless: boolean | null; benchHas: number | null; benchNeeds: number | null; purpose: string; forSite: number; plan: string; label: string;
}
let trips: TripShape | null = null, detach: (() => void) | null = null, extra: Map<string, Extra> = new Map();
let speed: Record<string, number> = {};
const add = (r: Record<string, number>, k: string, n = 1) => { r[k] = (r[k] ?? 0) + n; };
const posOf = (id: number) => { const e = w.byId.get(id) as any; return e && typeof e.x === 'number' ? { x: e.x + (e.w ? e.w / 2 : 0), y: e.y + (e.h ? e.h / 2 : 0) } : null; };
const bpos = (b: Belief) => ({ x: b.x, y: b.y });

function look(p: Person): void {
  const a = p.activity!;
  const id = a.id + '|' + a.kind + '|' + a.targetId;
  if (extra.has(id) || !a.path.length) return;
  let planned = 0, x = p.x, y = p.y;
  for (let i = a.pi; i + 1 < a.path.length; i += 2) { planned += hy(a.path[i] - x, a.path[i + 1] - y); x = a.path[i]; y = a.path[i + 1]; }
  const tb = p.beliefs[a.targetId], te = w.byId.get(a.targetId) as any;
  const tkind = tb ? (tb.kind === 'building' ? 'building:' + tb.btype : tb.kind) : te ? (te.ent === 'building' ? 'building:' + te.type : te.ent) : a.targetType;
  const d0 = hy((tb?.x ?? a.tx) - p.x, (tb?.y ?? a.ty) - p.y);
  const known = Object.values(p.beliefs) as Belief[];
  let alts: Belief[] = [], item = '';
  const want = (a.data.items ?? null) as Record<string, number> | null;
  if (a.kind === 'gather' && tb && isSource(tb.kind)) {
    item = (SOURCE_ITEM as any)[tb.kind];
    alts = known.filter((b) => b.id !== a.targetId && isSource(b.kind) && (SOURCE_ITEM as any)[b.kind] === item && b.amount >= 1 && !b.state);
  } else if (a.kind === 'withdraw' && want) {
    item = Object.keys(want).filter((k) => want[k] > 0).join('+');
    const ks = Object.keys(want).filter((k) => want[k] > 0);
    alts = known.filter((b) => b.id !== a.targetId && (b.kind === 'pile' || b.kind === 'building' && (b.hh === p.hhId || b.hh === 0)) && ks.some((k) => ((b.items as any)?.[k] ?? 0) > 0));
  } else if (a.kind === 'deposit') {
    item = 'store';
    alts = known.filter((b) => b.id !== a.targetId && b.kind === 'building' && (b.hh === p.hhId || b.btype === 'storehouse' || b.btype === 'granary') && tb?.btype === b.btype);
  } else if (a.kind === 'operate') {
    item = String(a.data.recipe ?? '');
    alts = known.filter((b) => b.id !== a.targetId && b.kind === 'building' && b.btype === tb?.btype && (b.hh === p.hhId || b.hh === 0));
  } else if (a.kind === 'drink' || a.kind === 'fetch_water') {
    item = 'water';
    alts = known.filter((b) => b.id !== a.targetId && (b.kind === 'water' || b.btype === 'well'));
  }
  let kn: number | null = null, ka: number | null = null;
  for (const b of alts) { const q = bpos(b), d = hy(q.x - p.x, q.y - p.y); if (d < d0 - 2 && (kn === null || d < kn)) { kn = d; ka = w.tick - b.seen; } }
  let real: number | null = null;
  if (a.kind === 'gather' && item) for (const s of w.sources) { if ((SOURCE_ITEM as any)[(s as any).type] !== item || (s as any).amount < 1) continue; const d = hy(s.x - p.x, s.y - p.y); if (real === null || d < real) real = d; }
  const ctx = generateOptions(w, p, true, true), key = String(a.data.optKey ?? '');
  const mine = ctx.options.find((o) => o.key === key);
  const same = ctx.options.filter((o) => o.key !== key && o.kind === a.kind && (mine ? o.yields === mine.yields && o.need === mine.need && o.goal === mine.goal : false));
  const near = mine ? same.filter((o) => o.eta < mine.eta * 0.75).sort((m, n) => m.eta - n.eta)[0] : undefined;
  const plans = p.intentions.filter((i) => i.status === 'active' && i.stepKey === key);
  // a walk that serves a workshop plan: the step it serves, and whether the holder's own record of the bench already meets it
  let planStep = '', planMakes = '', needless: boolean | null = null, benchHas: number | null = null, benchNeeds: number | null = null;
  for (const i of p.intentions) {
    if (i.status !== 'active' || !i.project) continue;
    const s = nextProjectStep(ctx, i.project, i), it = s.node.item as string, items = (a.data.items ?? {}) as Record<string, number>;
    const fits = s.phase === 'deposit' ? a.kind === 'deposit' && a.targetId === s.target && (items[it] ?? 0) > 0 : s.phase === 'acquire' ? (a.kind === 'gather' && item === it || a.kind === 'withdraw' && (items[it] ?? 0) > 0) && (a.goal === i.goal || a.data.optKey === i.stepKey || mine?.goal === i.goal) : false;
    if (!fits) continue;
    planStep = s.phase + ' ' + it; planMakes = i.makes; const dest = s.node.destination ? p.beliefs[s.node.destination] : undefined;
    if (dest) { benchNeeds = s.node.quantity; benchHas = benchStock(w, dest, it as never, dest.items?.[it as never] ?? 0, p); needless = benchHas >= benchNeeds; }
    break;
  }
  extra.set(id, {
    actId: a.id, person: p.id, kind: a.kind, tick: w.tick, key, planned: r2(planned), straight: r2(hy(a.spotX - p.x, a.spotY - p.y)), targetKind: tkind, item,
    chosenDist: r2(d0), knownNearer: kn === null ? null : r2(kn), knownNearerSeenAge: ka, realNearest: real === null ? null : r2(real),
    offered: !!mine, offeredUtil: mine ? r2(mine.util) : null, sameKindOffers: same.length,
    offeredNearer: near && mine ? { key: near.key, eta: r2(near.eta), util: r2(near.util), chosenEta: r2(mine.eta) } : null,
    srcBelieved: tb ? tb.amount : null, srcReal: te && typeof te.amount === 'number' ? te.amount : null, room: r2(carryCap(w, p) - weightOf(p.inv)), parts: mine && a.kind !== 'drink' ? mine.parts.slice(0, 6) : null, planStep, planMakes, needless, benchHas, benchNeeds, purpose: a.goal.slice(0, 80), forSite: Number(a.data.siteId ?? a.data.forSite ?? 0), plan: plans.map((i) => i.kind).join('+'), label: a.label.slice(0, 80),
  });
}
let before: { p: Person; x: number; y: number }[] = [];
function sampleWalks(): void {
  trips!.sampleTick(w);
  before = [];
  for (const p of w.persons) {
    if (!p.alive || ageYears(w, p) < 12) continue;
    if (p.pose !== 'sleep') add(speed, 'awake');
    const a = p.activity;
    if (!a || timeCategory(p, w.tick) !== 'travel') continue;
    look(p);
    add(speed, 'ticks');
    add(speed, 'terrain', terrainSpeed(w, p.x, p.y));
    add(speed, 'load', 1 - 0.22 * Math.min(1, weightOf(p.inv) / carryCap(w, p)));
    add(speed, 'storm', 1 - 0.16 * w.weather.storm);
    add(speed, 'dark', w.light < 0.3 ? 0.93 : 1);
    add(speed, 'tired', p.needs.energy < 15 ? 0.82 : 1);
    add(speed, 'health', p.health < 70 ? 0.55 + 0.45 * (p.health / 70) : 1);
    add(speed, 'elder', stageOf(w, p) === 'elder' ? 0.8 : 1);
    add(speed, 'moveSpeed', moveSpeed(w, p, false) / BASE_SPEED);
    before.push({ p, x: p.x, y: p.y });
  }
}
function afterStep(): void { for (const b of before) add(speed, 'moved', hy(b.p.x - b.x, b.p.y - b.y) / BASE_SPEED); }

// ---- carts
const funnel: Record<string, Record<string, number>> = {};
const why: Record<string, Record<string, number>> = {};
const people: Record<string, Set<number>> = {};
const f = (stage: string, p: Person) => { const k = String(Math.floor((w.tick - 1) / (12 * DAY)) * 12); add(funnel[k] ??= {}, stage); (people[stage] ??= new Set()).add(p.id); };
const y = (group: string, s: string) => add(why[group] ??= {}, s);
interface PlanRec { id: number; person: number; name: string; since: number; nodes: unknown; status: string; reason: string; ended: number; steps: { tick: number; step: string }[]; samples: unknown[]; ticksByActivity: Record<string, number> }
const plans = new Map<number, PlanRec>();
const yard: unknown[] = [];
const firstYard: { day: number; id: number; hh: number }[] = [];
const cartsBuilt: unknown[] = [];
function cartSamples(): void {
  for (const p of w.persons) {
    if (!p.alive || stageOf(w, p) !== 'adult') continue;
    f('0 adult samples', p);
    const ctx = generateOptions(w, p, true, true), dem = demandsOf(ctx), cart = dem.find((d) => d.item === 'cart');
    let heavy = 0;
    for (const s of Object.values(p.beliefs) as Belief[]) if (s.kind === 'site' && (s.hh === p.hhId || s.hh === 0)) for (const k of Object.keys(s.need ?? {})) heavy += ((s.need as any)[k] ?? 0) * (WEIGHT as any)[k];
    const exp = cartExperience(ctx), fac = facilitiesOf(ctx, 'timber_yard')[0], r = RECIPE_BY_ID.build_cart;
    if (heavy >= 40) f('1a knows 40 weight of site need', p);
    if (exp) f('1b has the carrying experience', p);
    if (heavy >= 40 && p.skills.build >= 0.9) f('1c site need and build skill 0.9', p);
    if (fac) f('1d knows a yard open to them', p);
    if (!cart) continue;
    f('2 wants a cart', p);
    if (exp) f('2b of them on experience', p);
    y('base of the want', cart.base < BATCH_MIN_BASE ? 'below the floor of 8' : '8 or more');
    if (cart.base < BATCH_MIN_BASE) continue;
    f('3 base at the floor', p);
    if (!fac) { y('gate', 'no yard known and open'); continue; }
    f('4 knows a yard', p);
    const c = compileProject(ctx, { item: 'cart', quantity: 1, tier: 0 });
    if (!toolAvailable(ctx, fac, r)) y('hammer', 'none in hand or on the rack'); else { y('hammer', 'to hand'); f('4b hammer to hand', p); }
    if (!c.ok) { y('gate', 'compile: ' + c.reason); continue; }
    f('5 a project compiles', p);
    y('graph size', String(c.graph.nodes.length));
    const bw = batchWanted(ctx);
    if (bw?.item !== 'cart') { y('gate', 'planner picks ' + (bw?.item ?? 'nothing')); continue; }
    f('6 planner picks the cart', p);
    const live = p.intentions.filter((i) => i.status === 'active');
    const last = [...p.intentions].reverse().find((i) => i.kind === 'batch');
    const cool = !!last && w.tick - (last.status === 'active' ? last.since : last.ended || last.since) < DAY;
    const own = live.find((i) => i.makes === 'cart');
    const slot = own ? 'already on it' : ctx.criticals.length || ctx.dangers.length ? 'critical need or danger' : live.some((i) => i.kind === 'batch') ? 'another batch: ' + live.find((i) => i.kind === 'batch')!.makes : live.some((i) => i.kind !== 'night') ? 'slot held by ' + live.filter((i) => i.kind !== 'night').map((i) => i.kind).sort().join('+') : cool ? 'batch cooldown' : 'free';
    y('slot', slot);
    if (slot === 'free') f('7 slot free', p);
    if (own) f('8 holds a cart plan', p);
  }
}
function planTick(): void {
  for (const p of w.persons) for (const i of p.intentions) {
    if (i.makes !== 'cart') continue;
    let r = plans.get(i.id);
    if (!r) plans.set(i.id, r = { id: i.id, person: p.id, name: p.name, since: i.since, nodes: i.project?.nodes.map((n) => ({ id: n.id, item: n.item, q: n.quantity, method: n.method, recipe: n.recipe, dest: n.destination, deps: n.dependencies })), status: i.status, reason: '', ended: 0, steps: [], samples: [], ticksByActivity: {} });
    r.status = i.status; r.reason = i.reason; r.ended = i.ended;
    if (i.status !== 'active') continue;
    if (r.steps.at(-1)?.step !== i.step) r.steps.push({ tick: w.tick, step: i.step });
    const a = p.activity, serving = !!a && !!i.stepKey && a.data.optKey === i.stepKey;
    add(r.ticksByActivity, serving ? 'on the step: ' + a!.phase : p.pose === 'sleep' ? 'asleep' : a ? a.kind : 'none');
    if (w.tick % 120 === 0 && p.alive && i.project) {
      const ctx = generateOptions(w, p, true, true), s = nextProjectStep(ctx, i.project, i), rank = rankOptions(ctx);
      const mine = rank.findIndex((o) => o.key === i.stepKey || !!o.yields && s.phase === 'acquire' && o.yields === s.node.item);
      const yb = p.beliefs[i.aboutId], ye = w.byId.get(i.aboutId) as any;
      r.samples.push({ day: r2(w.tick / DAY), step: `${s.phase} ${s.node.item} x${s.quantity}`, target: s.target, doing: a ? `${a.kind}/${a.phase}` : '', dist: yb ? r2(hy(yb.x - p.x, yb.y - p.y)) : null, rank: mine, util: mine >= 0 ? r2(rank[mine].util) : null, top: rank[0] ? `${rank[0].kind} ${r2(rank[0].util)}` : '',
        blocked: ctx.blocked.filter((o) => /wood|stone|plank|handle|hammer|cart/i.test(o.label + o.goal)).slice(0, 4).map((o) => `${o.label}: ${o.blocked}`), shelf: ye?.store?.items ? { ...ye.store.items } : null, shelfWeight: ye ? r2(weightOf(ye.store.items)) : null, bench: yb ? { wood: benchStock(w, yb, 'wood', yb.items?.wood ?? 0, p), planks: benchStock(w, yb, 'planks', yb.items?.planks ?? 0, p) } : null, need: s.node.quantity, dest: s.node.destination === i.aboutId, pack: { ...p.inv }, needs: Object.fromEntries(Object.entries(p.needs).map(([k, v]) => [k, Math.round(v as number)])) });
    }
  }
}
function hooks(): void {
  w.hooks = {
    onActivityStart(p, a) { const r = a.data.recipe as string | undefined; if (a.kind === 'operate' && r && /cart|handles|planks/.test(r)) yard.push({ tick: w.tick, ev: 'start', person: p.id, recipe: r, target: a.targetId }); },
    onActivityEnd(p, a, outcome, detail) { const r = a.data.recipe as string | undefined; if (a.kind === 'operate' && r && /cart|handles|planks/.test(r)) yard.push({ tick: w.tick, ev: 'end', person: p.id, recipe: r, outcome, detail: String(detail).slice(0, 90) }); if (a.kind === 'craft' && /hammer|saw/.test(JSON.stringify(a.data))) yard.push({ tick: w.tick, ev: 'craft', person: p.id, what: a.label, outcome, detail: String(detail).slice(0, 90) }); },
  };
}

if (observe) hooks();
const t0 = Date.now(), hashes: Record<string, string> = {}, same: Record<string, boolean> = {}, daily: unknown[] = [];
const end = Math.round(days * DAY);
let carts0 = 0, win = -1;
const open = (d: number) => { win = d; trips = new TripShape(); detach = trips.attach(w); extra = new Map(); speed = {}; };
const close = () => {
  trips!.finish(w); detach!();
  writeFileSync(`${out}/${seed}-walks-day${win}.json`, JSON.stringify({ seed, day: win, len, people12: w.persons.filter((p) => p.alive && ageYears(w, p) >= 12).length, people: w.persons.filter((p) => p.alive).length, speed, trips: trips!.tripRows(), extra: [...extra.values()] }));
  trips = null; win = -1;
};
if (observe && windows.includes(w.tick / DAY)) open(w.tick / DAY);
while (w.tick < end) {
  if (trips) sampleWalks();
  stepWorld(w);
  if (trips) afterStep();
  if (observe) {
    planTick();
    if (w.carts.length !== carts0) { cartsBuilt.push({ day: r2(w.tick / DAY), n: w.carts.length }); carts0 = w.carts.length; }
    if (w.tick % 60 === 0) for (const b of w.buildings) if (b.type === 'timber_yard' && !firstYard.some((q) => q.id === b.id)) firstYard.push({ day: r2(w.tick / DAY), id: b.id, hh: b.hhId });
    if (w.tick % 240 === 0) cartSamples();
  }
  if (w.tick % DAY === 0) {
    const d = w.tick / DAY;
    if (d % 12 === 0 || d === 50 || w.tick === end) {
      hashes[d] = hashWorld(w);
      const save = `${compare}/${seed}-day${d}.save.json`;
      if (compare && existsSync(save)) { const h = w.hooks; delete w.hooks; same[d] = serializeWorld(w) === readFileSync(save, 'utf8'); w.hooks = h; }
    }
    if (!conservationReport(w).ok) throw new Error('conservation');
    if (observe) daily.push({ d, people: w.persons.filter((p) => p.alive).length, buildings: w.buildings.length, sites: w.sites.length, yards: w.buildings.filter((b) => b.type === 'timber_yard').length, hammers: w.tools?.filter((t: any) => t.kind === 'hammer').length ?? null, carts: w.carts.length });
    if (trips && d >= win + len) close();
    if (observe && windows.includes(d) && d < days) open(d);
    console.error(`${seed} day ${d} people ${w.persons.filter((p) => p.alive).length} ${((Date.now() - t0) / 1000).toFixed(0)}s ${hashes[d] ?? ''} ${same[d] ?? ''}`);
  }
}
const reasons = Object.fromEntries(Object.entries(w.ledger.reasons).filter(([k]) => /hammer|handles|planks|cart|saw/.test(k)));
writeFileSync(`${out}/${seed}-carts${observe ? '' : '-off'}.json`, JSON.stringify({ seed, days, observe, hashes, sameAsSave: same, funnel, why, peopleAtStage: Object.fromEntries(Object.entries(people).map(([k, s]) => [k, s.size])), plans: [...plans.values()], yard, firstYard, cartsBuilt, daily, reasons, sites: w.sites.map((s) => ({ type: s.type, hh: s.hhId, required: s.required, delivered: s.delivered, used: s.used })) }));
console.error('done');
