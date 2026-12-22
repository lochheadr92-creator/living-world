// Gate A observer. Keep each draw's versions in the same batch for paired timings.
import { existsSync, writeFileSync, createWriteStream, readFileSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';

// Gate A begins at tick zero. Legacy daily reports omitted deaths after removal from
// world.persons. Recover them from the saved registry, keeping the original reports intact.
export function survival(dir, daily) {
  const { world } = JSON.parse(readFileSync(join(dir, 'day' + daily.length + '.save.json')));
  if (world.persons.filter(p => p.alive).length !== daily.at(-1).alive)
    throw new Error('Population disagrees with terminal save in ' + dir);
  const dayTicks = world.tick / daily.length;
  if (!Number.isInteger(dayTicks) || dayTicks <= 0) throw new Error('Invalid observation window in ' + dir);
  const rows = daily.map(() => ({ died: 0 }));
  const causes = {};
  for (const { tick, cause } of world.deceased) {
    const row = rows[Math.floor(tick / dayTicks)];
    if (!row) throw new Error('Death outside observation window in ' + dir);
    row.died++;
    const key = 'died ' + cause;
    row[key] = (row[key] ?? 0) + 1;
    causes[cause] = (causes[cause] ?? 0) + 1;
  }
  daily.forEach((life, i) => {
    if (life.died === undefined) return; // Old observer. Only the saved registry is reliable.
    const row = rows[i];
    const keys = new Set([...Object.keys(row), ...Object.keys(life).filter(k => k.startsWith('died '))]);
    for (const key of keys) if (life[key] !== row[key])
      throw new Error('Death counts disagree with terminal save in ' + dir + ' day ' + (i + 1));
  });
  return { deaths: world.deceased.length, causes };
}

// A marker alone cannot establish that every day and the terminal save survived interruption.
function receipt(dir, args, days) {
  const files = ['meta.json', ...Array.from({ length: Number(days) }, (_, i) => (i+1) + '.json'),
    ...new Set(['day12.save.json', 'day' + days + '.save.json'])];
  const hash = createHash('sha256');
  for (const file of files) {
    const path = join(dir, file);
    if (!existsSync(path)) return undefined;
    hash.update(file).update(readFileSync(path));
  }
  return JSON.stringify({ args, sha256: hash.digest('hex') });
}

export async function runEmotional({ seeds, out, cores, node, versions, days, trace = 'off' }) {
  if (new Set(versions).size !== versions.length) throw new Error('Duplicate comparison arm');
  const tasks = [];
  for (const branch of ['control', 'nudge:1', 'nudge:2', 'nudge:3', 'nudge:4']) {
    if (trace === 'controls' && branch !== 'control') continue;
    for (const seed of seeds) {
      const cells = versions.map(v => {
        const removal = v.startsWith('rich-no-');
        const dir = join(out, removal ? v : 'v' + v, seed + '-' + branch.replace(':', ''));
        return { dir, args: [dir, seed, removal ? versions[0] : v, days, branch, ...(removal ? [v] : []), ...(trace !== 'off' ? [trace === 'life' ? 'life' : 'trace'] : [])] };
      });
      tasks.push(cells);
    }
  }
  const width = Math.max(1, Math.floor(cores / versions.length));
  while (tasks.length) {
    const batch = tasks.splice(0, width).flat();
    const results = await Promise.all(batch.map(async ({ dir, args }) => {
      const marker = join(dir, 'complete.json');
      if (existsSync(marker) && readFileSync(marker, 'utf8') === receipt(dir, args, days)) return true;
      mkdirSync(dir, { recursive: true });
      const log = createWriteStream(dir + '.log', { flags: 'a' });
      const code = await node('scripts/free_time_observe.ts', args, log);
      const completed = code === 0 && receipt(dir, args, days);
      if (!completed) return false;
      writeFileSync(marker, completed);
      console.log('finished', dir);
      return true;
    }));
    if (!results.every(Boolean)) throw new Error('Incomplete emotional comparison. Check worker errors before resuming.');
  }
}
