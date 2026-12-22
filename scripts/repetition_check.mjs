// Stage One repetition observations. node scripts/repetition_check.mjs <root> <base> <stage> <days> [branches]
import fs from 'node:fs';
const [root, base, stage, daysArg = '36', branches = 'control,nudge1,nudge2'] = process.argv.slice(2);
const DAYS = Number(daysArg), SEEDS = ['meadow', 'river', 'forest'], BR = branches.split(',');
const add = (t, o) => { for (const [k, v] of Object.entries(o || {})) if (typeof v === 'number') t[k] = (t[k] || 0) + v; };
function load(dir) {
  const starts = {}, prefTo = {}, fails = {}, M = {};
  for (let d = 1; d <= DAYS; d++) {
    const j = JSON.parse(fs.readFileSync(`${dir}/${d}.json`));
    for (const [id, s] of Object.entries(j.areaStarts || {})) add(starts[id] ??= {}, s);
    for (const [id, s] of Object.entries(j.prefTo || {})) add(prefTo[id] ??= {}, s);
    for (const [id, s] of Object.entries(j.fails || {})) add(fails[id] ??= {}, s);
    add(M, j.moments);
  }
  return { starts, prefTo, fails, M };
}
const top = s => { const t = Object.values(s).reduce((a, b) => a + b, 0); const e = Object.entries(s).filter(([k]) => k !== 'none').sort((a, b) => b[1] - a[1])[0]; return e ? { area: e[0], share: e[1] / t, tot: t } : null; };
const out = [];
let signals = 0, underCritical = 0;
for (const seed of SEEDS) for (const b of BR) {
  const B = load(`${root}/${base}/${seed}-${b}`), S = load(`${root}/${stage}/${seed}-${b}`);
  underCritical += Object.entries(S.M).filter(([k]) => k.startsWith('pref_changed survival_critical')).reduce((a, [, v]) => a + v, 0);
  const baseCount = Object.values(B.starts).filter(s => { const t = top(s); return t && t.tot >= 10 && t.share > 0.6; }).length;
  const rows = [];
  for (const [id, s] of Object.entries(S.starts)) {
    const t = top(s);
    if (!t || t.tot < 10 || t.share <= 0.6) continue;
    const pref = S.prefTo[id]?.[t.area] ?? 0, prefShare = pref / (s[t.area] || 1);
    const f = S.fails[id] ?? {}, done = Object.entries(f).filter(([k]) => k.startsWith(t.area + ' ')).reduce((a, [, v]) => a + v, 0), failed = f[t.area + ' failed'] ?? 0;
    const bt = B.starts[id] ? top(B.starts[id]) : null;
    const sameAtBase = !!bt && bt.area === t.area && bt.share > 0.6;
    const investigate = !sameAtBase && prefShare >= 0.25 && done > 0 && failed / done >= 0.5;
    if (investigate) signals++;
    const cls = investigate ? 'INVESTIGATE repetition' : sameAtBase || prefShare < 0.1 ? 'specialist' : 'preference-led specialist';
    rows.push(`${id} ${t.area} ${Math.round(t.share * 100)}% of ${t.tot} · preference-changed ${pref} (${Math.round(prefShare * 100)}%) · failed ${failed}/${done} · baseline ${bt ? bt.area + ' ' + Math.round(bt.share * 100) + '%' : 'not present'} -> ${cls}`);
  }
  out.push(`## ${seed} ${b} · over 60% in ${stage} (${rows.length}), in ${base} (${baseCount})`, ...rows.map(r => '- ' + r), '');
}
out.push(`Repetition signals · ${signals}. Inspect the person's alternatives, interruptions and results.`,
  `Critical preference contract · ${underCritical ? 'FAIL' : 'PASS'} (${underCritical} choices changed by preference under a critical need)`);
fs.writeFileSync(`${root}/repetition_check.md`, out.join('\n') + '\n');
console.log(out.join('\n'));
