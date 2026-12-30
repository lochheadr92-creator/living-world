// Reads the study folder and applies protocol/PROTOCOL.md. node analyze.js <labFolder>
// Writes analysis/per_seed.json, per_seed.csv, summary.json and manifest.json.
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const lab = process.argv[2], DAY = 2400;
const read = (f) => JSON.parse(fs.readFileSync(path.join(lab, f), 'utf8'));
const sha = (f) => crypto.createHash('sha256').update(fs.readFileSync(path.join(lab, f))).digest('hex');
const seeds = [1, 2, 3, 4, 5, 6].map((i) => 'pf-r1-s' + i), arms = ['A', 'B', 'C'];
const sum = (a) => a.reduce((x, y) => x + y, 0), mean = (a) => (a.length ? sum(a) / a.length : null);
const add = (into, from) => { for (const [k, v] of Object.entries(from || {})) into[k] = (into[k] || 0) + v; return into; };
const PERIODS = ['early', 'late'];

// deaths after day 30, from the graves in the saved world
function deathsIn(f) {
  const s = read(f), graves = s.graves || (s.world && s.world.graves);
  if (!Array.isArray(graves)) throw new Error('no graves list in ' + f);
  return graves.filter((g) => g.died >= 30 * DAY).length;
}

const rows = [], manifest = { built: new Date().toISOString(), checkpoints: [], runs: [] }, detail = {};
for (const seed of seeds) {
  const ck = read(`checkpoints/${seed}.checkpoint.json`), map = read(`checkpoints/${seed}.map.json`);
  manifest.checkpoints.push({ seed, day: ck.day, rulesVersion: ck.rulesVersion, switches: ck.switches, replay: ck.replay,
    saveSha256: sha(`checkpoints/${seed}.save.json`), bytes: ck.bytes, seconds: ck.seconds, path: `checkpoints/${seed}.save.json`,
    command: `node protocol/run.cjs checkpoint ${seed} checkpoints`, mapPath: `checkpoints/${seed}.map.json`, map: map.summary });
  const cohort = ck.census.filter((p) => p.adult).map((p) => p.id);
  for (const arm of arms) {
    const file = `runs/${seed}-${arm}.json`;
    if (!fs.existsSync(path.join(lab, file))) { manifest.runs.push({ seed, arm, status: 'missing' }); continue; }
    const r = read(file);
    const events = fs.readFileSync(path.join(lab, `runs/${seed}-${arm}.events.jsonl`), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
    const valid = r.endDay === 90 && r.checkpointHash === sha(`checkpoints/${seed}.save.json`) && r.replay && r.roundtrip && r.conservation;
    manifest.runs.push({ seed, arm, status: valid ? 'valid' : 'INVALID', endDay: r.endDay, rulesVersion: r.rulesVersion, switches: r.switches,
      checkpointSha256: r.checkpointHash, finalSaveHash: r.hash, resultSha256: sha(file), path: file, seconds: Math.round(r.seconds), bytes: r.bytes,
      command: `node protocol/run.cjs arm ${seed} ${arm} runs` });
    const all = Object.entries(r.people).map(([id, p]) => ({ id: +id, ...p }));
    const of = new Map(all.map((p) => [p.id, p]));
    const persistent = (p) => PERIODS.every((k) => p[k].startDays.length >= 2 && p[k].done >= 1);
    const earlier = (p) => PERIODS.every((k) => p[k].done >= 2);
    const inCohort = all.filter((p) => cohort.includes(p.id)), newer = all.filter((p) => !cohort.includes(p.id));
    const t = { starts: 0, done: 0, samples: 0, awake: 0, walk: 0, make: 0, makeWalk: 0, fetchTime: 0, fetchWalk: 0, free: 0, severe: 0, essential: 0, offered: 0, offeredFetch: 0, wanting: 0, decisions: 0 };
    const fetch = {}, ends = {}, blocked = {};
    for (const p of all) for (const k of PERIODS) {
      const s = p[k];
      for (const key of Object.keys(t)) t[key] += s[key];
      add(fetch, s.fetch); add(ends, s.ends);
      for (const [why, days] of Object.entries(s.blocked)) blocked[why] = (blocked[why] || 0) + days.length;
    }
    const lockIn = all.filter((p) => p.late.awake > 240 && (p.late.make + p.late.fetchTime) / p.late.awake > 0.25).length;
    const cos = (a, b) => { let x = 0, na = 0, nb = 0; for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) { const u = a[k] || 0, v = b[k] || 0; x += u * v; na += u * u; nb += v * v; } return na && nb ? x / Math.sqrt(na * nb) : 0; };
    const stable = inCohort.filter((p) => p.early.samples && p.late.samples);
    const share = (m) => { const n = sum(Object.values(m)); return Object.fromEntries(Object.entries(m).map(([k, v]) => [k, v / n])); };
    const E = stable.map((p) => share(p.early.mix)), L = stable.map((p) => share(p.late.mix));
    const self = mean(stable.map((_, i) => cos(E[i], L[i])));
    const peers = mean(stable.map((_, i) => mean(stable.map((__, j) => (i === j ? null : cos(E[i], L[j]))).filter((x) => x !== null))));
    const promises = r.promises.filter((c) => c.made >= 30 * DAY), ps = {};
    for (const c of promises) ps[c.status] = (ps[c.status] || 0) + 1;
    const ended = promises.filter((c) => c.status !== 'active').length;
    const endIds = new Set(r.census.map((p) => p.id));
    const paired = map.pairs.flatMap((p) => [p.a, p.b]);
    const differs = sum(paired.map((id) => (of.get(id) ? sum(PERIODS.map((k) => of.get(id)[k].differs)) : 0)));
    const pairedDecisions = sum(paired.map((id) => (of.get(id) ? sum(PERIODS.map((k) => of.get(id)[k].decisions)) : 0)));
    const gap = (snap) => { const v = new Map(snap.rows.map((x) => [x[0], x[1]])); const d = map.pairs.filter((p) => v.has(p.a) && v.has(p.b)); return { pairsAlive: d.length, opposed: d.filter((p) => (v.get(p.a) > 0) !== (v.get(p.b) > 0)).length, meanGap: mean(d.map((p) => Math.abs(v.get(p.a) - v.get(p.b)))) }; };
    rows.push({ seed, arm, valid, cohort: cohort.length,
      persistent: inCohort.filter(persistent).length, persistentNew: newer.filter(persistent).length,
      earlierDef: inCohort.filter(earlier).length,
      anyMaker: inCohort.filter((p) => PERIODS.some((k) => p[k].starts)).length,
      starts: t.starts, done: t.done,
      fetchStarts: fetch.start || 0, fetchObtained: fetch.obtained || 0, fetchUsed: fetch.used || 0, fetchUnits: fetch.units || 0,
      fetchAbandoned: sum(Object.entries(fetch).filter(([k]) => k.startsWith('abandoned')).map((x) => x[1])),
      fetchReleased: sum(Object.entries(fetch).filter(([k]) => k.startsWith('released')).map((x) => x[1])),
      dislikerFetches: events.filter((e) => e.e === 'fetch-start' && e.woodTaste !== null && e.woodTaste < 0).length,
      walkShare: t.walk / t.samples, makeShare: t.make / t.samples, fetchShare: t.fetchTime / t.samples, makeWalkShare: t.makeWalk / t.samples, fetchWalkShare: t.fetchWalk / t.samples,
      severeShare: t.severe / t.samples, essentialShare: t.essential / t.samples, freeShare: t.free / t.samples,
      noFreeTime: inCohort.filter((p) => PERIODS.every((k) => !p[k].free)).length,
      offered: t.offered, offeredFetch: t.offeredFetch, wanting: t.wanting, decisions: t.decisions,
      promises: promises.length, broken: ps.broken || 0, failed: ps.failed || 0, expired: ps.expired || 0, done_promises: ps.done || 0,
      badPromiseShare: ended ? ((ps.broken || 0) + (ps.failed || 0)) / ended : 0,
      gone: ck.census.filter((p) => !endIds.has(p.id)).length, gainedPeople: r.census.filter((p) => !ck.census.some((q) => q.id === p.id)).length, people: r.census.length,
      deaths: deathsIn(`runs/${seed}-${arm}.save.json`),
      conservationFailures: sum(Object.values(r.world).map((x) => x.conservationFailures)), lockIn, selfSimilar: self, peerSimilar: peers,
      pairedShare: paired.length / cohort.length, differsShare: pairedDecisions ? differs / pairedDecisions : 0,
      seconds: Math.round(r.seconds), bytes: r.bytes });
    const dislikers = new Set(events.filter((e) => e.e === 'fetch-start').map((e) => e.id));
    const trace = () => {
      const used = events.find((e) => e.e === 'fetch-used');
      return used ? events.filter((e) => e.id === used.id && e.t <= used.t && e.t >= used.t - 2 * DAY) : null;
    };
    detail[seed + '-' + arm] = { fetch, ends, blocked, promises: ps, fetchers: dislikers.size, trace: trace(),
      convergence: { day30: r.pulls.length ? gap(r.pulls[0]) : null, day90: r.pulls.length ? gap(r.pulls[r.pulls.length - 1]) : null },
      followed: Object.fromEntries(Object.entries(r.followed).map(([id, days]) => { const m = {}; for (const d of Object.values(days)) add(m, d); return [id, { name: of.get(+id)?.name, makingDays: of.get(+id) ? PERIODS.map((k) => of.get(+id)[k].startDays.length) : null, mix: m }]; })) };
  }
}

const by = (seed, arm) => rows.find((r) => r.seed === seed && r.arm === arm && r.valid);
const complete = seeds.every((s) => arms.every((a) => by(s, a)));
function paired(a, b, key) {
  const d = seeds.filter((s) => by(s, a) && by(s, b)).map((s) => by(s, a)[key] - by(s, b)[key]);
  const m = mean(d), sd = d.length > 1 ? Math.sqrt(sum(d.map((x) => (x - m) ** 2)) / (d.length - 1)) : null;
  const half = sd === null ? null : (2.571 * sd) / Math.sqrt(d.length);
  return { diffs: d, mean: m, sd, low: half === null ? null : m - half, high: half === null ? null : m + half, above: d.filter((x) => x > 0).length, below: d.filter((x) => x < 0).length, n: d.length };
}
const keys = ['persistent', 'earlierDef', 'anyMaker', 'starts', 'done', 'walkShare', 'makeShare', 'severeShare', 'essentialShare', 'freeShare', 'badPromiseShare', 'gone', 'people'];
const summary = { complete, validRuns: rows.filter((r) => r.valid).length, BminusA: Object.fromEntries(keys.map((k) => [k, paired('B', 'A', k)])), BminusC: Object.fromEntries(keys.map((k) => [k, paired('B', 'C', k)])) };
if (complete) {
  const ba = summary.BminusA.persistent;
  const benefit = ba.above === 6 && ba.mean >= 1 ? 'shown' : ba.mean <= 0 ? 'not shown' : 'inconclusive';
  const informative = seeds.filter((s) => by(s, 'C').pairedShare >= 0.5 && by(s, 'C').differsShare >= 0.1);
  const cd = informative.map((s) => by(s, 'B').persistent - by(s, 'C').persistent);
  const specificity = informative.length < 5 ? 'uninformative' : cd.every((x) => x > 0) && mean(cd) >= 1 ? 'shown' : mean(cd) <= 0 ? 'not shown' : 'inconclusive';
  const villages = seeds.map((s) => by(s, 'B').persistent);
  const visibility = villages.filter((v) => v >= 4).length >= 5 ? 'visible' : 'not visible';
  const rel = (key) => mean(seeds.map((s) => by(s, 'B')[key])) / mean(seeds.map((s) => by(s, 'A')[key])) - 1;
  const bp = summary.BminusA.badPromiseShare;
  const harms = {
    conservation: rows.some((r) => r.conservationFailures > 0),
    deathsOrDepartures: summary.BminusA.gone.mean > 2,
    brokenOrFailed: bp.mean > 0.03 && bp.above >= 5,
    severeNeed: rel('severeShare') > 0.1,
    essentialWork: rel('essentialShare') < -0.05,
    walking: rel('walkShare') > 0.1,
    lockIn: seeds.some((s) => by(s, 'B').lockIn > 0),
  };
  summary.verdicts = { benefit, specificity, informativeVillages: informative.length, visibility, persistentPerVillageB: villages, harms, harm: Object.values(harms).some(Boolean), relative: { severe: rel('severeShare'), essential: rel('essentialShare'), walk: rel('walkShare') } };
}
fs.mkdirSync(path.join(lab, 'analysis'), { recursive: true });
const write = (f, v) => fs.writeFileSync(path.join(lab, f), typeof v === 'string' ? v : JSON.stringify(v, null, 1));
write('analysis/per_seed.json', rows);
if (rows.length) write('analysis/per_seed.csv', [Object.keys(rows[0]).join(','), ...rows.map((r) => Object.values(r).join(','))].join('\n') + '\n');
write('analysis/detail.json', detail);
write('analysis/summary.json', summary);
write('manifest.json', manifest);
console.log(JSON.stringify({ complete, validRuns: summary.validRuns, verdicts: summary.verdicts || null }));
