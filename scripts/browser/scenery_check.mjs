// Scenery pass on the real page (presentation only, see docs/SCENERY.md). One headless Chrome run, three jobs:
//  1. Captures: JPEG screenshots at three zoom levels (widest 0.55, middle 1.3, closest 2.3), by day and by night, for two seeds, plus one
//     home at close zoom (the page UI hidden).
//  2. Frame cost: the renderer's own frame time (Renderer.lastFrameMs, CPU submission, not GPU completion) at the Large profile (160x160,
//     100 founders), paused, at three zooms, by day and by night, with the scenery flags on and off alternated, so the run to run spread
//     is measured next to the on/off difference.
//  3. The simulation check: a world stepped while it is drawn every tick ends on the same hash and the same save as the same world
//     stepped with no renderer at all, and so does its continuation after a save and load, for both seeds.
// The flags: src/render/scenery_flags.ts (from Phase 1) exports a mutable SCENERY_FLAGS object. The page-side switch sets every key of
// it. Before Phase 1 the module does not exist, the switch has nothing to flip, and "on" and "off" are the same code: that run is the
// noise floor. Nothing here is a viewer control, and nothing in the production UI reads a flag from the page.
// Usage: node scripts/browser/scenery_check.mjs [url] [label] [mode] [outRoot]   (start the dev server first: npx vite)
//   label   output folder under outRoot (default phase-0), refused if it already exists
//   mode    full (default) | captures | perf | isolation
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { launch } from './cdp.mjs';

const [url = 'http://127.0.0.1:5273/', label = 'phase-0', mode = 'full', root = 'viewer_evidence/scenery-20261217'] = process.argv.slice(2);
const doCaptures = mode === 'full' || mode === 'captures';
const doPerf = mode === 'full' || mode === 'perf';
const doIsolation = mode === 'full' || mode === 'isolation';
const dir = resolve(root, label);
if (existsSync(dir)) throw new Error('Refusing to overwrite: ' + dir);
mkdirSync(dir, { recursive: true });
const SEEDS = ['scenery-a', 'scenery-b'];
// summer of the first year (spring is days 0-3 of a 12-day year): midday and the middle of the night
const MOMENTS = [
  { name: 'day', tick: 3 * 2400 + 480 },
  { name: 'night', tick: 3 * 2400 + 1440 },
];
const ZOOMS = [['far', 0.55], ['mid', 1.3], ['close', 2.3]];

const INSTALL = `(async () => {
  if (window.__sc) return true;
  const { currentWorldSettings } = await import('/src/sim/profiles.ts');
  const { hashWorld } = await import('/src/sim/world.ts');
  const { serializeWorld, deserializeWorld } = await import('/src/app/save.ts');
  const { Game } = await import('/src/app/game.ts');
  let flagObj = null;
  try { const m = await import('/src/render/scenery_flags.ts'); flagObj = m.SCENERY_FLAGS ?? null; } catch { flagObj = null; }
  const g = window.__game, r = window.__renderer;
  const frames = (n) => new Promise((res) => { let k = 0; const f = () => (++k >= n ? res() : requestAnimationFrame(f)); requestAnimationFrame(f); });
  const stats = (v) => {
    const s = [...v].sort((a, b) => a - b);
    const at = (q) => s[Math.min(s.length - 1, Math.floor(s.length * q))] ?? 0;
    return { n: s.length, median: +at(0.5).toFixed(3), p95: +at(0.95).toFixed(3), max: +(s.at(-1) ?? 0).toFixed(3), mean: +(s.reduce((a, b) => a + b, 0) / Math.max(1, s.length)).toFixed(3) };
  };
  // flip every scenery flag; returns the flag names found (empty before Phase 1)
  const flags = (on) => { if (!flagObj) return []; for (const k of Object.keys(flagObj)) flagObj[k] = !!on; return Object.keys(flagObj); };
  const look = async (x, y, zoom) => {
    g.fly = null; g.following = false; g.selectedId = 0;
    g.camera.x = (x - y) * 32; g.camera.y = (x + y) * 16 + 10; g.camera.zoom = zoom;
    await frames(24);
  };
  const sample = async (ms) => {
    const v = []; const t0 = performance.now();
    await new Promise((res) => { const f = () => { v.push(r.lastFrameMs); if (performance.now() - t0 < ms) requestAnimationFrame(f); else res(); }; requestAnimationFrame(f); });
    return { frame: stats(v.slice(3)), particles: r.fx.parts.length, drawables: r.drawnCount };
  };
  const conditions = () => {
    const w = g.world, counts = {};
    for (const b of w.buildings) counts[b.type] = (counts[b.type] || 0) + 1;
    return { tick: w.tick, light: +w.light.toFixed(3), weather: { kind: w.weather.kind, rain: +w.weather.rain.toFixed(2), wind: +w.weather.wind.toFixed(2), temp: +w.weather.temp.toFixed(1) },
      people: w.persons.filter((p) => p.alive).length, animals: w.animals.length, size: w.W + 'x' + w.H, buildings: counts };
  };
  // a home near the first camp, the camp, and a paddock if there is one
  const targets = () => {
    const w = g.world, c = w.camp;
    const homes = w.buildings.filter((b) => (b.type === 'house' || b.type === 'hut' || b.type === 'lean_to'));
    homes.sort((a, b) => Math.hypot(a.x - c.x, a.y - c.y) - Math.hypot(b.x - c.x, b.y - c.y));
    const home = homes[0] ?? null, pad = w.buildings.find((b) => b.type === 'paddock');
    return { camp: { x: c.x, y: c.y }, home: home ? { x: home.x + home.w / 2, y: home.y + home.h / 2, type: home.type } : null, paddock: pad ? { x: pad.x + pad.w / 2, y: pad.y + pad.h / 2 } : null };
  };
  const start = (profile, seed) => {
    const fresh = new Game(currentWorldSettings(profile, seed, { immigration: false }));
    g.setPlaying(false); g.setSpeed(1);
    g.restoreWorld(fresh.world, fresh.settings);
    return conditions();
  };
  const advanceTo = (tick) => { const t0 = performance.now(); g.setPlaying(false); g.advanceTicks(Math.max(0, tick - g.world.tick)); return { ...conditions(), advanceMs: Math.round(performance.now() - t0) }; };
  const ui = (show) => { const el = document.getElementById('ui'); if (el) el.style.display = show ? '' : 'none'; };
  // the world drawn every tick against the same world never drawn: hash and save after n ticks, then after a save, load and m more
  const isolation = async (seed, n, m) => {
    const S = currentWorldSettings('normal', seed, { immigration: false });
    const plain = new Game(S), shown = new Game(S);
    const startSame = hashWorld(plain.world) === hashWorld(shown.world);
    g.setPlaying(false);
    g.restoreWorld(shown.world, shown.settings);
    const c = g.world.camp;
    g.camera.x = (c.x - c.y) * 32; g.camera.y = (c.x + c.y) * 16; g.camera.zoom = 2.3;
    const t0 = performance.now();
    for (let i = 0; i < n; i++) { g.advanceTicks(1); r.frame(1 / 60); }
    plain.advanceTicks(n);
    const a = hashWorld(g.world), b = hashWorld(plain.world);
    const sa = serializeWorld(g.world), sb = serializeWorld(plain.world);
    g.restoreWorld(deserializeWorld(sa), shown.settings);
    for (let i = 0; i < m; i++) { g.advanceTicks(1); r.frame(1 / 60); }
    const pg = new Game(S);
    pg.restoreWorld(deserializeWorld(sb), plain.settings);
    pg.advanceTicks(m);
    const ca = hashWorld(g.world), cb = hashWorld(pg.world);
    return { seed, ticksDrawn: n, continuedAfterLoad: m, startSame, hashDrawn: a, hashPlain: b, sameHash: a === b, sameSave: sa === sb, saveChars: sa.length,
      continuedHashDrawn: ca, continuedHashPlain: cb, sameAfterLoad: ca === cb, sameSaveAfterLoad: serializeWorld(g.world) === serializeWorld(pg.world), ms: Math.round(performance.now() - t0) };
  };
  window.__sc = { flags, look, sample, conditions, targets, start, advanceTo, ui, isolation };
  return true;
})()`;

const browser = await launch({ port: 9388, width: 1440, height: 900 });
const report = { generatedAt: new Date().toISOString(), url, label, mode, seeds: SEEDS, viewport: { width: 1440, height: 900, dpr: 1 }, captures: [], perf: [] };
const page = (expr) => browser.evaluate(expr);
const shot = async (name, extra) => {
  const r = await browser.send('Page.captureScreenshot', { format: 'jpeg', quality: 82 });
  writeFileSync(join(dir, name + '.jpg'), Buffer.from(r.data, 'base64'));
  report.captures.push({ file: name + '.jpg', ...extra });
};
try {
  await browser.send('Page.navigate', { url });
  for (let i = 0; i < 150 && !(await page('!!(window.__game && window.__renderer)')); i++) await browser.sleep(100);
  report.browser = await page('navigator.userAgent');
  await page(INSTALL);
  await page('window.__sc.ui(false)');
  report.flagNames = await page('window.__sc.flags(true)');
  report.flagsPresent = report.flagNames.length > 0;
  if (doCaptures) {
    for (const seed of SEEDS) {
      await page(`window.__sc.start('normal', ${JSON.stringify(seed)})`);
      for (const m of MOMENTS) {
        const cond = await page(`window.__sc.advanceTo(${m.tick})`);
        const where = await page('window.__sc.targets()');
        report.captures.push({ seed, moment: m.name, conditions: cond, targets: where });
        for (const [zn, zoom] of ZOOMS) {
          await page(`window.__sc.look(${where.camp.x}, ${where.camp.y}, ${zoom})`);
          await shot(`${seed}-${m.name}-camp-${zn}`, { seed, moment: m.name, view: 'camp-' + zn, zoom });
        }
        if (where.home) {
          await page(`window.__sc.look(${where.home.x}, ${where.home.y}, 2.4)`);
          await shot(`${seed}-${m.name}-home`, { seed, moment: m.name, view: 'home', zoom: 2.4, home: where.home.type });
        }
      }
    }
  }
  if (doPerf) {
    // Large profile, seed one. Paused, so every run draws the same state. On and off alternated three times each.
    const seed = SEEDS[0];
    report.perfStart = await page(`window.__sc.start('large', ${JSON.stringify(seed)})`);
    for (const m of MOMENTS) {
      const cond = await page(`window.__sc.advanceTo(${m.tick})`);
      const where = await page('window.__sc.targets()');
      for (const [zn, zoom] of ZOOMS) {
        await page(`window.__sc.look(${where.camp.x}, ${where.camp.y}, ${zoom})`);
        const row = { moment: m.name, view: zn, zoom, people: cond.people, size: cond.size };
        for (const on of [true, false, true, false, true, false]) {
          await page(`window.__sc.flags(${on})`);
          const s = await page('(async () => { await new Promise((r) => setTimeout(r, 200)); return window.__sc.sample(2000); })()');
          (row[on ? 'on' : 'off'] ??= []).push(s);
        }
        await page('window.__sc.flags(true)');
        report.perf.push(row);
      }
    }
  }
  if (doIsolation) {
    report.isolation = [];
    for (const seed of SEEDS) report.isolation.push(await page(`window.__sc.isolation(${JSON.stringify(seed)}, 600, 300)`));
  }
  writeFileSync(join(dir, 'results.json'), JSON.stringify(report, null, 2));
  const med = (a) => a.map((s) => s.frame.median);
  const spread = (a) => { const v = med(a); return +(Math.max(...v) - Math.min(...v)).toFixed(3); };
  const mean = (a) => +(med(a).reduce((x, y) => x + y, 0) / a.length).toFixed(3);
  const brief = {
    flagsPresent: report.flagsPresent, flagNames: report.flagNames, captures: report.captures.filter((c) => c.file).length,
    perf: report.perf.map((p) => ({ moment: p.moment, view: p.view, onMedians: med(p.on), offMedians: med(p.off), onMean: mean(p.on), offMean: mean(p.off), onSpread: spread(p.on), offSpread: spread(p.off) })),
    isolation: (report.isolation ?? []).map((i) => ({ seed: i.seed, startSame: i.startSame, sameHash: i.sameHash, sameSave: i.sameSave, sameAfterLoad: i.sameAfterLoad, sameSaveAfterLoad: i.sameSaveAfterLoad })),
  };
  console.log(JSON.stringify(brief, null, 1));
} finally {
  await browser.close();
}
