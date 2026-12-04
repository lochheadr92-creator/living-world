// Regressions for the confirmed load, inhabit, and probe fixes in docs/ADVERSARIAL_REVIEW_20261204.md.
// The mask cases stay at one tile past a huge map (65,537 bytes), never a multi-gigabyte length.
import { createServer, type Server } from 'node:http';
import { readFileSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import type { ModelClient } from '../src/agent/model';
import { inhabitConfigFromUrl } from '../src/app/inhabit';
import { deserializeWorld, serializeWorld } from '../src/app/save';
import { modelEndpoint, type ModelEndpointOptions } from '../scripts/inhabit/devserver';
import { generateOptions } from '../src/sim/decision';
import { createWorld } from '../src/sim/factory';
import { probe, probeReset } from '../src/sim/probe';
import { currentWorldSettings } from '../src/sim/profiles';
import { natural } from './helpers/util';
import { legacySaveText } from './helpers/golden';

const ID_COUNTER = /id counter is not beyond the ids in use/;
const MASK = /invalid explored mask/;
const BINARY = /invalid save: binary field/;
const BELIEFS = /invalid save: beliefs/;
const PEOPLE = /invalid save: people are not a list/;
const WORLD = /invalid save: missing world/;

let saved = '';
let format3 = '';

beforeAll(() => {
  const world = createWorld(currentWorldSettings('normal', 'adversarial-20261204'));
  saved = serializeWorld(world);
  format3 = legacySaveText(world);
});

describe('save load refuses a nextId that is not a safe integer of at least 1', () => {
  it('rejects an omitted, non-numeric, or non-finite nextId', () => {
    const omitted = JSON.parse(saved);
    delete omitted.world.nextId;
    expect(() => deserializeWorld(JSON.stringify(omitted))).toThrow(ID_COUNTER);

    const text = JSON.parse(saved);
    text.world.nextId = 'nope';
    expect(() => deserializeWorld(JSON.stringify(text))).toThrow(ID_COUNTER);

    const nextId = JSON.parse(saved).world.nextId;
    const blown = saved.replace(`"nextId":${nextId}`, '"nextId":1e309');
    expect(blown).toContain('"nextId":1e309');
    expect(() => deserializeWorld(blown)).toThrow(ID_COUNTER);
  });

  it('still round-trips a legitimate format-4 save', () => {
    const world = deserializeWorld(saved);
    expect(serializeWorld(world)).toBe(saved);
    expect(world.persons).toHaveLength(JSON.parse(saved).world.persons.n);
  });

  it('rejects a stored entity id of 0 or -1', () => {
    for (const bad of [0, -1]) {
      const text = JSON.parse(saved);
      const persons = text.world.persons;
      if (Array.isArray(persons)) persons[0].id = bad;
      else persons.d.id[0] = bad;
      expect(() => deserializeWorld(JSON.stringify(text))).toThrow(ID_COUNTER);
    }
  });
});

describe('a save envelope and a format-3 file are refused or read without a raw crash', () => {
  it('reads a format-3 file, including its base64 masks and beliefs', () => {
    expect(format3.startsWith('{"version":3,')).toBe(true);
    const old = deserializeWorld(format3);
    const current = deserializeWorld(saved);
    expect(old.persons).toHaveLength(current.persons.length);
    expect(old.persons[0].explored).toBeInstanceOf(Uint8Array);
    expect(JSON.stringify(old.persons[0].beliefs)).toBe(JSON.stringify(current.persons[0].beliefs));
  });

  it('rejects a null file, a missing world, and a person list that is not a list', () => {
    expect(() => deserializeWorld('null')).toThrow(/invalid save/);
    expect(() => deserializeWorld('{"version":3}')).toThrow(WORLD);
    expect(() => deserializeWorld('{"version":3,"world":null}')).toThrow(WORLD);
    expect(() => deserializeWorld('{"version":5,"world":null}')).toThrow(WORLD);

    for (const text of [format3, saved]) {
      const missing = JSON.parse(text);
      delete missing.world.persons;
      expect(() => deserializeWorld(JSON.stringify(missing))).toThrow(PEOPLE);
      const empty = JSON.parse(text);
      empty.world.persons = null;
      expect(() => deserializeWorld(JSON.stringify(empty))).toThrow(PEOPLE);
      const object = JSON.parse(text);
      object.world.persons = {};
      expect(() => deserializeWorld(JSON.stringify(object))).toThrow(PEOPLE);
    }
  });

  it('rejects a binary field whose payload is not base64 text', () => {
    for (const payload of [123, null, { a: 1 }, '!!!!']) {
      const raw = JSON.parse(format3);
      raw.world.persons[0].explored = { __ta: 'u8', d: payload };
      expect(() => deserializeWorld(JSON.stringify(raw))).toThrow(BINARY);
    }
  });

  it('rejects a belief row whose shape index is out of range', () => {
    const belief = () => {
      const raw = JSON.parse(saved);
      return { raw, row: raw.world.persons.d.beliefs.find((item: { __bel?: unknown[][] }) => item && item.__bel).__bel[0] as unknown[] };
    };
    for (const index of [99999, -1, 1.5]) {
      const { raw, row } = belief();
      row[0] = index;
      expect(() => deserializeWorld(JSON.stringify(raw))).toThrow(BELIEFS);
    }
    const empty = belief();
    empty.row.splice(0, empty.row.length);
    expect(() => deserializeWorld(JSON.stringify(empty.raw))).toThrow(BELIEFS);
    const object = belief();
    object.raw.world.persons.d.beliefs.find((item: { __bel?: unknown[] }) => item && item.__bel).__bel[0] = { 0: 0 };
    expect(() => deserializeWorld(JSON.stringify(object.raw))).toThrow(BELIEFS);
    const shapes = JSON.parse(saved);
    delete shapes.world.persons.shapes;
    expect(() => deserializeWorld(JSON.stringify(shapes))).toThrow(BELIEFS);
  });
});

describe('format-4 person columns get the same name and length checks as format 5', () => {
  it('rejects a short column, an unsafe column name, and a repeated column name', () => {
    const short = JSON.parse(saved);
    const cols = short.world.persons;
    expect(Array.isArray(cols.__cols)).toBe(true);
    expect(cols.orders).toBeUndefined();
    cols.d.name.pop();
    expect(() => deserializeWorld(JSON.stringify(short))).toThrow(/columns/i);

    const proto = JSON.parse(saved);
    proto.world.persons.__cols.push('__proto__');
    Object.defineProperty(proto.world.persons.d, '__proto__', { value: Array(proto.world.persons.n).fill(null), enumerable: true });
    expect(() => deserializeWorld(JSON.stringify(proto))).toThrow(/columns/i);

    for (const key of ['constructor', 'prototype']) {
      const raw = JSON.parse(saved);
      raw.world.persons.__cols.push(key);
      raw.world.persons.d[key] = Array(raw.world.persons.n).fill(null);
      expect(() => deserializeWorld(JSON.stringify(raw)), key).toThrow(/columns/i);
    }

    const dup = JSON.parse(saved);
    dup.world.persons.__cols.push(dup.world.persons.__cols[0]);
    expect(() => deserializeWorld(JSON.stringify(dup))).toThrow(/columns/i);
  });
});

describe('an explored mask is checked before it is allocated', () => {
  it('rejects a length past the huge map, a run past the end, and a length that is not a whole number', () => {
    const over = JSON.parse(saved);
    over.world.persons.d.explored[0] = { __ta: 'u8mask', n: 65537, r: [65537] };
    expect(() => deserializeWorld(JSON.stringify(over))).toThrow(MASK);

    const run = JSON.parse(saved);
    run.world.persons.d.explored[0] = { __ta: 'u8mask', n: 4, r: [0, 100] };
    expect(() => deserializeWorld(JSON.stringify(run))).toThrow(MASK);

    for (const n of [-1, 1.5, null, '6400']) {
      const raw = JSON.parse(saved);
      raw.world.persons.d.explored[0] = { __ta: 'u8mask', n, r: [1] };
      expect(() => deserializeWorld(JSON.stringify(raw)), String(n)).toThrow(MASK);
    }

    const badRun = JSON.parse(saved);
    badRun.world.persons.d.explored[0] = { __ta: 'u8mask', n: 4, r: [1.5] };
    expect(() => deserializeWorld(JSON.stringify(badRun))).toThrow(MASK);
  });

  it('revives an in-bounds mask, including one that stops short and one at the huge-map cap', () => {
    const raw = JSON.parse(saved);
    const n = raw.world.persons.d.explored[0].n as number;
    raw.world.persons.d.explored[0] = { __ta: 'u8mask', n, r: [0, n] };
    const filled = deserializeWorld(JSON.stringify(raw)).persons[0].explored;
    expect(filled.length).toBe(n);
    expect(filled[0]).toBe(1);
    expect(filled[n - 1]).toBe(1);

    const partial = JSON.parse(saved);
    partial.world.persons.d.explored[0] = { __ta: 'u8mask', n: 4, r: [1, 1] };
    expect(Array.from(deserializeWorld(JSON.stringify(partial)).persons[0].explored)).toEqual([0, 1, 0, 0]);

    const empty = JSON.parse(saved);
    empty.world.persons.d.explored[0] = { __ta: 'u8mask', n: 0, r: [] };
    expect(deserializeWorld(JSON.stringify(empty)).persons[0].explored.length).toBe(0);

    const cap = JSON.parse(saved);
    cap.world.persons.d.explored[0] = { __ta: 'u8mask', n: 65536, r: [65536] };
    expect(deserializeWorld(JSON.stringify(cap)).persons[0].explored.length).toBe(65536);
  });
});

describe('an inhabitant link ignores a non-finite from or days', () => {
  it('falls back to day 1 and an open-ended run, and keeps finite values', () => {
    expect(inhabitConfigFromUrl('?inhabit=Pavel&from=Infinity', { seed: 'x' })!.fromDay).toBe(1);
    expect(inhabitConfigFromUrl('?inhabit=Pavel&from=1e309', { seed: 'x' })!.fromDay).toBe(1);
    expect(inhabitConfigFromUrl('?inhabit=Pavel&days=Infinity', { seed: 'x' })!.days).toBeNull();
    expect(inhabitConfigFromUrl('?inhabit=Pavel&days=1e309', { seed: 'x' })!.days).toBeNull();
    expect(inhabitConfigFromUrl('?inhabit=Pavel', { seed: 'x' })).toMatchObject({ fromDay: 1, days: null });
    expect(inhabitConfigFromUrl('?inhabit=Pavel&from=0', { seed: 'x' })!.fromDay).toBe(0);
    expect(inhabitConfigFromUrl('?inhabit=Pavel&from=0.1', { seed: 'x' })!.fromDay).toBeCloseTo(0.1);
    expect(inhabitConfigFromUrl('?inhabit=Pavel&from=2&days=5', { seed: 'x' })).toMatchObject({ fromDay: 2, days: 5 });
    expect(inhabitConfigFromUrl('?inhabit=Pavel&days=0', { seed: 'x' })!.days).toBe(0);
  });
});

describe('asking what someone could do does not count as a generation', () => {
  it('leaves the generation counters unchanged for an observer and counts a real decision', () => {
    probe.on = true;
    probeReset();
    try {
      const world = natural('observer-probe');
      const person = world.persons.find((p) => p.alive);
      if (!person) throw new Error('no person');
      generateOptions(world, person, true, true);
      expect(probe.generations).toBe(0);
      expect(probe.optionsGenerated).toBe(0);
      generateOptions(world, person, false, false);
      expect(probe.generations).toBe(1);
      expect(probe.optionsGenerated).toBeGreaterThan(0);
    } finally {
      probe.on = false;
      probeReset();
    }
  });
});

const servers: Server[] = [];
afterEach(async () => {
  await Promise.all(servers.splice(0).map((s) => new Promise<void>((resolve) => s.close(() => resolve()))));
});

interface Fake {
  calls: number;
  clientFor: NonNullable<ModelEndpointOptions['clientFor']>;
}
function fake(answer: () => Promise<string>): Fake {
  const f: Fake = {
    calls: 0,
    clientFor: async () =>
      ({
        id: 'fake',
        kind: 'stub',
        config: {},
        complete: async () => {
          f.calls++;
          return { text: await answer() };
        },
      }) satisfies ModelClient,
  };
  return f;
}

async function serve(opts: ModelEndpointOptions): Promise<string> {
  const handler = modelEndpoint(opts);
  const s = createServer((req, res) => handler(req, res));
  servers.push(s);
  await new Promise<void>((resolve) => s.listen(0, '127.0.0.1', () => resolve()));
  return `http://127.0.0.1:${(s.address() as AddressInfo).port}/`;
}

const good = { api: 'openai', model: 'gpt-5', system: 's', user: 'u', maxOutputTokens: 8000 };

describe('the dev server call cap', () => {
  it('accepts a later success after an upstream failure, then stops at maxCalls successes', async () => {
    let attempts = 0;
    const f = fake(async () => {
      attempts++;
      if (attempts === 1) throw new Error('upstream down');
      return '{"choose":"wander"}';
    });
    const url = await serve({ clientFor: f.clientFor, maxCalls: 1 });
    const post = () => fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(good) });
    expect((await post()).status).toBe(502);
    expect((await post()).status).toBe(200);
    expect((await post()).status).toBe(429);
    expect(f.calls).toBe(2);
  });

  it('reserves a slot while a call is in flight, so a concurrent request cannot pass the cap', async () => {
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const f = fake(async () => {
      await gate;
      return '{"choose":"wander"}';
    });
    const url = await serve({ clientFor: f.clientFor, maxCalls: 1 });
    const post = () => fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(good) });
    const first = post();
    for (let i = 0; i < 100 && f.calls === 0; i++) await new Promise((r) => setTimeout(r, 10));
    expect(f.calls).toBe(1);
    expect((await post()).status).toBe(429);
    expect(f.calls).toBe(1);
    release();
    expect((await first).status).toBe(200);
    expect((await post()).status).toBe(429);
    expect(f.calls).toBe(1);
  });
});

describe('the automatic CI job runs the quick suite', () => {
  it('keeps the full suite on the manual job', () => {
    const yml = readFileSync(new URL('../.github/workflows/ci.yml', import.meta.url), 'utf8');
    const build = yml.split(/^ {2}suite:/m)[0] ?? '';
    expect(build).toContain('npm run test:quick');
    expect(yml).toMatch(/^ {2}suite:[\s\S]*npx vitest run/m);
  });
});
