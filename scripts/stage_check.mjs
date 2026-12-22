// Keep the Gate A measurements. Under the 21 December policy, life outcomes prompt investigation.
// Engineering budgets are reported separately. A successful command means a report was produced.
// node scripts/stage_check.mjs <root> <baseDir> <stageDir> <days> [label] [branches] [criticalNeedsDir]
import fs from 'node:fs';
import { survival } from './lab/emotional.mjs';
const [root, baseDir, stageDir, daysArg = '12', label = 'stage', brArg = 'control,nudge1,nudge2', criticalNeedsDir = baseDir] = process.argv.slice(2);
const DAYS = Number(daysArg), SEEDS = ['meadow', 'river', 'forest'], BR = brArg.split(',');
const LEIS = 'wander alone play sing'.split(' ');
const add = (t, o, f = 1) => { for (const [k, v] of Object.entries(o || {})) if (typeof v === 'number') t[k] = (t[k] || 0) + v * f; };
// A rate with no denominator is unavailable. Keep every registered draw in the comparison.
const mean = a => a.includes(null) ? NaN : a.reduce((x, y) => x + y, 0) / a.length;
const sd = a => { const m = mean(a); return Math.sqrt(a.reduce((x, y) => x + (y - m) ** 2, 0) / (a.length - 1)); };
const r = (x, n = 3) => Math.round(x * 10 ** n) / 10 ** n;
function run(dir) {
  const P = {}, M = {}, T = {}, C = {}, A = {}; let step = 0, save = 0, alive = 0, personDays = 0, tastes = null, last = {}; const antStats = { att: 0, miss: 0, missed: 0 }; const areaStarts = {}; const prefSamples = [], life = [];
  for (let d = 1; d <= DAYS; d++) {
    const j = JSON.parse(fs.readFileSync(`${dir}/${d}.json`));
    if (!Number.isFinite(j.stepMs) || j.stepMs < 0 || !Number.isInteger(j.saveBytes) || j.saveBytes <= 0)
      throw new Error(`Invalid runtime or save size in ${dir} day ${d}`);
    for (const p of Object.values(j.people)) add(P, p);
    add(M, j.moments); add(T, j.time); add(C, j.causes); add(A, j.apps);
    for (const [id, s] of Object.entries(j.areaStarts || {})) { areaStarts[id] ??= {}; add(areaStarts[id], s); }
    for (const x of j.prefSamples || []) prefSamples.push(x);
    step += j.stepMs; save = j.saveBytes; alive = j.life.alive; life.push(j.life); personDays += j.life.alive;
    if (j.tastes) tastes = j.tastes;
    last = j.apps || {};
    antStats.att += (j.apps?.anticipated_attended || 0); antStats.miss += (j.apps?.anticipated_not_attended || 0); antStats.missed += (j.apps?.missed_gathering || 0);
  }
  const { deaths, causes: deathCauses } = survival(dir, life);
  const n = P.awake ?? 0;
  if (n < 0 || n !== (T.awake ?? 0)) throw new Error('Inconsistent waking time in ' + dir);
  const sh = ks => n ? 100 * ks.reduce((a, k) => a + (P['time ' + k] || 0), 0) / n : null;
  const disc = n ? 100 * ((T['opportunity act'] || 0) + (T['opportunity travel'] || 0)) / n : null;
  const conc = Object.values(areaStarts).filter(s => { const t = Object.values(s).reduce((a, b) => a + b, 0); return t >= 10 && Math.max(...Object.entries(s).filter(([k]) => k !== 'none').map(([, v]) => v), 0) / t > 0.6; }).length;
  const src = {};
  if (n) for (const [k, v] of Object.entries(C)) {
    const [m, ...rest] = k.split(' '), kk = rest.join(' ');
    const cat = kk.startsWith('lift:') ? kk.split(':')[1] : kk.startsWith('pride') ? 'pride' : 'legacy';
    src[cat] ??= { raw: 0, effect: 0 };
    src[cat][m === 'raw' ? 'raw' : 'effect'] += v / n;
  }
  return { mood: n ? P.sum / n : null, travel: sh(['travel']), leisure: sh(LEIS), disc, crit: n ? 100 * ['hunger', 'thirst', 'safety', 'energy', 'warmth'].reduce((a, k) => a + (P['critical ' + k] || 0), 0) / n : null,
    alive, deaths, deathCauses, msPerDay: step / DAYS, save, conc, prefChanged: (M.pref_changed || 0), prefExec: (M.pref_changed_executed || 0), prefPerPersonDay: personDays ? (M.pref_changed_executed || 0) / personDays : null, memExec: (M.mem_changed_executed || 0), antExec: (M.ant_changed_executed || 0), antAtt: antStats.att, antMiss: antStats.miss, antMissedThought: antStats.missed,  memories: (last.memories || 0) / Math.max(1, alive), memPeople: last.memory_people || 0, recalls: last.recalls_total || 0,
    decisions: M.all || 0, apps: A, src, tastes, prefSamples, prefByClass: Object.fromEntries(Object.entries(M).filter(([k]) => k.startsWith('pref_changed '))) };
}
const out = { label, seeds: {}, outcomes: [], engineering: [] };
const lines = [`# ${label} · days 1 to ${DAYS}, stage against the same-batch baseline (mean ± sd over ${BR.join(', ')})`, ''];
if (criticalNeedsDir !== baseDir) lines.push(`Critical exposure alone uses ${criticalNeedsDir}, Ryan's 19 December 2026 decision. Other measures use ${baseDir}.`, '');
const describe = a => a.includes(null) ? 'unavailable' : a.length < 2 ? `${r(mean(a))} (one draw)` : `${r(mean(a))} ± ${r(sd(a))}`;
const row = (k, b, s) => `| ${k} | ${describe(b)} | ${describe(s)} |`;
const sources = runs => {
  const result = {};
  for (const run of runs) for (const [category, values] of Object.entries(run.src))
    add(result[category] ??= {}, values, 1 / runs.length);
  return result;
};
for (const seed of SEEDS) {
  const B = BR.map(b => run(`${root}/${baseDir}/${seed}-${b}`)), S = BR.map(b => run(`${root}/${stageDir}/${seed}-${b}`));
  const needs = criticalNeedsDir === baseDir ? B : BR.map(b => run(`${root}/${criticalNeedsDir}/${seed}-${b}`));
  const g = k => [(k === 'crit' ? needs : B).map(x => x[k]), S.map(x => x[k])];
  lines.push(`## ${seed}`, '', '| metric | baseline | stage |', '|---|---:|---:|');
  for (const k of ['mood', 'travel', 'leisure', 'disc', 'crit', 'alive', 'deaths', 'msPerDay', 'save', 'conc', 'prefExec', 'prefPerPersonDay', 'memExec', 'memories', 'memPeople', 'recalls', 'antExec', 'antAtt', 'antMiss', 'antMissedThought']) lines.push(row(k, ...g(k)));
  const [bt, st] = g('travel'), [bd, sdd] = g('disc'), [bc, sc] = g('crit'), [ba, sa] = g('alive'), [bs, ss] = g('save'), [bm, sm] = g('msPerDay'), [bk, sk] = g('conc'), [bde, sde] = g('deaths');
  const signal = (metric, values, reference, direction = 'above') => {
    const observed = mean(values);
    const investigate = !Number.isFinite(observed) || !Number.isFinite(reference) ? null :
      direction === 'above' ? observed > reference : observed < reference;
    out.outcomes.push({ seed, metric, observed: Number.isFinite(observed) ? observed : null,
      reference: Number.isFinite(reference) ? reference : null, direction, investigate });
  };
  signal('travel', st, mean(bt) + Math.max(0.05 * mean(bt), sd(bt)));
  signal('travel +2 SD', st, mean(bt) + 2 * sd(bt));
  signal('discretionary time', sdd, mean(bd) - Math.max(0.05 * mean(bd), sd(bd)), 'below');
  signal('critical needs', sc, mean(bc) + Math.max(0.1 * mean(bc), sd(bc)));
  signal('population', sa, mean(ba) - Math.max(1, sd(ba)), 'below');
  signal('deaths', sde, mean(bde));
  if (DAYS === 36) signal('deaths +1 SD', sde, mean(bde) + sd(bde));
  signal('concentration by area', sk, mean(bk));
  for (const [metric, before, after, limit] of [['save size', bs, ss, 1.15], ['runtime', bm, sm, 1.10]]) {
    if (!(mean(before) > 0)) throw new Error(`Missing positive ${metric} reference for ${seed}`);
    const ratio = mean(after) / mean(before);
    out.engineering.push({ seed, metric, ratio, limit, pass: ratio <= limit });
  }
  const causes = runs => {
    const counts = {};
    for (const run of runs) add(counts, run.deathCauses);
    return Object.entries(counts).map(([cause, count]) => `${count} ${cause}`).join(', ') || 'none';
  };
  lines.push('', `Recorded deaths across draws · baseline ${causes(B)} · stage ${causes(S)}`);
  // individuality: spread of learned preference values per area across living people at the end (people without the area count as 0)
  const spread = {}; for (const x of S) { if (!x.tastes) continue; for (const area of new Set(x.tastes.flatMap(([, a]) => Object.keys(a)))) { const vals = x.tastes.map(([, a]) => a[area]?.[0] ?? 0); (spread[area] ??= []).push(Math.sqrt(vals.reduce((u, v) => u + v * v, 0) / vals.length - (vals.reduce((u, v) => u + v, 0) / vals.length) ** 2)); } }
  const people = S.map(x => x.tastes ? x.tastes.filter(([, a]) => Object.values(a).some(v => Math.abs(v[0]) >= 20)).length + '/' + x.tastes.length : 'n/a');
  out.seeds[seed] = { base: B.map(x => ({ ...x, tastes: undefined, prefSamples: undefined })), stage: S.map(x => ({ ...x, tastes: undefined, prefSamples: undefined })),
    spread: Object.fromEntries(Object.entries(spread).map(([k, a]) => [k, r(mean(a), 1)])), peopleWithStrongPref: people, samples: S.flatMap(x => x.prefSamples).slice(0, 12), apps: S.map(x => x.apps), prefByClass: S.map(x => x.prefByClass),
    criticalNeedsDir, criticalReference: bc, srcBase: sources(B), srcStage: sources(S) };
  lines.push('', `preference spread (sd of value across people, by area): ${JSON.stringify(out.seeds[seed].spread)}`, `people with a preference of 20 or more either way: ${people.join(', ')}`, '');
}
lines.push('## Life outcomes', '',
  'Investigate the circumstances. Counts alone cannot establish a defect, a benefit or a reason to stop development.',
  'Report repeated histories and contributing causes separately. See docs/DEVELOPMENT_POLICY.md, “Life outcomes and regressions”.', '',
  ...out.outcomes.map(x => x.investigate === null ? `- ${x.seed} · ${x.metric} unavailable (missing denominator or spread)` :
    `- ${x.seed} · ${x.investigate ? 'INVESTIGATE' : 'within reference'} ${x.metric} (observed ${r(x.observed)}, flag ${x.direction} ${r(x.reference)})`),
  '', '## Engineering limits', '',
  ...out.engineering.map(x => `- ${x.seed}: ${x.pass ? 'PASS' : 'FAIL'} ${x.metric} (${r(x.ratio, 4)}× against ${x.limit}×)`),
  '', `Engineering limits only · ${out.engineering.every(x => x.pass) ? 'PASS' : 'FAIL'}`,
  'Timing describes this batch. Apply the agreed timing protocol before drawing a performance conclusion.');
fs.writeFileSync(`${root}/${label}_check.json`, JSON.stringify(out, null, 1));
fs.writeFileSync(`${root}/${label}_check.md`, lines.join('\n') + '\n');
console.log(lines.join('\n'));
