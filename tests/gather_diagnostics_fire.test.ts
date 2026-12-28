// The unsaved gather diagnostic (src/sim/gather_diagnostics.ts) is recorded on every path that starts a wood or stone gather,
// including the one log fetched for a low fire (rules 319). It is an observer: switching it on changes nothing in the world.
import { deepHash } from './helpers/golden';
import { expect, it } from 'vitest';
import { createWorld } from '../src/sim/factory';
import { currentWorldSettings } from '../src/sim/profiles';
import { serializeWorld } from '../src/app/save';
import { hashWorld, stepWorld } from '../src/sim/world';
import { setGatherDiagnostics } from '../src/sim/gather_diagnostics';
import { TripShape } from '../scripts/observers/trip_shape';

const world = (seed: string) => createWorld(currentWorldSettings('normal', seed, { immigration: false }));

it('every tiny wood gather carries its diagnostic, the low-fire log included', () => {
  const w = world('aspen');
  const trip = new TripShape();
  setGatherDiagnostics(true);
  const detach = trip.attach(w);
  try {
    for (let n = 0; n < 2400; n++) { trip.sampleTick(w); stepWorld(w); }
    trip.finish(w);
  } finally {
    detach();
    setGatherDiagnostics(false);
  }
  const rows = trip.tripRows().filter((r) => r.tinyGatherPackAudit !== null);
  const fire = rows.filter((r) => r.goal === 'the fire we know is getting low');
  expect(fire.length, 'this world must fetch a log for a low fire, or the check says nothing').toBeGreaterThan(0);
  expect(rows.filter((r) => r.tinyGatherPackAudit!.wantedUnits === null)).toHaveLength(0);
  for (const r of fire) {
    const a = r.tinyGatherPackAudit!;
    expect(a.plannedUnits).toBe(1);
    expect(a.requestedUnits).toBe(1);
    expect(a.wantedUnits).toBe(1);
    expect(a.believedSourceUnits).toBeGreaterThanOrEqual(1);
  }
}, 120000);

it('switching the diagnostic on does not change the world: same bytes, same hash', () => {
  const on = world('aspen'), off = world('aspen');
  for (let n = 0; n < 2400; n++) {
    setGatherDiagnostics(true);
    stepWorld(on);
    setGatherDiagnostics(false);
    stepWorld(off);
  }
  expect(serializeWorld(on)).toBe(serializeWorld(off));
  expect(deepHash(on)).toBe(deepHash(off));
}, 120000);
