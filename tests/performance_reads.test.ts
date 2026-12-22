// The derived reads behind the 22 December 2026 speed work (docs/SIMULATION_PERFORMANCE_OPTIMISATION.md). None of it may change what
// anybody sees, remembers or does, so each is held here to the plain way of working out the same thing.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { deserializeWorld, serializeWorld } from '../src/app/save';
import { beliefsLearned, beliefsOf, beliefsOfKinds, anyBelief, knowsKind, type ListedKind } from '../src/sim/belief_reads';
import { sharesAtSight } from '../src/sim/bench_access';
import { clothingWarmth, TEXTILES, textileProtection } from '../src/sim/clothing';
import { createWorld } from '../src/sim/factory';
import { delBelief, observe, putBelief } from '../src/sim/knowledge';
import { tellBelief } from '../src/sim/news';
import { friendlyTo } from '../src/sim/options_work';
import { makeCtx } from '../src/sim/optutil';
import { perceive } from '../src/sim/perception';
import { currentWorldSettings } from '../src/sim/profiles';
import { distToFootprint, gridInsert, gridQuery, gridQueryStanding, gridRemove } from '../src/sim/registry';
import { notedRelations, relationsOf } from '../src/sim/relation_list';
import { personalHandovers } from '../src/sim/handover_state';
import { noteFavorWarmth } from '../src/sim/social_gravity';
import { affinityOf, relOf } from '../src/sim/relations';
import { RNG } from '../src/sim/rng';
import { markHolders, toolsHeldBy } from '../src/sim/toolreg';
import type { Belief, BeliefKind, Entity, Person, World } from '../src/sim/types';
import { hashWorld, stepWorld } from '../src/sim/world';

const run = (w: World, n: number): World => { for (let i = 0; i < n; i++) stepWorld(w); return w; };
const fresh = (seed: string): World => createWorld(currentWorldSettings('normal', seed));
/** one settlement that has got going, shared by the tests that only read; the others take a copy of it */
const text = serializeWorld(run(fresh('meadow'), 1500));
const lived = (): World => deserializeWorld(text);
const alive = (w: World): Person[] => w.persons.filter((p) => p.alive);

function checkMemory(p: Person): void {
  const all = Object.values(p.beliefs);
  const kinds = Object.keys(p.bykind) as BeliefKind[];
  for (const kind of kinds) {
    expect(beliefsLearned(p, kind)).toEqual((p.bykind[kind] ?? []).map((id) => p.beliefs[id]));
    if (kind === 'flood') continue;
    const plain = all.filter((b) => b.kind === kind);
    const read = beliefsOf(p, kind);
    expect(read.length).toBe(plain.length);
    expect(read.every((b, i) => b === plain[i])).toBe(true); // the very same records, in the same order
    expect(knowsKind(p, kind)).toBe(plain.length > 0);
    expect(anyBelief(p, kind, (b) => b.amount > 2)).toBe(plain.some((b) => b.amount > 2));
  }
  const some: ListedKind[] = ['building', 'pile', 'tree', 'water'];
  const plain = all.filter((b) => (some as string[]).includes(b.kind));
  expect(beliefsOfKinds(p, some).every((b, i) => b === plain[i])).toBe(true);
}

it('reads one kind of belief as a walk through the whole memory would, at every moment of a settlement’s day', () => {
  const w = lived();
  for (let k = 0; k < 12; k++) {
    run(w, 37);
    for (const p of alive(w)) checkMemory(p);
  }
});

it('drops its lists when a belief is put in, replaced, given another kind or forgotten', () => {
  const p = alive(lived())[0];
  const b = (id: number, kind: BeliefKind): Belief => ({ id, kind, x: 1, y: 1, amount: 1, max: 1, seen: 0, src: 'seen', from: 0, learned: 0 });
  checkMemory(p);
  putBelief(p, b(900001, 'tree')); checkMemory(p);
  putBelief(p, b(900000, 'tree')); checkMemory(p); // learned later, lower id
  putBelief(p, b(900001, 'tree')); checkMemory(p); // replaced by a new record
  putBelief(p, b(900001, 'rock')); checkMemory(p); // now another kind
  delBelief(p, 900000); checkMemory(p);
  delBelief(p, 900001); checkMemory(p);
  expect(() => (beliefsOf(p, 'chick' as ListedKind) as Belief[]).push(b(1, 'tree'))).toThrow(); // the shared empty list cannot be written on
});

it('lists relations as Object.values does, and a new acquaintance joins the list at once', () => {
  const w = lived();
  for (const p of alive(w)) {
    expect(relationsOf(p)).toEqual(Object.values(p.relations));
    relOf(p, 3); // a low id, met last
    relOf(p, 990000);
    const now = Object.values(p.relations);
    expect(relationsOf(p).length).toBe(now.length);
    expect(relationsOf(p).every((r, i) => r === now[i])).toBe(true);
  }
});

it('finds the few relations with a note on them, from the moment the note is written', () => {
  const w = lived();
  const [a, b] = alive(w);
  const check = (p: Person): void => {
    const all = Object.values(p.relations);
    expect(notedRelations(p).warmth.filter((r) => r.favorWarmth)).toEqual(all.filter((r) => r.favorWarmth));
    expect(personalHandovers(p)).toEqual(all.flatMap((r) => r.handovers ?? []));
  };
  for (const p of alive(w)) check(p);
  noteFavorWarmth(w, a, b);
  check(a); check(b);
  expect(notedRelations(a).warmth).toContain(a.relations[b.id]);
  for (let k = 0; k < 10; k++) { run(w, 60); for (const p of alive(w)) check(p); }
});

it('has one writer of memories and one of relations, and notes are written on what relOf hands out, which is what the kept lists rest on', () => {
  const dir = join(import.meta.dirname, '../src/sim');
  const found: string[] = [];
  for (const f of readdirSync(dir).filter((n) => n.endsWith('.ts'))) {
    const src = readFileSync(join(dir, f), 'utf8');
    for (const line of src.split('\n')) {
      const code = line.replace(/\/\/.*$/, '').replace(/\.(slice\(\)|map\([^)]*\))\.sort\(/g, ''); // a copy may be sorted
      if (/\.beliefs\[[^\]]+\]\s*=[^=]|delete\s+[\w.!]*\.beliefs\[|\.bykind\b[^;]*\.(push|splice|sort|pop|shift)\(|\.bykind\[[^\]]+\]\s*(\?\?)?=[^=]/.test(code)) found.push(`belief ${f}`);
      if (/\.relations\[[^\]]+\]\s*(\?\?)?=[^=]|delete\s+[\w.!]*\.relations\[[^\]]+\]\s*;/.test(code)) found.push(`relation ${f}`);
      if (/favorWarmth\s*=[^=]|\.handovers\s*(\?\?)?=[^=]/.test(code) && !/relOf\(p, ?other(Id)?\)/.test(code)) found.push(`note ${f}`);
      if (/\.cells\[[^\]]+\]\.(push|splice)\(/.test(code)) found.push(`cell ${f}`);
    }
  }
  expect([...new Set(found)].sort()).toEqual(['belief knowledge.ts', 'relation relations.ts']);
});

it('finds what stands within reach exactly as the plain query does, in the same order, while the ground changes', () => {
  const w = lived();
  const rng = new RNG(5);
  const compare = (): void => {
    for (let k = 0; k < 60; k++) {
      const x = rng.range(-2, w.W + 2), y = rng.range(-2, w.H + 2), r = rng.range(0.5, 12);
      const plain: Entity[] = [], quick: Entity[] = [];
      gridQuery(w.grid, x, y, r + 2.5, (e) => { if (distToFootprint(e, x, y) <= r) plain.push(e); });
      gridQueryStanding(w.grid, x, y, r, 2.5, (e) => { quick.push(e); });
      expect(quick.length).toBe(plain.length);
      expect(quick.every((e, i) => e === plain[i])).toBe(true);
    }
  };
  compare();
  for (let k = 0; k < 25; k++) {
    const s = w.sources[rng.int(w.sources.length)];
    gridRemove(w.grid, s, s.x + 0.5, s.y + 0.5);
    compare();
    gridInsert(w.grid, s, s.x + 0.5, s.y + 0.5);
  }
  for (let k = 0; k < 8; k++) { run(w, 150); compare(); }
});

/** the record a first look would have made: the same sight by somebody whose own record cannot be brought up to date */
function lookedAtAnew(w: World, p: Person, e: Entity): string {
  const old = p.beliefs[e.id];
  const own = structuredClone(old);
  (old as { hops?: number }).hops = 1; // no longer their own first-hand record, so it is replaced and not brought up to date
  observe(w, p, e);
  const made = JSON.stringify(p.beliefs[e.id]);
  putBelief(p, own);
  return made;
}

it('brings a record up to date to exactly what a new record would be, field for field and in the same order', () => {
  const w = lived();
  let again = 0;
  const kinds = new Set<string>();
  for (let round = 0; round < 10; round++) {
    run(w, 91);
    for (const p of alive(w)) {
      if (p.indoors) continue;
      const near: Entity[] = [];
      gridQueryStanding(w.grid, p.x, p.y, 9, 2.5, (e) => { near.push(e); });
      for (const e of near) {
        const old = p.beliefs[e.id];
        if (!old || old.src !== 'seen' || old.hops !== 0) continue;
        const want = lookedAtAnew(w, p, e);
        const held = p.beliefs[e.id];
        observe(w, p, e);
        expect(JSON.stringify(p.beliefs[e.id])).toBe(want);
        if (p.beliefs[e.id] === held) { again++; kinds.add(held.kind); }
      }
    }
  }
  expect(again).toBeGreaterThan(500);
  for (const kind of ['tree', 'berry_bush']) expect(kinds.has(kind)).toBe(true);
});

it('two people looking at the same thing as it changes each keep what they saw, and one who was told keeps what was said', () => {
  const w = lived();
  const [a, b, c] = alive(w).filter((p) => !p.indoors);
  const s = w.sources.find((x) => x.type === 'berry_bush' && x.amount >= 2)!;
  observe(w, a, s);
  observe(w, b, s);
  const before = s.amount;
  delBelief(c, s.id);
  expect(tellBelief(w, a, c, a.beliefs[s.id])).toBe(true);
  s.amount = before - 1;
  w.tick += 3;
  observe(w, a, s);
  expect(a.beliefs[s.id]).toMatchObject({ amount: before - 1, seen: w.tick, src: 'seen' });
  expect(b.beliefs[s.id]).toMatchObject({ amount: before, seen: w.tick - 3 });
  expect(c.beliefs[s.id]).toMatchObject({ amount: before, seen: w.tick - 3, src: 'told', from: a.id, hops: 1 });
  // and the one who was told, on seeing it, holds a record of their own from then on
  observe(w, c, s);
  expect(c.beliefs[s.id]).toMatchObject({ amount: before - 1, src: 'seen', from: 0, origin: c.id, hops: 0 });
  expect(a.beliefs[s.id]).not.toBe(c.beliefs[s.id]);
});

it('a sighting passed on is not changed by the next look of the one who passed it on', () => {
  const w = lived();
  const pair = alive(w).filter((p) => !p.indoors);
  let checked = 0;
  for (const p of pair) {
    perceive(w, p);
    const s = p.seen.find((x) => x.ent === 'person');
    if (!s) continue;
    const passed = { ...p.whereabouts[s.id] }; // as birth_help.ts and responsibilities.ts pass one on: the signs are shared
    const kept = structuredClone(passed);
    const q = w.byId.get(s.id) as Person;
    q.x += 0.01;
    q.needs.hunger = q.needs.hunger < 50 ? 100 : 0;
    perceive(w, p);
    expect(passed).toEqual(kept);
    expect(p.whereabouts[s.id].x).toBe(q.x);
    checked++;
  }
  expect(checked).toBeGreaterThan(3);
});

it('knows who holds a tool, and what is worn, as a search for each would find', () => {
  const w = lived();
  const racked = markHolders(w);
  for (const e of [...w.buildings, ...w.persons, ...w.piles]) expect(racked(e.id)).toBe(toolsHeldBy(w, e.id).length > 0);
  const other = fresh('river');
  markHolders(other); // another world's look must not answer for this one
  const again = markHolders(w);
  for (const e of w.buildings) expect(again(e.id)).toBe(toolsHeldBy(w, e.id).length > 0);
  for (const p of alive(w)) {
    let heat = 0;
    for (const kind of TEXTILES) { const t = toolsHeldBy(w, p.id, kind).find((x) => textileProtection(p, x) > 0); if (t) heat += textileProtection(p, t); }
    expect(clothingWarmth(w, p)).toBeCloseTo(heat, 12);
  }
});

it('asks about a household once per decision and gives the same answer', () => {
  const w = lived();
  for (const p of alive(w)) {
    const ctx = makeCtx(w, p, false);
    for (const hh of w.households) {
      let best = -100;
      for (const q of w.persons) if (q.alive && q.hhId === hh.id) best = Math.max(best, affinityOf(p, q.id));
      expect(friendlyTo(ctx, hh.id)).toBe(best);
      expect(friendlyTo(ctx, hh.id)).toBe(best);
    }
  }
});

it('hands everybody the same builders’ shares, which nobody can write on, apart from the workshop’s own', () => {
  const own: Record<number, number> = { 4: 0.5, 9: 0.5 };
  const seen = sharesAtSight(own);
  expect(seen).toEqual(own);
  expect(seen).not.toBe(own);
  expect(sharesAtSight(own)).toBe(seen);
  own[9] = 0.4;
  expect(sharesAtSight(own)).toEqual({ 4: 0.5, 9: 0.4 });
  expect(seen).toEqual({ 4: 0.5, 9: 0.5 }); // the earlier sight stands
  expect(() => { 'use strict'; (seen as Record<number, number>)[4] = 1; }).toThrow();
});

it('two worlds stepped turn about in one process live as they do alone, and so does one loaded halfway', () => {
  const alone = [fresh('meadow'), fresh('cinder')].map((w) => hashWorld(run(w, 900)));
  const m = fresh('meadow'), c = fresh('cinder');
  for (let i = 0; i < 450; i++) { stepWorld(m); stepWorld(c); }
  let m2 = deserializeWorld(serializeWorld(m));
  for (let i = 0; i < 450; i++) { stepWorld(m); stepWorld(c); stepWorld(m2); }
  expect([hashWorld(m), hashWorld(c)]).toEqual(alone);
  expect(serializeWorld(m2)).toBe(serializeWorld(m));
});

it('goes through everything a person remembers, or everybody they know, only now and then', () => {
  // A count of the work, not of time. Before 22 December 2026 everybody's acquaintances were listed twice a tick and, once a settlement
  // was some days old, a whole memory every third tick: 2.0 and 0.3 for each person and tick, against 0.02 and 0.001 now.
  const w = lived(), listed = { memories: 0, relations: 0 }, ticks = 240, people = alive(w).length;
  const counted = <T extends object>(o: T, k: keyof typeof listed): T => new Proxy(o, { ownKeys: (t) => { listed[k]++; return Reflect.ownKeys(t); } });
  for (const p of alive(w)) { p.beliefs = counted(p.beliefs, 'memories'); p.relations = counted(p.relations, 'relations'); }
  run(w, ticks);
  expect(listed.relations).toBeGreaterThan(0); // the count does see them
  expect(listed.relations / ticks / people).toBeLessThan(0.2);
  expect(listed.memories / ticks / people).toBeLessThan(0.02);
});
