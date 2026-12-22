# Snapshot feed: a read only view of the world for an outside viewer

Added 19 December 2026. Presentation only: nothing under `src/sim` changed, rules and save format are untouched.

## Purpose

Ryan wants a better looking viewer (Unreal Engine is the candidate) without moving the simulation. The simulation stays in TypeScript
and stays the only owner of every fact. The feed lets a separate program read what the world holds and draw it. It never writes back.

## What it is

- `src/app/world_snapshot.ts`: three pure functions, `snapshotMap`, `snapshotStructures`, `snapshotFrame`. They read a `World` and return plain JSON data.
  They draw no random number, read no clock and write nothing.
- `scripts/snapshot_feed/server.ts` and `scripts/snapshot_feed.ts`: a small local server that runs one world at the ordinary rate and serves the three messages.
- `tests/world_snapshot.test.ts`: 7 tests (see Evidence).

## The three messages

| Message | Changes | Holds |
| --- | --- | --- |
| map | once per world | terrain codes, one byte a tile, row major (`index = y * W + x`), base64 |
| structures | slowly | buildings, sites, plots, sources (trees, rocks, bushes), graves, stumps |
| frame | every tick | time, season, weather, people, animals, carts |

Positions are in tiles; the centre of tile (3, 4) is (3.5, 4.5). Each moving thing carries `px`, `py`, `pheading`, where it stood one tick
earlier, so a viewer slides from the previous tick to the current one, as the page does. A tick lasts 1/10 s at speed 1 (`time.tps`).
A person with `indoors` not 0 is inside that solid home and is not drawn on the map by the page; a viewer should hide them too.
Speech appears only while it is still being said. `feed` in each served frame carries `worldId` (reload the map when it changes),
`structuresRevision` (reload structures when it changes), `speed`, `paused`, `dropped` and `fault`.

## Running it

```
npx vite-node scripts/snapshot_feed.ts -- --seed meadow --profile large --speed 1
npx vite-node scripts/snapshot_feed.ts -- --save "C:\path\to\world.json" --speed 4
```

Endpoints on `http://127.0.0.1:5281`: `/health` (add `?hash=1` for the world hash, which costs a full pass), `/map`, `/structures`, `/frame`,
`/stream` (server sent events, one `frame` event per batch of ticks). GET only. Requests whose Host is not `127.0.0.1:<port>` or
`localhost:<port>` are refused, so a web page on another site cannot read the feed through a rebound name. It listens on this machine only.

## Limits, stated plainly

- The feed runs its own world, started from a seed or from a save file. It does not mirror the world open in the browser page.
- Not in the feed yet: items on the ground (piles), tools, meals, sound events, effects, the chronicle, mood boosters and compliments.
- `structures` holds every source (about 4,300 in a Large world, 330 KB). Its revision may change often as trees grow; whether it does
  was not measured.
- Terrain is sent once. It is written only when a world is generated, as far as a search of `src/sim` shows.
- No Unreal project exists yet. This is the data side only.

## Evidence

Verified on TheWeapon, 19 December 2026:

- `tsc --noEmit` passes with the new files included.
- `tests/world_snapshot.test.ts`: 7 of 7 pass. One watched run with snapshots every 5 ticks for 400 ticks ends on the same world hash and
  the same final snapshot as an untouched run. Two worlds from one seed give byte identical snapshots. All numbers finite. The map decodes to the terrain.
  The server answers GET only, refuses a wrong Host and a POST, and the stream sends a new frame after ticks run.
- A live run of the real script on a Large world (160 x 160, 100 people), speed 2: ticks advanced about 20 a second, none dropped,
  frame 41 KB, structures 327 KB, map 34 KB.
