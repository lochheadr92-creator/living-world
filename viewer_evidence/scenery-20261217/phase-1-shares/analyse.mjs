import { readFileSync } from 'node:fs';
const [dir, ...thr] = process.argv.slice(2);
const T = { diligence: +thr[0] || 0.62, sociability: +thr[1] || 0.62, caution: +thr[2] || 0.62, curiosity: +thr[3] || 0.62, farm: +thr[4] || 1.2 };
const rows = ['a', 'b'].flatMap((s) => { try { return JSON.parse(readFileSync(`${dir}/shares_${s}.json`, 'utf8')); } catch { return []; } });
const q = (xs, p) => { const s = [...xs].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(p * s.length))]; };
const groups = {};
for (const r of rows) (groups[`${r.seed} d${r.day}`] ??= []).push(r);
console.log('thresholds', JSON.stringify(T));
const all = rows.filter((r) => r.living > 0);
for (const k of ['diligence', 'sociability', 'caution', 'curiosity']) {
  const xs = all.filter((r) => r.traits).map((r) => r.traits[k]);
  console.log(k, 'p50', q(xs, 0.5).toFixed(3), 'p65', q(xs, 0.65).toFixed(3), 'p75', q(xs, 0.75).toFixed(3), 'p85', q(xs, 0.85).toFixed(3));
}
const fx = all.map((r) => r.farm);
console.log('farm p50', q(fx, 0.5).toFixed(3), 'p65', q(fx, 0.65).toFixed(3), 'p75', q(fx, 0.75).toFixed(3), 'p85', q(fx, 0.85).toFixed(3), 'max', Math.max(...fx).toFixed(2));
console.log('\n| seed, day | homes | lived in | broom | bench | staff | stool | spade | cairn | drawn: any prop | drawn: T1 | T2 | T3 |');
for (const [g, rs] of Object.entries(groups)) {
  const li = rs.filter((r) => r.living > 0);
  const pct = (f) => `${Math.round((100 * li.filter(f).length) / Math.max(1, li.length))}%`;
  const t = (r, k) => r.traits && r.traits[k] >= T[k];
  const drawn = (tier) => pct((r) => r.layout.some((x) => x.startsWith(tier + ':')));
  console.log(`| ${g} | ${rs.length} | ${li.length} | ${pct((r) => t(r, 'diligence'))} | ${pct((r) => t(r, 'sociability'))} | ${pct((r) => t(r, 'caution'))} | ${pct((r) => r.elder)} | ${pct((r) => r.farm >= T.farm)} | ${pct((r) => t(r, 'curiosity'))} | ${pct((r) => r.layout.length > 0)} | ${drawn(1)} | ${drawn(2)} | ${drawn(3)} |`);
}
const types = {};
for (const r of rows) { const k = `${r.type} ${r.living > 0 ? 'lived' : 'empty'}`; types[k] = (types[k] ?? 0) + 1; }
console.log('\n', JSON.stringify(types));
const kinds = {};
for (const r of all) for (const x of r.layout) { const k = x.split('@')[0].split('/')[0]; kinds[k] = (kinds[k] ?? 0) + 1; }
console.log(JSON.stringify(kinds));
