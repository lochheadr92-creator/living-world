// The autosave handed to a second thread in pieces (src/app/background_save.ts, world_pieces.ts, save_worker.ts).
import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { backgroundAutosave, type SaverThread } from '../src/app/background_save';
import { Game } from '../src/app/game';
import { autosaveInfo, loadAutosave, serializeWorld, storeAutosave } from '../src/app/save';
import type { FromSaver, ToSaver } from '../src/app/save_worker';
import { worldFromPieces, worldPieces } from '../src/app/world_pieces';
import { currentWorldSettings } from '../src/sim/profiles';
import { hashWorld } from '../src/sim/world';

const kept = new Map<string, string>();
beforeEach(() => {
  kept.clear();
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) } });
});

const town = (seed: string, ticks: number) => {
  const g = new Game(currentWorldSettings('normal', seed, { immigration: true }));
  g.advanceTicks(ticks);
  return g;
};

/** what save_worker.ts does, on this thread */
function thread(store = storeAutosave) {
  let pieces: string[] = [];
  const t = {
    batches: 0, ended: false, onmessage: null, onerror: null,
    postMessage(m: ToSaver) {
      if ('pieces' in m) { t.batches++; pieces = [...pieces, ...m.pieces]; return; }
      const say = (data: FromSaver) => t.onmessage?.({ data } as MessageEvent<FromSaver>);
      store(worldFromPieces(pieces), m.store).then((bytes) => say({ bytes }), (e) => say({ refused: String(e) }));
    },
    terminate() { t.ended = true; },
  } as SaverThread & { batches: number; ended: boolean };
  return t;
}
/** a clock on which every piece takes a whole slice, so there is a turn after each */
const slow = () => { let t = 0; return () => (t += 60); };

describe('a world in pieces', () => {
  it('comes out as the same save to the last character', () => {
    for (const [seed, ticks] of [['pieces-a', 0], ['pieces-b', 6000]] as const) {
      const { world } = town(seed, ticks);
      const pieces = [...worldPieces(world)];
      expect(pieces.length).toBe(world.persons.length + 1);
      expect(serializeWorld(worldFromPieces(pieces), 6)).toBe(serializeWorld(world, 6));
    }
  }, 120_000);

  it('a person holds nothing but plain values and the map of where they have been', () => {
    const { world } = town('pieces-plain', 6000);
    const odd: string[] = [];
    const walk = (v: unknown, path: string): void => {
      if (!v || typeof v !== 'object') return;
      if (!Array.isArray(v) && Object.getPrototypeOf(v) !== Object.prototype) { odd.push(path); return; }
      for (const [k, x] of Object.entries(v)) walk(x, `${path}.${k}`);
    };
    for (const p of world.persons) walk(p, 'person');
    expect([...new Set(odd)]).toEqual(['person.explored']);
  }, 120_000);
});

describe('the autosave on a second thread', () => {
  it('holds the world still while it is handed over, draws in between, and loads back exactly', async () => {
    const g = town('behind', 300), t = thread(), want = hashWorld(g.world), tick = g.world.tick;
    let turns = 0;
    const save = backgroundAutosave(() => t, async () => { turns++; expect(g.advance(0.2)).toBe(0); }, slow());
    expect(await save(g)).toBe(true);
    expect(turns).toBeGreaterThan(20);
    expect(t.batches).toBeGreaterThan(20);
    expect(t.ended).toBe(true);
    expect(g.holding).toBe(false);
    expect(g.droppedTicks).toBe(0); // time held is not owed
    expect(g.advance(0.2)).toBeGreaterThan(0);
    expect(autosaveInfo()).toMatchObject({ seed: 'behind', tick, where: 'indexeddb' });
    expect(autosaveInfo()!.bytes).toBeGreaterThan(1000);
    const back = new Game({ seed: 'elsewhere' });
    expect(await loadAutosave(back)).toBe(true);
    expect(hashWorld(back.world)).toBe(want);
  }, 120_000);

  it('is dropped, and the world let go, if the world moves on or is replaced half way', async () => {
    for (const meddle of [(g: Game) => g.stepOnce(), (g: Game) => g.restart({ seed: 'another' })]) {
      const g = town('meddled', 50), t = thread();
      let turns = 0;
      expect(await backgroundAutosave(() => t, async () => { if (++turns === 3) meddle(g); }, slow())(g)).toBe(false);
      expect(autosaveInfo()).toBeNull();
      expect([g.holding, t.ended]).toEqual([false, true]);
    }
  }, 120_000);

  it('says no when the save is refused, and keeps using the thread', async () => {
    const g = town('refused', 50);
    let started = 0;
    const save = backgroundAutosave(() => (started++, thread(async () => { throw new Error('does not load'); })), async () => {}, slow());
    expect(await save(g)).toBe(false);
    expect(await save(g)).toBe(false);
    expect(autosaveInfo()).toBeNull();
    expect(started).toBe(2);
  }, 120_000);

  it('goes back to the page’s own thread when there is no other, or it died', async () => {
    const none = town('no-thread', 50);
    expect(await backgroundAutosave(() => { throw new Error('no workers here'); })(none)).toBe(true);
    expect(autosaveInfo()).toMatchObject({ seed: 'no-thread' });
    const g = town('died', 50);
    let started = 0;
    const save = backgroundAutosave(() => { started++; const t = thread(); t.postMessage = () => t.onerror?.({} as ErrorEvent); return t; }, async () => {}, slow());
    expect(await save(g)).toBe(false);
    expect(g.holding).toBe(false);
    expect(await save(g)).toBe(true);
    expect(started).toBe(1);
    expect(autosaveInfo()).toMatchObject({ seed: 'died' });
  }, 120_000);

  it('never takes a world whose clock has thrown', async () => {
    const g = town('thrown', 10);
    g.worldFaulted = true;
    expect(await backgroundAutosave(() => { throw new Error('not reached'); })(g)).toBe(false);
  });
});
