// Aggregate the lab's output: paired differences against the control, against the noise floor, in plain sentences.
//   npx vite-node scripts/lab_report.ts -- lab_out [--story meadow] [--vs rich:rich-stakes-only,rich:rich-mood-only]
//   --vs A:B adds a direct contrast of two branches, A − B, paired by seed (the effect of what A has that B lacks).
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { METRICS } from './lab/lab';
import type { BranchResult, Metric } from './lab/lab';
import { mean, paired, sd, verdict, type Verdict } from './lab/stats';
import { labProvenance } from './observers/provenance';
import { CURRENT_RULES_VERSION } from '../src/sim/rulesversion';

const args = process.argv.slice(2).filter((a) => a !== '--');
const dir = args.find((a) => !a.startsWith('--') && !args[args.indexOf(a) - 1]?.startsWith('--')) ?? '.';
const storySeed = args.includes('--story') ? args[args.indexOf('--story') + 1] : null;
const vsArg = args.includes('--vs') ? args[args.indexOf('--vs') + 1] ?? '' : '';
for (const a of args) if (a.startsWith('--') && !['--story', '--vs'].includes(a)) console.error(`unknown option ${a} (ignored)`);

type Row = BranchResult & { seed: string; profile: string; fork: number; days: number; dynamics?: string; rulesVersion?: number | null; rulesPinned?: boolean; arrivals?: boolean; generationComparison?:boolean; provenance?: ReturnType<typeof labProvenance>; fromSave?: { path: string; startDay: number; rulesUp: string; saveSeed: string } };
const bySeed = new Map<string, Map<string, Row>>();
for (const f of readdirSync(dir)) {
  if (!/^lab_.+\.jsonl$/.test(f)) continue;
  for (const line of readFileSync(join(dir, f), 'utf8').split('\n')) {
    if (!line.trim()) continue;
    const r = JSON.parse(line) as Row;
    if (!r.spec) continue; // the end-of-seed marker
    if (!bySeed.has(r.seed)) bySeed.set(r.seed, new Map());
    bySeed.get(r.seed)!.set(r.spec, r);
  }
}
// One world counts once: snapshots of the same world (saves carrying the same world seed) are one entry, their outcomes averaged,
// so that saving a world twice can never make a result look more certain.
const snapshots = new Map<string, string[]>();
for (const [label, rows] of bySeed) {
  const from = rows.get('control')?.fromSave?.saveSeed;
  if (from !== undefined) snapshots.set(from, [...(snapshots.get(from) ?? []), label]);
}
for (const [world, labels] of snapshots) {
  if (labels.length < 2) continue;
  labels.sort();
  const merged = new Map<string, Row>();
  const specsHere = new Set(labels.flatMap((l) => [...bySeed.get(l)!.keys()]));
  for (const spec of specsHere) {
    const rows = labels.map((l) => bySeed.get(l)!.get(spec));
    if (rows.some((r) => !r)) continue; // only what every snapshot ran
    const all = rows as Row[];
    const outcome = { ...all[0].outcome };
    for (const m of Object.keys(outcome) as Metric[]) if (all.every((r) => typeof r.outcome[m] === 'number')) outcome[m] = mean(all.map((r) => r.outcome[m]));
    const parted = all.map((r) => r.divergedAfterTicks).filter((x): x is number => x !== null);
    merged.set(spec, { ...all[0], seed: `world ${world}`, outcome, finalHash: all.map((r) => r.finalHash).join('+'), divergedAfterTicks: parted.length ? Math.min(...parted) : null });
  }
  for (const l of labels) bySeed.delete(l);
  bySeed.set(`world ${world}`, merged);
  console.log(`${labels.length} snapshots of the world seeded ${world} are counted as one: ${labels.join(', ')}.`);
}
const seeds = [...bySeed.keys()].filter((s) => bySeed.get(s)!.has('control')).sort();
if (!seeds.length) {
  // nothing to report is a failure, not an empty success: a caller that reads only the exit code must not take it for a result
  console.log('no lab results found in ' + dir);
  process.exit(1);
}
const first = bySeed.get(seeds[0])!.get('control')!;
// a run made before a metric existed has no value for it: report the metrics every row carries, and say which are missing
const allRows = [...bySeed.values()].flatMap((m) => [...m.values()]);
const metrics = METRICS.filter((m) => allRows.every((r) => typeof r.outcome[m] === 'number'));
const missing = METRICS.filter((m) => !metrics.includes(m));
const metricWidth=Math.max(15,...metrics.map(m=>m.length+1));
const specs = [...new Set(seeds.flatMap((s) => [...bySeed.get(s)!.keys()]))].filter((s) => s !== 'control');
const nudgeSpecs = specs.filter((s) => s.startsWith('nudge'));
// The reference a branch is compared with, per seed: the mean of the control and every nudge branch other than the branch itself. One control
// alone is one draw from a chaotic process: if it happened to be lucky or unlucky, every branch would seem to differ from it the same way.
// A nudge that ended as the control itself is the control's draw over again: it is in neither the reference nor the noise floor.
const echo = (r: Row): boolean => r.spec.startsWith('nudge') && r.finalHash === bySeed.get(r.seed)!.get('control')!.finalHash;
const refMean = (seed: string, spec: string, m: Metric): number =>
  mean([...bySeed.get(seed)!.values()].filter((r) => (r.spec === 'control' || r.spec.startsWith('nudge') && !echo(r)) && r.spec !== spec).map((r) => r.outcome[m]));
const num = (v: number, d = 1) => (Math.abs(v) < 10 ** -d / 2 ? '0' : (v > 0 ? '+' : '') + v.toFixed(d));

const fromSaves = allRows.some((r) => r.fromSave);
if (fromSaves && allRows.some((r) => !r.fromSave)) console.log('WARNING: this directory mixes rows from saved settlements with rows from fresh worlds; they are not comparable.');
console.log(fromSaves
  ? `Counterfactual lab from saved settlements: ${seeds.length} saves (${seeds.map((s) => `${s}, day ${bySeed.get(s)!.get('control')!.fork}`).join('; ')}), each arm continued ${first.days} days from its save's own day.`
  : `Counterfactual lab: ${seeds.length} seeds (${seeds.join(', ')}), ${first.profile} profile, forked at day ${first.fork}, run ${first.days} days.`);
if (fromSaves) {
  // said on the report itself: a removal arm from a mature save is not the same experiment as one in a fresh world
  console.log("A removal arm here applies from the save's day on. A saved settlement already holds what the part did before the save (its buildings, habits, stores and what people learned), so the arm removes the part going forward only. That reads differently from a removal arm in a fresh world, where the part is absent from day 0.");
  const raised = [...new Set(allRows.filter((r) => r.fromSave?.rulesUp).map((r) => `rules version raised to ${r.fromSave!.rulesUp} with --rules-up`))];
  if (raised.length) console.log(`${raised.join('; ')}: each save is reinterpreted for measurement and is no longer a pure continuation of the version that saved it.`);
}
// which world was measured, said on the report itself. A row from before arrivals were recorded ran with them off (the lab forced
// that until 3 November 2026); a pinned rules version is an earlier generation run on today's code, never the current simulation.
const worldOf = (r: Row) => `${r.dynamics ?? 'authored'}, ${typeof r.rulesVersion === 'number' ? `rules version ${r.rulesVersion}${r.rulesPinned ? ` (pinned with --rules; the current version is ${CURRENT_RULES_VERSION})` : ''}` : 'unversioned'}, arrivals ${r.arrivals === true ? 'on' : 'off'}`;
const worlds = [...new Set(allRows.map(worldOf))];
console.log(worlds.length === 1 ? `World: ${worlds[0]}.` : `World: MIXED, not comparable (${worlds.join(' | ')}).`);
console.log('Report-generation provenance (not measurement source): ' + JSON.stringify(labProvenance()));
for (const seed of seeds) {
  const records = [...new Set([...bySeed.get(seed)!.values()].map(r => r.provenance ? JSON.stringify(r.provenance) : 'UNKNOWN (legacy measurement; source was not recorded)'))];
  for (const record of records) console.log(`Measurement provenance (${seed}): ${record}`);
}
console.log(first.generationComparison?'Generation comparison: control and nudge arms share a save; no-geology-at-generation starts from the same seed and locations with the quantity field disabled before the initial ledger. Differences are paired by seed against mean control/nudges.':'Every branch starts from the same saved world as its control. Differences are branch − reference, paired by seed; the reference is the mean of the control and the nudge branches (not counting the branch itself).');
console.log('Civilisation metrics: retained records are lower bounds within their retention windows, not lifetime totals. AtEnd means living/present at the end. Production distance uses only towns with at least three recorded days in the last eight; zero with fewer than two eligible towns is not evidence of sameness.');
if (missing.length) console.log(`(${missing.join(', ')}: not recorded by this run, which predates the metric)`);

// the noise floor: how far a nudge moves each metric in a single seed
const noise = {} as Record<Metric, number>;
for (const m of metrics) {
  const d: number[] = [];
  for (const s of seeds) for (const n of nudgeSpecs) {
    const r = bySeed.get(s)!.get(n);
    if (r && !echo(r)) d.push(r.outcome[m] - refMean(s, n, m));
  }
  noise[m] = sd(d);
}
console.log('\nNoise floor: spread (sd) of the difference a nudge makes in one seed, and when it parts from the control');
const nd = nudgeSpecs.flatMap((n) => seeds.map((s) => bySeed.get(s)!.get(n)?.divergedAfterTicks).filter((x): x is number | null => x !== undefined));
const parted = nd.filter((x): x is number => x !== null);
console.log(`  nudge branches parted from the control in ${parted.length}/${nd.length} runs, median ${parted.length ? (parted.sort((a, b) => a - b)[parted.length >> 1] / 2400).toFixed(2) : '-'} days after the fork`);
const echoes = seeds.flatMap((s) => nudgeSpecs.map((n) => bySeed.get(s)!.get(n)).filter((r): r is Row => !!r && echo(r)));
if (echoes.length) console.log(`  left out of the reference and the noise floor, because they ended as the control itself: ${echoes.map((r) => `${r.spec} in ${r.seed}`).join(', ')}`);
console.log('  ' + metrics.map((m) => `${m} ±${noise[m].toFixed(1)}`).join('   '));
const flat = metrics.filter((m) => !(noise[m] > 0));
if (flat.length) console.log(`  no noise floor for ${flat.join(', ')} (no measurable spread in the nudge differences): no effect on these is called larger than chance`);
console.log(`  an effect smaller than its noise floor is never called larger than chance, so "not distinguishable from chance" over ${seeds.length} seeds is weak evidence of no effect`);

function printSummary(counts: Map<Verdict, number>, changes: string[]): void {
  const groups = [...counts].map(([result, n]) => `${n} ${n === 1 ? 'metric' : 'metrics'}: ${result}`);
  console.log('   In words: ' + (groups.join('; ') || 'no comparable metrics') + '.');
  if (changes.length) console.log('   ' + changes.join('; ') + '.');
}

for (const spec of specs) {
  const rows = seeds.map((s) => bySeed.get(s)!.get(spec)).filter((r): r is Row => !!r);
  if (!rows.length) continue;
  const ctl = (r: Row) => bySeed.get(r.seed)!.get('control')!;
  const same = rows.filter((r) => r.finalHash === ctl(r).finalHash).length;
  const parts = rows.map((r) => r.divergedAfterTicks).filter((x): x is number => x !== null);
  console.log(`\n── ${spec}: ${rows[0].summary}  [${rows.length} seeds${rows[0].note ? '; e.g. ' + rows[0].note : ''}]`);
  console.log(`   final state identical to control in ${same}/${rows.length} seeds; parted in ${parts.length}` + (parts.length ? `, median ${(parts.sort((a, b) => a - b)[parts.length >> 1] / 2400).toFixed(2)} days after the fork` : ''));
  console.log('   ' + 'metric'.padEnd(metricWidth) + 'reference'.padStart(9) + 'branch'.padStart(8) + 'diff'.padStart(8) + '   95% interval'.padEnd(18) + 'up/down'.padStart(8) + '  verdict');
  const counts = new Map<Verdict, number>();
  const summary: string[] = [];
  for (const m of metrics) {
    const c = rows.map((r) => refMean(r.seed, r.spec, m));
    const b = rows.map((r) => r.outcome[m]);
    const st = paired(b.map((x, i) => x - c[i]));
    const v = verdict(st, noise[m], st.higher === 0 && st.lower === 0);
    console.log(
      '   ' + m.padEnd(metricWidth) + mean(c).toFixed(1).padStart(9) + mean(b).toFixed(1).padStart(8) + num(st.meanDiff).padStart(8) +
        `   [${num(st.lo)}, ${num(st.hi)}]`.padEnd(18) + `${st.higher}/${st.lower}`.padStart(8) + '  ' + v,
    );
    if (v === 'larger than chance') summary.push(`${m} ${mean(c).toFixed(1)} → ${mean(b).toFixed(1)} (${num(st.meanDiff)}, lower in ${st.lower} and higher in ${st.higher} of ${st.n} seeds)`);
    counts.set(v, (counts.get(v) ?? 0) + 1);
  }
  printSummary(counts, summary);
}

// Direct contrasts, A − B, seed by seed. Both branches are compared with each other, not with a reference, so what they share (the
// seed's own luck, the stakes both carry) cancels in the difference. The noise floor is rescaled: a nudge is measured against the mean of
// k other runs (variance σ²(1 + 1/k)), while two single branches differ with variance 2σ², so the sd grows by sqrt(2 / (1 + 1/k)).
// That assumes the runs are independent draws of equal spread, which is the same assumption the nudge floor already makes.
const usable = mean(seeds.map((s) => nudgeSpecs.filter((n) => { const r = bySeed.get(s)!.get(n); return !!r && !echo(r); }).length)); // k, averaged over the seeds
const contrastScale = usable > 0 ? Math.sqrt(2 / (1 + 1 / usable)) : 1;
for (const pair of vsArg ? vsArg.split(',') : []) {
  const [a, b] = pair.split(':');
  const have = ['control', ...specs];
  if (!a || !b || !have.includes(a) || !have.includes(b)) {
    console.log(`\n── ${pair}: not a contrast of two branches in these results (have: ${have.join(', ')}; write it as A:B)`);
    continue;
  }
  const both = seeds.filter((s) => bySeed.get(s)!.has(a) && bySeed.get(s)!.has(b));
  if (!both.length) {
    console.log(`\n── ${a} − ${b}: no seed has both branches`);
    continue;
  }
  const ra = (s: string) => bySeed.get(s)!.get(a)!;
  const rb = (s: string) => bySeed.get(s)!.get(b)!;
  const same = both.filter((s) => ra(s).finalHash === rb(s).finalHash).length;
  const w = Math.max(8, a.length + 1, b.length + 1);
  console.log(`\n── ${a} − ${b}: direct contrast, paired by seed  [${both.length} seeds]`);
  console.log(`   final state identical in ${same}/${both.length} seeds`);
  console.log('   ' + 'metric'.padEnd(metricWidth) + a.padStart(w) + b.padStart(w) + 'diff'.padStart(8) + '   95% interval'.padEnd(18) + 'up/down'.padStart(8) + '  verdict');
  const counts = new Map<Verdict, number>();
  const lines: string[] = [];
  for (const m of metrics) {
    const st = paired(both.map((s) => ra(s).outcome[m] - rb(s).outcome[m]));
    const v = verdict(st, noise[m] * contrastScale, st.higher === 0 && st.lower === 0);
    counts.set(v, (counts.get(v) ?? 0) + 1);
    console.log(
      '   ' + m.padEnd(metricWidth) + mean(both.map((s) => ra(s).outcome[m])).toFixed(1).padStart(w) + mean(both.map((s) => rb(s).outcome[m])).toFixed(1).padStart(w) +
        num(st.meanDiff).padStart(8) + `   [${num(st.lo)}, ${num(st.hi)}]`.padEnd(18) + `${st.higher}/${st.lower}`.padStart(8) + '  ' + v,
    );
    if (v === 'larger than chance') lines.push(`${m} ${mean(both.map((s) => rb(s).outcome[m])).toFixed(1)} → ${mean(both.map((s) => ra(s).outcome[m])).toFixed(1)} (${num(st.meanDiff)}, lower in ${st.lower} and higher in ${st.higher} of ${st.n} seeds)`);
  }
  printSummary(counts, lines);
}

if (storySeed) {
  const rows = bySeed.get(storySeed);
  if (!rows) console.log(`\nno results for seed ${storySeed}`);
  else {
    console.log(`\nStory of seed ${storySeed}: day after the fork on which each kind of building was first raised, and people alive on days 1, 4, 8`);
    const types = [...new Set([...rows.values()].flatMap((r) => Object.keys(r.milestones)))].sort();
    console.log('   ' + 'branch'.padEnd(16) + types.map((t) => t.slice(0, 6).padStart(7)).join('') + '   pop d1/d4/d8');
    for (const [spec, r] of [['control', rows.get('control')!] as const, ...[...rows.entries()].filter(([k]) => k !== 'control')]) {
      console.log('   ' + spec.padEnd(16) + types.map((t) => (r.milestones[t] === undefined ? '-' : r.milestones[t].toFixed(1)).padStart(7)).join('') + '   ' + [0, 3, 7].map((i) => r.popByDay[i] ?? '-').join('/'));
    }
  }
}
