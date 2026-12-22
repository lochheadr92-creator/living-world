// Serves read only snapshots of one running world on this machine only (127.0.0.1), for a viewer such as Unreal.
//
//   GET /health      what is running: schema, tick, speed, paused, fault, the world's id and the structures revision
//   GET /map         the ground, once per world (reload it when worldId in /health changes)
//   GET /structures  buildings, sites, plots, sources, graves, stumps (reload when structuresRevision in a frame changes)
//   GET /frame       the latest frame: time, weather, people, animals, carts
//   GET /stream      server-sent events, one `frame` event per batch of ticks
//
// The feed owns a Game and steps it at the ordinary rate (TPS ticks a second times speed) through the same seam the page
// uses, Game.advanceTicks. It never writes to a world a viewer could be reading from, and it takes no input from a viewer.
// Wall-clock time is read here, to pace the ticks, and never inside the simulation.
import { createServer } from 'node:http';
import type { IncomingMessage, Server, ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { Game } from '../../src/app/game';
import { snapshotFrame, snapshotMap, snapshotStructures, SNAPSHOT_SCHEMA } from '../../src/app/world_snapshot';
import { TPS } from '../../src/sim/constants';
import { hashWorld } from '../../src/sim/world';

export interface FeedOptions {
  game: Game;
  /** 0 picks a free port */
  port?: number;
  /** ticks a second are TPS times this; default 1 */
  speed?: number;
  paused?: boolean;
}

export interface Feed {
  port: number;
  url: string;
  setSpeed(speed: number): void;
  setPaused(paused: boolean): void;
  /** run an exact number of ticks now (tests, tools), then refresh what is served */
  tickNow(n: number): void;
  /** swap in a different world (a loaded save): the world id changes so viewers reload the map */
  useGame(game: Game): void;
  stop(): Promise<void>;
}

const MAX_TICKS_PER_BATCH = 40;
const STRUCTURES_EVERY_TICKS = 10;
const PACE_MS = 50;

function fnv(s: string): string {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619) >>> 0;
  return h.toString(16).padStart(8, '0');
}

export async function startFeed(opts: FeedOptions): Promise<Feed> {
  let game = opts.game;
  let speed = opts.speed ?? 1;
  let paused = opts.paused ?? false;
  let dropped = 0;
  let owed = 0;
  let last = performance.now();
  let worldId = '';
  let mapJson = '';
  let structuresJson = '';
  let structuresRevision = '';
  let structuresTick = -1e9;
  let frameJson = '';
  let fault: string | null = null;
  const streams = new Set<ServerResponse>();

  const refreshMap = () => {
    const map = snapshotMap(game.world);
    mapJson = JSON.stringify(map);
    worldId = fnv(`${game.world.seed}|${game.world.W}x${game.world.H}|${map.terrain}`);
  };
  const refreshStructures = () => {
    structuresJson = JSON.stringify(snapshotStructures(game.world));
    structuresRevision = fnv(structuresJson);
    structuresTick = game.world.tick;
  };
  const refreshFrame = () => {
    if (game.world.tick - structuresTick >= STRUCTURES_EVERY_TICKS || game.world.tick < structuresTick) refreshStructures();
    const frame = snapshotFrame(game.world);
    frameJson = JSON.stringify({ ...frame, feed: { worldId, structuresRevision, speed, paused, dropped, fault } });
    for (const res of streams) {
      if (res.writableNeedDrain) continue;
      res.write(`id: ${frame.time.tick}\nevent: frame\ndata: ${frameJson}\n\n`);
    }
  };
  const refreshAll = () => {
    refreshMap();
    refreshStructures();
    refreshFrame();
  };
  refreshAll();

  const run = (n: number) => {
    if (n <= 0 || fault) return;
    try {
      game.advanceTicks(n);
    } catch (e) {
      fault = e instanceof Error ? e.message : String(e);
    }
    refreshFrame();
  };

  const timer = setInterval(() => {
    const now = performance.now();
    const dt = Math.min(1, (now - last) / 1000);
    last = now;
    if (paused || fault) return;
    owed += dt * TPS * speed;
    let n = Math.floor(owed);
    owed -= n;
    if (n > MAX_TICKS_PER_BATCH) {
      dropped += n - MAX_TICKS_PER_BATCH;
      n = MAX_TICKS_PER_BATCH;
    }
    run(n);
  }, PACE_MS);

  const allowedHost = (req: IncomingMessage, port: number) => {
    // only this machine's own name for itself: a web page on another site cannot reach the feed through a rebound name
    const host = (req.headers.host ?? '').toLowerCase();
    return host === `127.0.0.1:${port}` || host === `localhost:${port}`;
  };

  const server: Server = createServer((req, res) => {
    const port = (server.address() as AddressInfo).port;
    const send = (status: number, body: string, type = 'application/json') => {
      res.writeHead(status, { 'content-type': `${type}; charset=utf-8`, 'cache-control': 'no-store' });
      res.end(body);
    };
    if (!allowedHost(req, port)) return send(403, '{"error":"host not allowed"}');
    if (req.method !== 'GET') return send(405, '{"error":"read only: GET only"}');
    const path = (req.url ?? '/').split('?')[0];
    if (path === '/health') {
      return send(200, JSON.stringify({
        schema: SNAPSHOT_SCHEMA, tick: game.world.tick, tps: TPS, speed, paused, dropped, fault,
        worldId, structuresRevision,
        // O(world), so only on request: /health?hash=1
        ...((req.url ?? '').includes('hash=1') ? { worldHash: hashWorld(game.world) } : {}),
      }));
    }
    if (path === '/map') return send(200, mapJson);
    if (path === '/structures') return send(200, structuresJson);
    if (path === '/frame') return send(200, frameJson);
    if (path === '/stream') {
      res.writeHead(200, { 'content-type': 'text/event-stream; charset=utf-8', 'cache-control': 'no-store', connection: 'keep-alive' });
      res.write(`event: frame\ndata: ${frameJson}\n\n`);
      streams.add(res);
      req.on('close', () => streams.delete(res));
      return;
    }
    return send(404, '{"error":"not found","paths":["/health","/map","/structures","/frame","/stream"]}');
  });

  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(opts.port ?? 0, '127.0.0.1', resolve);
  });
  const port = (server.address() as AddressInfo).port;

  return {
    port,
    url: `http://127.0.0.1:${port}`,
    setSpeed: (s) => { speed = Math.max(0, Math.min(64, s)); },
    setPaused: (p) => { paused = p; last = performance.now(); },
    tickNow: (n) => run(n),
    useGame: (g) => { game = g; fault = null; dropped = 0; owed = 0; structuresTick = -1e9; refreshAll(); },
    stop: () => new Promise<void>((resolve) => {
      clearInterval(timer);
      for (const res of streams) res.end();
      streams.clear();
      server.close(() => resolve());
      server.closeAllConnections();
    }),
  };
}
