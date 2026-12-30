// Matched study of fetching before making (docs/OWN_FETCH.md). Lab only. One process per job: the switches are global.
//   node run.cjs checkpoint <seed> <checkpointDir>     day-30 world, own preferences on, fetching off
//   node run.cjs map <seed> <checkpointDir>            freeze the swapped-signal pairs from the checkpoint
//   node run.cjs arm <seed> <A|B|C> <runsDir>          continue the same checkpoint to the end of day 90
// STUDY_CK and STUDY_END shorten the days for a smoke test only; a counted run leaves them unset. Hooks here only read.
import { createWorld } from '../../src/sim/factory';
import { currentWorldSettings } from '../../src/sim/profiles';
import { hashWorld, stepWorld } from '../../src/sim/world';
import { deserializeWorld, serializeWorld } from '../../src/app/save';
import { conservationReport } from '../../src/sim/economy';
import { DAY } from '../../src/sim/constants';
import { ageYears, stageOf } from '../../src/sim/people';
import { beliefsByKind } from '../../src/sim/optutil';
import { PREF_DECAY_PER_DAY, PREF_NUDGE_MAX, PREF_STRONG_AFTER } from '../../src/sim/rules_327';
import { ownMakingBlock, ownPull, setOwnDonors, setOwnFetch, setOwnMaking } from '../../src/sim/own_making';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';

const [cmd, ...rest] = process.argv.slice(2);
const CK = Number(process.env.STUDY_CK ?? 30), END = Number(process.env.STUDY_END ?? 90);
const sha = (s: string) => createHash('sha256').update(s).digest('hex');
const put = (file: string, v: unknown) => writeFileSync(file, typeof v === 'string' ? v : JSON.stringify(v), { flag: 'wx' });
const periodOf = (tick: number) => (tick < 30 * DAY ? 'pre' : tick < 60 * DAY ? 'early' : 'late');
const adult = (w: any, p: any) => p.alive && stageOf(w, p) !== 'child';

/** the person's own pull, read from their own record whatever the donor map says */
function rawPull(w: any, p: any): number {
  const a = p?.felt?.areas?.craft;
  if (!a) return 0;
  const f = Math.pow(PREF_DECAY_PER_DAY, (w.tick - a.at) / DAY);
  return PREF_NUDGE_MAX * Math.max(-1, Math.min(1, a.e * f)) * Math.min(1, (a.n * f) / PREF_STRONG_AFTER);
}

const ESSENTIAL = new Set(['gather', 'harvest', 'till', 'hunt', 'fetch_water', 'haul', 'deposit', 'build', 'repair', 'cook', 'butcher']);
const FREE = new Set(['none', 'alone', 'wander', 'socialize', 'converse', 'rest']);

function collector(w: any, donors: Map<number, number>, follow: number[]) {
  const people: Record<string, any> = {};
  const world: Record<string, any> = {};
  const events: any[] = [];
  const promises = new Map<string, any>();
  const open = new Map<any, string>();
  const followed: Record<string, any> = {};
  let traced = 0;
  const blank = () => ({ starts: 0, startDays: [] as number[], done: 0, doneDays: [] as number[], ends: {} as Record<string, number>,
    fetch: {} as Record<string, number>, blocked: {} as Record<string, number[]>, samples: 0, awake: 0, walk: 0, make: 0, makeWalk: 0,
    fetchTime: 0, fetchWalk: 0, free: 0, severe: 0, essential: 0, mix: {} as Record<string, number>, offered: 0, offeredFetch: 0,
    wanting: 0, differs: 0, decisions: 0 });
  const P = (p: any) => (people[p.id] ??= { name: p.name, pre: blank(), early: blank(), late: blank() });
  const W = () => (world[periodOf(w.tick)] ??= { rankings: 0, conservationFailures: 0, days: 0 });
  const day = () => Math.floor(w.tick / DAY) + 1;
  const bump = (o: Record<string, number>, k: string, n = 1) => { o[k] = (o[k] ?? 0) + n; };
  w.hooks = {
    onActivityStart(p: any, a: any) {
      if (!a.data.own && !a.data.makeFetch) return;
      const what = a.data.own ? 'make' : 'fetch';
      open.set(a, what);
      const s = P(p)[periodOf(w.tick)];
      if (what === 'make') { s.starts++; if (!s.startDays.includes(day())) s.startDays.push(day()); }
      events.push({ t: w.tick, id: p.id, e: what + '-start', woodTaste: p.taste?.areas?.wood?.v ?? null, pull: ownPull(w, p) });
    },
    onActivityEnd(p: any, a: any, outcome: string, detail: string) {
      const what = open.get(a);
      if (!what) return;
      open.delete(a);
      const s = P(p)[periodOf(w.tick)];
      bump(s.ends, what + ':' + outcome + (outcome === 'success' ? '' : ':' + detail));
      if (what === 'make' && outcome === 'success') { s.done++; if (!s.doneDays.includes(day())) s.doneDays.push(day()); }
      events.push({ t: w.tick, id: p.id, e: what + '-end', outcome, detail, units: a.cycle });
    },
    onOwnFetch(p: any, e: string, detail: string, units: number) {
      if (e === 'wanted-blocked') return;
      const s = P(p)[periodOf(w.tick)];
      bump(s.fetch, e === 'released' || e === 'abandoned' ? e + ':' + detail : e);
      if (e === 'obtained') bump(s.fetch, 'units', units);
      events.push({ t: w.tick, id: p.id, e: 'fetch-' + e, detail, units });
    },
    onLegalRanking(ctx: any, ranked: any) {
      W().rankings++;
      const p = ctx.p;
      if (!adult(w, p)) return;
      const s = P(p)[periodOf(w.tick)];
      s.decisions++;
      if (ranked.some((o: any) => o.key === 'craft:own')) s.offered++;
      if (ranked.some((o: any) => o.key === 'craft:own:fetch')) s.offeredFetch++;
      const donor = donors.get(p.id);
      if (donor !== undefined) {
        const d = w.byId.get(donor);
        if ((rawPull(w, p) > 0) !== (!!d?.alive && rawPull(w, d) > 0)) s.differs++;
      }
      if (ownPull(w, p) > 0) {
        s.wanting++;
        const block = ownMakingBlock(ctx);
        if (block) { const days = (s.blocked[block] ??= []); if (!days.includes(day())) days.push(day()); }
      }
      if (ranked[0]?.key === 'craft:own:fetch' && traced < 5) {
        traced++;
        events.push({ t: w.tick, id: p.id, e: 'decision', needs: { ...p.needs },
          top: ranked.slice(0, 5).map((o: any) => ({ key: o.key, label: o.label, util: o.util, parts: o.parts })) });
      }
    },
  };
  function tick() {
    for (const p of w.persons) for (const c of p.commitments) {
      const k = p.id + ':' + c.id;
      const q = promises.get(k);
      if (!q) promises.set(k, { made: c.made, kind: c.kind, status: c.status });
      else q.status = c.status;
    }
    if (w.tick % 10 === 0) for (const p of w.persons) {
      if (!adult(w, p)) continue;
      const s = P(p)[periodOf(w.tick)];
      const a = p.activity, k = a?.kind ?? 'none';
      s.samples++;
      if (k !== 'sleep') s.awake++;
      const walking = a?.phase === 'travel';
      if (walking) s.walk++;
      if (a?.data?.own) { s.make++; if (walking) s.makeWalk++; }
      if (a?.data?.makeFetch) { s.fetchTime++; if (walking) s.fetchWalk++; }
      const n = p.needs;
      if (n.hunger < 15 || n.thirst < 15 || n.warmth < 15) s.severe++;
      if (ESSENTIAL.has(k) && !a?.data?.makeFetch) s.essential++;
      if (FREE.has(k) && !p.commitments.some((c: any) => c.status === 'active') && n.hunger >= 70 && n.thirst >= 70 && n.warmth >= 70 && n.energy >= 60) s.free++;
      const key = a?.data?.own ? 'own-making' : a?.data?.makeFetch ? 'own-fetch' : k + (a?.data?.stype ? ':' + a.data.stype : '');
      bump(s.mix, key);
      if (follow.includes(p.id)) bump(((followed[p.id] ??= {})[day()] ??= {}), key);
    }
    if (w.tick % DAY === 0) {
      const x = (world[periodOf(w.tick - 1)] ??= { rankings: 0, conservationFailures: 0, days: 0 });
      x.days++;
      if (!conservationReport(w).ok) x.conservationFailures++;
    }
  }
  const pulls: any[] = [];
  const snapshot = () => pulls.push({ day: Math.round(w.tick / DAY), rows: w.persons.filter((p: any) => adult(w, p)).map((p: any) => [p.id, rawPull(w, p), donors.get(p.id) ?? null]) });
  const result = () => ({ people, world, events: events.length, promises: [...promises.values()], followed, pulls });
  return { tick, result, events, snapshot };
}

const census = (w: any) => w.persons.filter((p: any) => p.alive).map((p: any) => ({ id: p.id, adult: stageOf(w, p) !== 'child', age: Math.round(ageYears(w, p)) }));

function run(w: any, untilDay: number, c: ReturnType<typeof collector>, tag: string) {
  const t0 = performance.now();
  while (w.tick < untilDay * DAY) {
    stepWorld(w);
    c.tick();
    if (w.tick % DAY === 0) {
      if (w.tick % (10 * DAY) === 0) c.snapshot();
      console.log(JSON.stringify({ tag, day: w.tick / DAY, people: w.persons.filter((p: any) => p.alive).length, seconds: Math.round((performance.now() - t0) / 1000) }));
    }
  }
  return (performance.now() - t0) / 1000;
}

if (cmd === 'checkpoint') {
  const [seed, out] = rest;
  setOwnMaking('own'); setOwnFetch(false); setOwnDonors(null);
  const w: any = createWorld(currentWorldSettings('large', seed, { immigration: true, harsh: false }));
  const c = collector(w, new Map(), []);
  const seconds = run(w, CK, c, seed);
  w.hooks = undefined;
  const text = serializeWorld(w);
  // replay: the loaded world must go on as the unsaved one does, and two loads must agree
  const roundtrip = serializeWorld(deserializeWorld(text)) === text;
  const a: any = deserializeWorld(text), b: any = deserializeWorld(text);
  for (let i = 0; i < 600; i++) { stepWorld(w); stepWorld(a); stepWorld(b); }
  const replay = { roundtrip, loadedMatchesUnsaved: hashWorld(a) === hashWorld(w), twoLoadsMatch: hashWorld(a) === hashWorld(b) };
  put(join(out, seed + '.save.json'), text);
  const at: any = deserializeWorld(text);
  put(join(out, seed + '.checkpoint.json'), { seed, day: CK, rulesVersion: at.settings.rulesVersion, switches: { ownMaking: 'own', fetch: false, donors: null },
    bytes: text.length, hash: sha(text), replay, seconds, census: census(at), stats: at.stats, ...c.result() });
  console.log('DONE ' + JSON.stringify(replay));
} else if (cmd === 'map') {
  const [seed, out] = rest;
  setOwnMaking('own'); setOwnFetch(false);
  const text = readFileSync(join(out, seed + '.save.json'), 'utf8');
  const w: any = deserializeWorld(text);
  const rows = w.persons.filter((p: any) => adult(w, p)).map((p: any) => {
    const home = w.byId.get(w.households.find((h: any) => h.id === p.hhId)?.homeId ?? p.homeId);
    const spare = (p.inv.wood ?? 0) >= 3 || (home?.store?.items?.wood ?? 0) >= 6;
    const tree = beliefsByKind(p, ['tree']).length > 0;
    return { id: p.id, age: Math.round(ageYears(w, p) * 10) / 10, skill: p.skills.craft, home: !!home, spare, tree, pull: rawPull(w, p), woodTaste: p.taste?.areas?.wood?.v ?? 0 };
  }).sort((a: any, b: any) => a.id - b.id);
  const need = 0.5; // points of pull; a pair also qualifies when only one of the two is positive
  const pairs: any[] = [];
  for (let i = 0; i < rows.length; i++) for (let j = i + 1; j < rows.length; j++) {
    const x = rows[i], y = rows[j];
    const opposed = (x.pull > 0) !== (y.pull > 0);
    if (!opposed && Math.abs(x.pull - y.pull) < need) continue;
    const cost = Math.abs(x.age - y.age) / 15 + Math.abs(x.skill - y.skill) / 0.5 + (x.spare !== y.spare ? 1 : 0) + (x.tree !== y.tree ? 1 : 0);
    if (cost <= 3) pairs.push({ a: x.id, b: y.id, cost, gap: Math.abs(x.pull - y.pull), opposed });
  }
  pairs.sort((p, q) => Number(q.opposed) - Number(p.opposed) || p.cost - q.cost || q.gap - p.gap || p.a - q.a || p.b - q.b);
  const used = new Set<number>(), chosen: any[] = [];
  for (const p of pairs) if (!used.has(p.a) && !used.has(p.b)) { used.add(p.a); used.add(p.b); chosen.push(p); }
  // five followed adults, picked before any continuation: strongest wish, lowest, no record, dislikes cutting wood, middle
  const byPull = [...rows].sort((a: any, b: any) => b.pull - a.pull || a.id - b.id);
  const follow: number[] = [];
  const take = (r: any) => { if (r && follow.length < 5 && !follow.includes(r.id)) follow.push(r.id); };
  take(byPull[0]);
  take(byPull[byPull.length - 1]);
  take(rows.find((r: any) => r.pull === 0 && !follow.includes(r.id)));
  take([...rows].sort((a: any, b: any) => a.woodTaste - b.woodTaste || a.id - b.id).find((r: any) => !follow.includes(r.id)));
  take(byPull[Math.floor(byPull.length / 2)]);
  for (const r of rows) take(r);
  const at = (id: number) => rows.find((r: any) => r.id === id)!;
  const summary = { adults: rows.length, paired: chosen.length * 2, positive: rows.filter((r: any) => r.pull > 0).length,
    negative: rows.filter((r: any) => r.pull < 0).length, none: rows.filter((r: any) => r.pull === 0).length,
    pairsWithDifferentSign: chosen.filter((p) => (at(p.a).pull > 0) !== (at(p.b).pull > 0)).length, withTree: rows.filter((r: any) => r.tree).length };
  put(join(out, seed + '.map.json'), { seed, checkpointHash: sha(text), need, summary, pairs: chosen, follow, rows });
  console.log('DONE ' + JSON.stringify(summary));
} else if (cmd === 'arm') {
  const [seed, arm, out] = rest;
  if (!['A', 'B', 'C'].includes(arm)) throw new Error('arm must be A, B or C');
  const ck = join(out, '..', 'checkpoints');
  const text = readFileSync(join(ck, seed + '.save.json'), 'utf8');
  const map = JSON.parse(readFileSync(join(ck, seed + '.map.json'), 'utf8'));
  if (map.checkpointHash !== sha(text)) throw new Error('mapping does not belong to this checkpoint');
  const file = join(out, seed + '-' + arm + '.json');
  if (existsSync(file)) throw new Error('already completed: ' + file);
  const donors = new Map<number, number>();
  for (const p of map.pairs) { donors.set(p.a, p.b); donors.set(p.b, p.a); }
  const switches = { ownMaking: 'own', fetch: arm !== 'A', donors: arm === 'C' };
  setOwnMaking('own'); setOwnFetch(switches.fetch); setOwnDonors(switches.donors ? donors : null);
  const a: any = deserializeWorld(text), b: any = deserializeWorld(text);
  for (let i = 0; i < 300; i++) { stepWorld(a); stepWorld(b); }
  const replay = hashWorld(a) === hashWorld(b);
  if (!replay) throw new Error('replay check failed');
  const w: any = deserializeWorld(text);
  const c = collector(w, donors, map.follow);
  const seconds = run(w, END, c, seed + '-' + arm);
  w.hooks = undefined;
  const save = serializeWorld(w);
  writeFileSync(join(out, seed + '-' + arm + '.save.json'), save);
  writeFileSync(join(out, seed + '-' + arm + '.events.jsonl'), c.events.map((e) => JSON.stringify(e)).join('\n') + '\n');
  put(file, { seed, arm, endDay: w.tick / DAY, rulesVersion: w.settings.rulesVersion, switches, checkpointHash: sha(text), replay, seconds,
    bytes: save.length, hash: sha(save), roundtrip: serializeWorld(deserializeWorld(save)) === save, conservation: conservationReport(w).ok,
    census: census(w), stats: w.stats, ...c.result() });
  console.log('DONE');
} else throw new Error('unknown command ' + cmd);
