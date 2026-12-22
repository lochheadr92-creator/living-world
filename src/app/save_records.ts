// Format 6. Keep rows in each person's encounter order, but store the values of a
// given field together. Similar values then fit in gzip's 32 KiB history window.
// Each occurrence owns its values. There is no shared object or world lookup.
interface Shape {
  keys: string[];
  columns: unknown[][];
}

export interface RecordTable {
  shapes: Shape[];
  rows: (number[] | null)[];
  ids?: string[][]; // relations and whereabouts lack an id field of their own
}

const lists = new Set(['seen', 'heard', 'socialMemory', 'log', 'decisions', 'memories']);
const keyed = new Set(['relations', 'whereabouts']);
const plain = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === 'object' && (Object.getPrototypeOf(v) === Object.prototype || Object.getPrototypeOf(v) === null);
const safe = (k: string) => typeof k === 'string' && k !== '__proto__' && k !== 'constructor' && k !== 'prototype';
// Flood sightings and other synthetic beliefs can have negative ids.
const idKey = (k: string) => typeof k === 'string' && /^(0|-?[1-9]\d*)$/.test(k);

export function packRecords(field: string, values: unknown[]): RecordTable | unknown[] {
  const list = lists.has(field);
  if (!list && !keyed.has(field) && field !== 'beliefs') return values;
  const table: RecordTable = { shapes: [], rows: [] };
  if (keyed.has(field)) table.ids = [];
  const indices = new Map<string, number>();
  for (const group of values) {
    if (group === null) {
      table.rows.push(null);
      table.ids?.push([]);
      continue;
    }
    if (list ? !Array.isArray(group) : !plain(group)) return values;
    const records = group as Record<string, unknown>;
    const ids = Object.keys(records);
    if (list && ids.length !== (group as unknown[]).length) return values;
    table.ids?.push(ids);
    const row: number[] = [];
    for (const id of ids) {
      const record = records[id];
      if (!plain(record) || !idKey(id)) return values;
      if (field === 'beliefs' && (!Number.isSafeInteger(record.id) || String(record.id) !== id)) return values;
      // Same omission rule as JSON objects. Never turn an absent field into null.
      const keys = Object.keys(record).filter(k => record[k] !== undefined && typeof record[k] !== 'function' && typeof record[k] !== 'symbol');
      if (!keys.length || !keys.every(safe)) return values;
      const signature = JSON.stringify(keys);
      let index = indices.get(signature);
      if (index === undefined) {
        index = table.shapes.length;
        indices.set(signature, index);
        table.shapes.push({ keys, columns: keys.map(() => []) });
      }
      const { columns } = table.shapes[index];
      for (let i = 0; i < keys.length; i++) columns[i].push(record[keys[i]]);
      row.push(index);
    }
    table.rows.push(row);
  }
  return table.shapes.length ? table : values;
}

function invalid(): never { throw new Error('invalid save: person record columns'); }

export function unpackRecords(field: string, table: RecordTable, n: number): unknown[] {
  const list = lists.has(field);
  if (!table || (!list && !keyed.has(field) && field !== 'beliefs')) return invalid();
  const { rows, ids, shapes } = table;
  if (!Array.isArray(rows) || rows.length !== n || !Array.isArray(shapes) || !shapes.length) return invalid();
  if (keyed.has(field) ? !Array.isArray(ids) || ids.length !== n : ids !== undefined) return invalid();
  for (const shape of shapes) {
    if (!shape || !Array.isArray(shape.keys) || !shape.keys.length || !shape.keys.every(safe)
        || new Set(shape.keys).size !== shape.keys.length || !Array.isArray(shape.columns)
        || shape.columns.length !== shape.keys.length
        || shape.columns.some(c => !Array.isArray(c) || !c.length || c.length !== shape.columns[0].length)) return invalid();
  }
  const cursor = shapes.map(() => 0);
  const groups = rows.map((row, person) => {
    if (row !== null && !Array.isArray(row)) return invalid();
    if (ids && (!Array.isArray(ids[person]) || ids[person].length !== (row?.length ?? 0))) return invalid();
    if (row === null) return null;
    const items: unknown[] = [];
    const byId: Record<string, unknown> = {};
    for (let j = 0; j < row.length; j++) {
      const index = row[j];
      if (!Number.isInteger(index) || index < 0 || index >= shapes.length) return invalid();
      const { keys, columns } = shapes[index], offset = cursor[index]++;
      if (offset >= columns[0].length) return invalid();
      const record: Record<string, unknown> = {};
      for (let k = 0; k < keys.length; k++) record[keys[k]] = columns[k][offset];
      if (list) items.push(record);
      else {
        if (!ids && !Number.isSafeInteger(record.id)) return invalid();
        const id = ids ? ids[person][j] : String(record.id);
        if (!idKey(id) || Object.hasOwn(byId, id)) return invalid();
        byId[id] = record;
      }
    }
    return list ? items : byId;
  });
  if (shapes.some((s, i) => cursor[i] !== s.columns[0].length)) return invalid();
  return groups;
}
