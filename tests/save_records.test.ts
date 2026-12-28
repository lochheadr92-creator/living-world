import { deepHash } from './helpers/golden';
import { gzipSync } from 'node:zlib';
import { beforeAll, expect, it } from 'vitest';
import { deserializeWorld, serializeWorld } from '../src/app/save';
import { packRecords, unpackRecords, type RecordTable } from '../src/app/save_records';
import { createWorld } from '../src/sim/factory';
import { currentWorldSettings } from '../src/sim/profiles';
import { hashWorld, stepWorld } from '../src/sim/world';
import { conservationReport } from '../src/sim/economy';

let v4: string, v5: string, v6: string;
beforeAll(() => {
  const w = createWorld(currentWorldSettings('normal', 'ordered-records', { immigration: true }));
  for (let i = 0; i < 300; i++) stepWorld(w);
  v4 = serializeWorld(w);
  v5 = serializeWorld(w, 5);
  v6 = serializeWorld(w, 6);
  expect(serializeWorld(w)).toBe(v4);
});

it('reduces JSON and gzip bytes and recovers both older encodings, including order and continued behaviour', () => {
  expect(Buffer.byteLength(v6)).toBeLessThan(Buffer.byteLength(v5));
  expect(gzipSync(v6).length).toBeLessThan(gzipSync(v5).length);
  const baseline = deserializeWorld(v4), current = deserializeWorld(v6);
  expect(serializeWorld(current)).toBe(v4);
  expect(serializeWorld(current, 5)).toBe(v5);
  expect(serializeWorld(current, 6)).toBe(v6);
  expect(serializeWorld(deserializeWorld(v5), 6)).toBe(v6);
  for (let i = 0; i < 120; i++) { stepWorld(baseline); stepWorld(current); }
  expect(deepHash(current)).toBe(deepHash(baseline));
  expect(conservationReport(current).ok).toBe(true);
  expect(serializeWorld(current)).toBe(serializeWorld(baseline));
});

it('handles mixed key orders, extension fields, absence, null, empty groups and independent copies', () => {
  const repeated = { id: 2, a: null, b: undefined, future: [1, 'two'], 'x,y': 9 };
  const groups = [{ 2: repeated, 4: { future: [1], id: 4, x: 2, y: 3 },
    '-3002278': { id: -3002278, kind: 'flood' }, '-3002250': { id: -3002250, kind: 'flood' } }, {}, null, { 2: repeated }];
  const packed = packRecords('beliefs', groups);
  expect(Array.isArray(packed)).toBe(false);
  const saved = JSON.parse(JSON.stringify(packed));
  const restored = unpackRecords('beliefs', saved, 4) as typeof groups;
  expect(JSON.stringify(restored)).toBe(JSON.stringify(groups));
  expect(restored[0]![2]!.future).not.toBe(restored[3]![2]!.future);
  const sight = [[{ id: 7, kind: 'a' }, { kind: 'b', id: 2 }, { id: 7, kind: 'a' }], [], null];
  expect(JSON.stringify(unpackRecords('seen', JSON.parse(JSON.stringify(packRecords('seen', sight))), 3))).toBe(JSON.stringify(sight));
});

it('keeps irregular records intact instead of deriving a different key or discarding a value', () => {
  for (const raw of [[{ 2: { id: 3 } }], [{ 2: null }], [{ other: { id: 'other' } }]]) {
    expect(packRecords('beliefs', raw)).toBe(raw);
  }
  const sparse = [new Array(3)];
  expect(packRecords('log', sparse)).toBe(sparse);
});

it.each(['short column', 'extra value', 'unknown shape', 'missing row', 'wrong row type', 'duplicate key', 'unsafe name',
  'duplicate id', 'missing id', 'mislabelled format'] as const)('refuses a damaged format-6 table (%s)', kind => {
  const raw = JSON.parse(v6);
  const table: RecordTable = raw.world.persons.d.beliefs;
  const shape = table.shapes[table.rows[0]![0]];
  if (kind === 'short column') shape.columns[0].pop();
  if (kind === 'extra value') for (const column of shape.columns) column.push(column[0]);
  if (kind === 'unknown shape') table.rows[0]![0] = table.shapes.length;
  if (kind === 'missing row') table.rows.pop();
  if (kind === 'wrong row type') (table.rows as unknown[])[0] = '0';
  if (kind === 'duplicate key') shape.keys[1] = shape.keys[0];
  if (kind === 'unsafe name') shape.keys[0] = '__proto__';
  if (kind === 'duplicate id') {
    const ids = raw.world.persons.d.relations.ids.find((row: string[]) => row.length > 1);
    ids[1] = ids[0];
  }
  if (kind === 'missing id') delete raw.world.persons.d.relations.ids;
  if (kind === 'mislabelled format') raw.version = 5;
  expect(() => deserializeWorld(JSON.stringify(raw))).toThrow(/columns/i);
});
