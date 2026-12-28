// The snapshot feed (src/app/world_snapshot.ts, scripts/snapshot_feed/server.ts) is a read only view: taking snapshots never changes a run,
// the data is complete and finite, and the local server answers GET only, on this machine's own name only.
import { deepHash } from './helpers/golden';
import { request } from 'node:http';
import { afterEach, expect, it } from 'vitest';
import { Game } from '../src/app/game';
import { snapshotFrame, snapshotMap, snapshotStructures, SNAPSHOT_SCHEMA } from '../src/app/world_snapshot';
import { currentWorldSettings } from '../src/sim/profiles';
import { hashWorld } from '../src/sim/world';
import { startFeed } from '../scripts/snapshot_feed/server';
import type { Feed } from '../scripts/snapshot_feed/server';

const newGame = (seed = 'snapshot-test') => new Game(currentWorldSettings('normal', seed));

function allNumbers(value: unknown, path = '$', out: string[] = []): string[] {
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) out.push(path);
  } else if (Array.isArray(value)) value.forEach((v, i) => allNumbers(v, `${path}[${i}]`, out));
  else if (value && typeof value === 'object') for (const [k, v] of Object.entries(value)) allNumbers(v, `${path}.${k}`, out);
  return out;
}

let feed: Feed | null = null;
afterEach(async () => {
  await feed?.stop();
  feed = null;
});

it('taking snapshots all through a run leaves it exactly as an untouched run: same world hash, same final snapshot', () => {
  const watched = newGame();
  const control = newGame();
  for (let i = 0; i < 80; i++) {
    watched.advanceTicks(5);
    snapshotFrame(watched.world);
    snapshotStructures(watched.world);
    if (i % 20 === 0) snapshotMap(watched.world);
    control.advanceTicks(5);
  }
  expect(watched.world.tick).toBe(400);
  expect(deepHash(watched.world)).toBe(deepHash(control.world));
  expect(JSON.stringify(snapshotFrame(watched.world))).toBe(JSON.stringify(snapshotFrame(control.world)));
  expect(JSON.stringify(snapshotStructures(watched.world))).toBe(JSON.stringify(snapshotStructures(control.world)));
});

it('the same seed and tick give byte for byte the same snapshot', () => {
  const a = newGame('same');
  const b = newGame('same');
  a.advanceTicks(200);
  b.advanceTicks(200);
  expect(JSON.stringify(snapshotFrame(a.world))).toBe(JSON.stringify(snapshotFrame(b.world)));
  expect(JSON.stringify(snapshotStructures(a.world))).toBe(JSON.stringify(snapshotStructures(b.world)));
  expect(JSON.stringify(snapshotMap(a.world))).toBe(JSON.stringify(snapshotMap(b.world)));
});

it('the snapshot holds what the world holds, finite numbers only, and survives a JSON round trip', () => {
  const g = newGame();
  g.advanceTicks(600);
  const w = g.world;
  // the source values themselves are finite, so the snapshot's own clean-up of a bad number never hides one
  for (const p of w.persons) for (const n of [p.x, p.y, p.px, p.py, p.heading, p.pheading]) expect(Number.isFinite(n)).toBe(true);
  for (const a of w.animals) for (const n of [a.x, a.y, a.px, a.py, a.heading, a.pheading]) expect(Number.isFinite(n)).toBe(true);
  const frame = snapshotFrame(w);
  const structures = snapshotStructures(w);
  expect(frame.schema).toBe(SNAPSHOT_SCHEMA);
  expect(frame.time.tick).toBe(w.tick);
  expect(frame.people.length).toBe(w.persons.length);
  expect(frame.people.length).toBeGreaterThan(0);
  expect(frame.animals.length).toBe(w.animals.length);
  expect(frame.carts.length).toBe(w.carts.length);
  expect(structures.buildings.length).toBe(w.buildings.length);
  expect(structures.sites.length).toBe(w.sites.length);
  expect(structures.plots.length).toBe(w.plots.length);
  expect(structures.sources.length).toBe(w.sources.length);
  expect(structures.graves.length).toBe(w.graves.length);
  expect(structures.stumps.length).toBe(w.stumps.length);
  expect(allNumbers(frame)).toEqual([]);
  expect(allNumbers(structures)).toEqual([]);
  expect(JSON.parse(JSON.stringify(frame))).toEqual(frame);
  expect(JSON.parse(JSON.stringify(structures))).toEqual(structures);
  const first = w.persons[0];
  const shown = frame.people[0];
  expect(shown.id).toBe(first.id);
  expect(shown.name).toBe(first.name);
  expect(shown.x).toBeCloseTo(first.x, 3);
  expect(shown.py).toBeCloseTo(first.py, 3);
});

it('the map is the terrain, one byte a tile, row major', () => {
  const w = newGame().world;
  const map = snapshotMap(w);
  const bytes = Uint8Array.from(atob(map.terrain), (c) => c.charCodeAt(0));
  expect(map.W).toBe(w.W);
  expect(map.H).toBe(w.H);
  expect(bytes.length).toBe(w.W * w.H);
  expect(Array.from(bytes)).toEqual(Array.from(w.terrain));
  expect(map.codes).toMatchObject({ DEEP: 0, SHALLOW: 1, SAND: 2, GRASS: 3, FOREST: 4, STONY: 5 });
});

it('speech shows only while it is still being said', () => {
  const g = newGame();
  g.advanceTicks(50);
  const p = g.world.persons[0];
  p.speech = { text: 'good morning', until: g.world.tick + 5, kind: 'say' };
  expect(snapshotFrame(g.world).people[0].speech).toEqual({ text: 'good morning', kind: 'say' });
  p.speech = { text: 'good morning', until: g.world.tick, kind: 'say' };
  expect(snapshotFrame(g.world).people[0].speech).toBeNull();
});

const getHost = (port: number, path: string, host: string, method = 'GET') =>
  new Promise<{ status: number; body: string }>((resolve, reject) => {
    const req = request({ host: '127.0.0.1', port, path, method, headers: { Host: host } }, (res) => {
      let body = '';
      res.on('data', (c) => (body += c));
      res.on('end', () => resolve({ status: res.statusCode ?? 0, body }));
    });
    req.on('error', reject);
    req.end();
  });

it('the local server serves map, structures and frames, moves with the world, takes GET only and only its own host name', async () => {
  const g = newGame('served');
  feed = await startFeed({ game: g, paused: true });
  const own = `127.0.0.1:${feed.port}`;
  const get = async (path: string) => JSON.parse((await getHost(feed!.port, path, own)).body);

  const health = await get('/health');
  expect(health).toMatchObject({ schema: SNAPSHOT_SCHEMA, tick: 0, paused: true, fault: null });
  expect(health.worldHash).toBeUndefined();
  expect((await get('/health?hash=1')).worldHash).toBe(hashWorld(g.world));

  const map = await get('/map');
  expect(map.kind).toBe('map');
  expect(map.W * map.H).toBe(g.world.W * g.world.H);
  const structures = await get('/structures');
  expect(structures.kind).toBe('structures');
  const first = await get('/frame');
  expect(first.kind).toBe('frame');
  expect(first.time.tick).toBe(0);
  expect(first.feed.worldId).toBe(health.worldId);

  feed.tickNow(25);
  const next = await get('/frame');
  expect(next.time.tick).toBe(25);
  expect(g.world.tick).toBe(25);
  expect(next.people.length).toBe(g.world.persons.length);
  expect(next.feed.structuresRevision).toBe((await get('/health')).structuresRevision);

  expect((await getHost(feed.port, '/frame', own, 'POST')).status).toBe(405);
  expect((await getHost(feed.port, '/frame', 'evil.example.com')).status).toBe(403);
  expect((await getHost(feed.port, '/frame', `evil.example.com:${feed.port}`)).status).toBe(403);
  expect((await getHost(feed.port, '/nothing', own)).status).toBe(404);
});

it('the stream sends the current frame at once and a new one after ticks run', async () => {
  const g = newGame('streamed');
  feed = await startFeed({ game: g, paused: true });
  const events: string[] = [];
  const done = new Promise<void>((resolve, reject) => {
    const req = request({ host: '127.0.0.1', port: feed!.port, path: '/stream', headers: { Host: `127.0.0.1:${feed!.port}` } }, (res) => {
      expect(res.headers['content-type']).toContain('text/event-stream');
      res.setEncoding('utf8');
      let buf = '';
      res.on('data', (chunk: string) => {
        buf += chunk;
        let at: number;
        while ((at = buf.indexOf('\n\n')) >= 0) {
          events.push(buf.slice(0, at));
          buf = buf.slice(at + 2);
          if (events.length === 1) feed!.tickNow(10);
          if (events.length === 2) {
            req.destroy();
            resolve();
          }
        }
      });
    });
    req.on('error', (e) => (events.length >= 2 ? resolve() : reject(e)));
    req.end();
  });
  await done;
  const tickOf = (e: string) => JSON.parse(e.split('\n').find((l) => l.startsWith('data: '))!.slice(6)).time.tick;
  expect(tickOf(events[0])).toBe(0);
  expect(tickOf(events[1])).toBe(10);
});
