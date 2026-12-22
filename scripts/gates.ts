// Ensemble comparisons flag changes in settlements for investigation. A band cannot establish a defect or a benefit.
// See docs/DEVELOPMENT_POLICY.md, "Life outcomes and regressions" (21 December 2026).
//
// Two quite different jobs, kept apart on purpose:
//   CHECKING a run against a baseline (invalid comparisons exit nonzero, outcome signals exit zero)
//     node scripts/lab.mjs --out gate_run --seeds 8 --fork 0 --days 12 --branches none      (control-only runs, from day 0)
//       (add --arrivals off to check against a baseline recorded before 3 November 2026: the lab then forced arrivals off)
//     npx vite-node scripts/gates.ts -- gate_run                        against docs/gates.json, the authored baseline
//     npx vite-node scripts/gates.ts -- gate_run --file docs/gates-rich.json      against some other baseline
//   CREATING a baseline (not a check: it asserts nothing, it only writes down where a world sat)
//     npx vite-node scripts/gates.ts -- gate_run --record --file docs/gates-rich.json
//   `--record` needs an explicit `--file`, and will not overwrite one that exists without `--force`, so the authored baseline
//   cannot be replaced by a run of some other world by accident. A baseline records the world it came from (dynamics, profile,
//   fork day, days, branch, seeds) and a check refuses to compare runs of different worlds.
//
// Keep the original three-standard-error bands and the low population indicator, including the names of affected seeds.
import { readdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { METRICS } from './lab/lab';
import type { BranchResult, Metric } from './lab/lab';
import { mean, sd } from './lab/stats';

const args = process.argv.slice(2).filter((a) => a !== '--');
const dir = args.find((a, i) => !a.startsWith('--') && args[i - 1] !== '--spec') ?? '.';
const record = args.includes('--record');
const force = args.includes('--force');
// `--spec random-choice` compares another branch's rows instead of the control's.
const spec = args.includes('--spec') ? args[args.indexOf('--spec') + 1] : 'control';
/** the authored baseline, and the default for a check. Recording always needs the destination spelled out. */
const DEFAULT_FILE = 'docs/gates.json';
const FILE = args.includes('--file') ? args[args.indexOf('--file') + 1] : DEFAULT_FILE;
if (record && !args.includes('--file')) {
  console.log(`--record needs an explicit --file <path>: it writes a new baseline, and ${DEFAULT_FILE} is the authored one.`);
  process.exit(1);
}
if (record && existsSync(FILE) && !force) {
  console.log(`${FILE} already exists. Recording would replace a baseline other runs are checked against; pass --force if that is what you mean.`);
  process.exit(1);
}
// Older baselines predate tools and meanCondition. Report the missing comparison explicitly.
const OUTCOMES: Metric[] = ['people', 'deaths', 'workplaces', 'solidHomes', 'buildings', 'plots', 'homeless', 'belowCritical', 'meanHunger', 'tools', 'meanCondition'];
const SD_FLOOR = 0.5;
const LOW_POPULATION = 50;

type Row = BranchResult & { seed: string; profile: string; fork: number; days: number; dynamics?: 'authored' | 'rich'; rulesVersion?: number | null; arrivals?: boolean };
const rows: Row[] = [];
for (const f of readdirSync(dir)) {
  if (!/^lab_.+\.jsonl$/.test(f)) continue;
  for (const line of readFileSync(join(dir, f), 'utf8').split('\n')) {
    if (!line.trim()) continue;
    const r = JSON.parse(line) as Row;
    if (r.spec === spec) rows.push(r);
  }
}
if (!rows.length) {
  console.log('no rows for ' + spec + ' found in ' + dir);
  process.exit(1);
}
for (const row of rows) {
  for (const m of OUTCOMES) {
    const value = row.outcome[m];
    if (value === undefined && m !== 'people') continue;
    if (!Number.isFinite(value) || ((m === 'people' || m === 'deaths') && (!Number.isInteger(value) || value < 0))) {
      throw new Error(`Invalid ${m} for seed ${row.seed}`);
    }
  }
}
const now = {} as Record<Metric, { mean: number; sd: number }>;
// Older runs have no value for some metrics. Skip those comparisons explicitly.
const metrics = METRICS.filter((m) => rows.every((r) => typeof r.outcome[m] === 'number'));
for (const m of metrics) {
  const v = rows.map((r) => r.outcome[m]);
  now[m] = { mean: Math.round(mean(v) * 100) / 100, sd: Math.round(sd(v) * 100) / 100 };
}
// what world these rows came from. A row written before `dynamics` was recorded came from an authored world, which is what the
// lab's default was and still is.
const dynamics = rows[0].dynamics ?? 'authored';
// The generation of rules is part of what world these rows came from: "both rich" is not "the same rules", because every
// generation of the rich rules has carried that one word. A row with no version was run before versions existed (or
// deliberately unversioned), which is a different thing again, and is kept as null rather than read as the current one.
const rulesVersion = rows[0].rulesVersion ?? null;
// The lab forced arrivals off until 3 November 2026, so a row (or a baseline) that does not say ran without them.
const arrivals = rows[0].arrivals === true;
const sameRules = (r: Row) => (r.dynamics ?? 'authored') === dynamics && (r.rulesVersion ?? null) === rulesVersion && (r.arrivals === true) === arrivals;
const mixed = rows.some((r) => !sameRules(r) || r.profile !== rows[0].profile || r.fork !== rows[0].fork || r.days !== rows[0].days);
if (mixed) {
  console.log('the rows in ' + dir + ' come from different experiments (dynamics/rules version/arrivals/profile/fork/days): nothing here is comparable');
  process.exit(1);
}
const header = { dynamics, rulesVersion, arrivals, profile: rows[0].profile, fork: rows[0].fork, days: rows[0].days, branch: spec, n: rows.length };

if (record) {
  writeFileSync(FILE, JSON.stringify({ ...header, recordedFrom: rows.map((r) => r.seed).sort(), metrics: now }, null, 2) + '\n');
  console.log(`recorded ${FILE}: where a ${dynamics} ${header.profile} world sat after ${header.days} days, from ${rows.length} seeds of branch “${spec}”.`);
  console.log('That is a baseline, not a check: nothing was compared, and nothing passed or failed.');
  process.exit(0);
}
if (!existsSync(FILE)) {
  console.log(`${FILE} does not exist: record a baseline for this experiment first (--record --file ${FILE})`);
  process.exit(1);
}
const base = JSON.parse(readFileSync(FILE, 'utf8')) as typeof header & { dynamics?: 'authored' | 'rich'; rulesVersion?: number | null; arrivals?: boolean; branch?: string; metrics: typeof now };
const baseDyn = base.dynamics ?? 'authored';
const baseRules = base.rulesVersion ?? null;
const baseArrivals = base.arrivals === true;
// a gate compares like with like: a rich run checked against the authored baseline would pass or fail for the wrong reason
const differs = [
  baseDyn !== dynamics ? `dynamics ${baseDyn} vs ${dynamics}` : '',
  baseRules !== rulesVersion ? `rules version ${baseRules ?? 'unversioned'} vs ${rulesVersion ?? 'unversioned'}` : '',
  baseArrivals !== arrivals ? `arrivals ${baseArrivals ? 'on' : 'off'} vs ${arrivals ? 'on' : 'off'} (lab runs default to arrivals on; --arrivals off matches a baseline recorded before 3 November 2026)` : '',
  base.profile !== header.profile ? `profile ${base.profile} vs ${header.profile}` : '',
  base.fork !== header.fork ? `fork day ${base.fork} vs ${header.fork}` : '',
  base.days !== header.days ? `days ${base.days} vs ${header.days}` : '',
  (base.branch ?? 'control') !== spec ? `branch ${base.branch ?? 'control'} vs ${spec}` : '',
].filter(Boolean);
if (differs.length) {
  console.log(`${FILE} was recorded from a different experiment (${differs.join('; ')}). Record a baseline for this one rather than comparing across worlds.`);
  process.exit(1);
}
if (!Number.isInteger(base.n) || base.n < 1) throw new Error('Invalid baseline sample size');
let signals = 0;
console.log(`Comparing ${rows.length} seeds (${dynamics}, arrivals ${arrivals ? 'on' : 'off'}, ${header.profile}, from day ${header.fork}, ${header.days} days, branch “${spec}”) against ${base.n} recorded in ${FILE}`);
for (const m of OUTCOMES) {
  if (!base.metrics[m] || !now[m]) {
    console.log(`  skip  ${m.padEnd(14)} ${!base.metrics[m] ? `not in ${FILE}` : 'not in this run'}`);
    continue;
  }
  if (!Number.isFinite(base.metrics[m].mean) || !Number.isFinite(base.metrics[m].sd) || base.metrics[m].sd < 0) {
    throw new Error(`Invalid baseline statistics for ${m}`);
  }
  const se = Math.sqrt(Math.max(SD_FLOOR, base.metrics[m].sd) ** 2 / base.n + Math.max(SD_FLOOR, now[m].sd) ** 2 / rows.length);
  const lo = base.metrics[m].mean - 3 * se;
  const hi = base.metrics[m].mean + 3 * se;
  const ok = now[m].mean >= lo && now[m].mean <= hi;
  if (!ok) signals++;
  console.log(`  ${ok ? 'within band' : 'INVESTIGATE'}  ${m.padEnd(14)} ${now[m].mean.toFixed(1).padStart(7)}   band [${lo.toFixed(1)}, ${hi.toFixed(1)}]   recorded ${base.metrics[m].mean.toFixed(1)}`);
}
const low = rows.filter((r) => r.outcome.people < LOW_POPULATION);
if (low.length) {
  signals++;
  console.log(`  INVESTIGATE  seeds under ${LOW_POPULATION} people (${low.map((r) => r.seed + '=' + r.outcome.people).join(', ')})`);
} else console.log(`  Every seed has at least ${LOW_POPULATION} people`);
console.log(`${signals} outcome signals. Check the causes before judging behaviour. See docs/DEVELOPMENT_POLICY.md.`);
