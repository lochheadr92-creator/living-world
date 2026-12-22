// Live the same world in two bundles and compare the whole saved text, the world hash and the conservation report as it goes.
// A change that should only cost less must never differ here by one byte. The first difference is named and the exit code is 1.
// Usage: node scripts/perf/twin.mjs <a.cjs> <b.cjs> <save.json | profile:seed[:rules]> <ticks> <compare every> [option ...]
//   remove=SPEC   install a lab removal (scripts/lab/lab.ts parseIntervention) in both, from the first tick
//   reload=N      every N ticks the second world is saved and loaded, the first lives on: loading may not change a life either
//   outside=N     every Nth person is driven by an external controller that always takes the second thing on offer (the AI inhabitant's way in)
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const [fa, fb, start, ticks, every, ...rest] = process.argv.slice(2);
const opt = Object.fromEntries(rest.map((s) => [s.slice(0, s.indexOf('=')), s.slice(s.indexOf('=') + 1)]));
const load = createRequire(import.meta.url), sims = [load(resolve(fa)), load(resolve(fb))];
let taken = 0;
const notes = [], worlds = sims.map((m) => {
  const change = opt.remove && m.parseIntervention(opt.remove);
  if (change) change.install?.();
  if (opt.outside) m.setExternalController({
    controls: (_w, p) => p.id % +opt.outside === 0,
    choose: (w, _p, _c, ranked) => w.tick % 3 === 0 ? { kind: 'defer' } : ranked.length > 1 ? (taken++, { kind: 'pick', key: ranked[1].key }) : { kind: 'fallback', reason: 'one thing on offer' },
  });
  const w = start.endsWith('.json') ? m.deserializeWorld(readFileSync(start, 'utf8')) : created(m);
  if (change) notes.push(change.apply?.(w) ?? change.summary);
  return w;
});
function created(m) {
  const [profile, seed, rules] = start.split(':'), s = m.currentWorldSettings(profile, seed);
  return m.createWorld(rules ? { ...s, rulesVersion: +rules } : s);
}
function first(a, b, at) {
  if (a === b) return null;
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return `${at}: ${JSON.stringify(a)} | ${JSON.stringify(b)}`.slice(0, 400);
  const ka = Object.keys(a), kb = Object.keys(b);
  if (ka.join() !== kb.join()) return `${at}: keys differ, or their order: ${ka.filter((k) => !(k in b))} | ${kb.filter((k) => !(k in a))}`;
  for (const k of ka) { const d = first(a[k], b[k], `${at}.${k}`); if (d) return d; }
  return null;
}
const alive = (w) => w.persons.filter((p) => p.alive).length, from = worlds[0].tick, people = alive(worlds[0]);
let checks = 0;
function compare() {
  const [a, b] = worlds.map((w, i) => sims[i].serializeWorld(w)), [ha, hb] = worlds.map((w, i) => sims[i].hashWorld(w)), [ca, cb] = worlds.map((w, i) => JSON.stringify(sims[i].conservationReport(w)));
  checks++;
  if (a === b && ha === hb && ca === cb) return;
  console.log('DIFFERENT', start, rest.join(' '), 'tick', worlds[0].tick, first(JSON.parse(a), JSON.parse(b), 'world') ?? (ha === hb ? 'conservation' : 'hash'));
  process.exit(1);
}
compare();
for (let i = 1; i <= +ticks; i++) {
  worlds.forEach((w, k) => sims[k].stepWorld(w));
  if (opt.reload && i % +opt.reload === 0) worlds[1] = sims[1].deserializeWorld(sims[1].serializeWorld(worlds[1]));
  if (i % +every === 0 || i === +ticks) compare();
}
console.log('SAME', start, rest.join(' '), `ticks ${from} to ${worlds[0].tick}, people ${people} to ${alive(worlds[0])}, ${checks} comparisons, hash ${sims[1].hashWorld(worlds[1])}` + (notes.length ? `, ${notes[0].slice(0, 90)}` : '') + (opt.outside ? `, ${taken / 2} outside choices` : ''));
