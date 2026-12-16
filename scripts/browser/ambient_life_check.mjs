// Ambient life on the real page (presentation only, see docs/AMBIENT_LIFE.md). Three things, all in one headless Chrome run:
//  1. Frame cost: the renderer's own frame time (Renderer.lastFrameMs, CPU submission, not GPU completion) with the ambient
//     presentation on and switched off in the page, paused and playing, at close, normal and far zoom, by day and at night.
//  2. Captures: JPEG screenshots of the camp, a shore, a wood and a home at several zooms and times of day (the page UI hidden).
//  3. The simulation check: a world stepped while it is drawn every tick ends on the same hash and the same save as the same world
//     stepped with no renderer at all, and so does its continuation after a save and load. Same seed, same arrangement on a revisit.
// Usage: node scripts/browser/ambient_life_check.mjs [url] [outDir] [label] [mode]   (start the dev server first: npx vite)
// mode `full` (the default) does everything; `captures` takes the pictures only (no timing, pan, revisit or simulation check), for a quick
// look; `weather` skips the four fixed moments and times the broken-cloud day, the rain and a misty dawn alone (pictures and frame cost);
// `mist` does the misty dawn only.
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { launch } from './cdp.mjs';

const [url = 'http://127.0.0.1:5273/', out = 'viewer_evidence/ambient-life-20261216', label = 'run', mode = 'full'] = process.argv.slice(2);
const full = mode === 'full';
const timed = mode === 'full' || mode === 'weather' || mode === 'mist';
const dir = resolve(out, label);
if (existsSync(dir)) throw new Error('Refusing to overwrite: ' + dir);
mkdirSync(dir, { recursive: true });
const SEED = 'ambient-check';
// summer of the first year (spring is days 0-3 of a 12-day year): midday, dusk, night and the next dawn
const PHASES = [
  { name: 'midday', tick: 3 * 2400 + 480 },
  { name: 'dusk', tick: 3 * 2400 + 1162 },
  { name: 'night', tick: 3 * 2400 + 1440 },
  { name: 'dawn', tick: 4 * 2400 + 2237 - 2400 },
];

// Page-side helpers, installed once. Private renderer fields are ordinary properties at run time; the ambient switch shadows
// their prototype methods with no-ops and deletes the shadows to switch back, so nothing in the page's code is edited.
const INSTALL = `(async () => {
  if (window.__alc) return true;
  const { currentWorldSettings } = await import('/src/sim/profiles.ts');
  const { hashWorld } = await import('/src/sim/world.ts');
  const { serializeWorld, deserializeWorld } = await import('/src/app/save.ts');
  const { Game } = await import('/src/app/game.ts');
  const { T } = await import('/src/sim/types.ts');
  const g = window.__game, r = window.__renderer;
  const frames = (n) => new Promise((res) => { let k = 0; const f = () => (++k >= n ? res() : requestAnimationFrame(f)); requestAnimationFrame(f); });
  const stats = (v) => {
    const s = [...v].sort((a, b) => a - b);
    const at = (q) => s[Math.min(s.length - 1, Math.floor(s.length * q))] ?? 0;
    return { n: s.length, median: +at(0.5).toFixed(3), p95: +at(0.95).toFixed(3), max: +(s.at(-1) ?? 0).toFixed(3), mean: +(s.reduce((a, b) => a + b, 0) / Math.max(1, s.length)).toFixed(3) };
  };
  // every ambient hook either build has (the 16 December 2026 build before this upgrade had Critters; after it, lights and atmosphere)
  const hooks = () => [
    [r.life, 'update', function () { this.visible.length = 0; if (this.lights) this.lights.length = 0; }],
    [r.life, 'drawLights', function () {}],
    [r.life && r.life.ground, 'draw', function () {}],
    [r.life && r.life.ground, 'drawRockMoss', function () {}],
    [r.critters, 'draw', function () {}],
    [r.atmosphere, 'drawMist', function () {}],
    [r.atmosphere, 'drawCloudShade', function () {}],
    [r.terrain, 'addRipples', function () {}],
  ].filter(([o, m]) => o && typeof o[m] === 'function');
  const ambient = (on) => { for (const [o, m, f] of hooks()) { if (on) delete o[m]; else o[m] = f; } return hooks().map(([, m]) => m); };
  const look = async (x, y, zoom) => {
    g.fly = null; g.following = false; g.selectedId = 0;
    g.camera.x = (x - y) * 32; g.camera.y = (x + y) * 16 + 10; g.camera.zoom = zoom;
    await frames(24);
    return { zoom: g.camera.zoom };
  };
  const sample = async (ms) => {
    const v = []; const t0 = performance.now();
    await new Promise((res) => { const f = () => { v.push(r.lastFrameMs); if (performance.now() - t0 < ms) requestAnimationFrame(f); else res(); }; requestAnimationFrame(f); });
    return { frame: stats(v.slice(3)), creaturesDrawn: r.life ? r.life.visible.length : 0, blocksHeld: r.life ? r.life.count : 0, particles: r.fx.parts.length, drawables: r.drawnCount };
  };
  const conditions = () => {
    const w = g.world;
    const counts = {};
    for (const b of w.buildings) counts[b.type] = (counts[b.type] || 0) + 1;
    return { tick: w.tick, light: +w.light.toFixed(3), weather: { kind: w.weather.kind, rain: +w.weather.rain.toFixed(2), cloud: +w.weather.cloud.toFixed(2), wind: +w.weather.wind.toFixed(2), temp: +w.weather.temp.toFixed(1) }, people: w.persons.filter((p) => p.alive).length, animals: w.animals.length, buildings: counts };
  };
  // places worth looking at, found from the world itself: the camp, the nearest shore, a wood edge, a home, a paddock
  const targets = () => {
    const w = g.world, W = w.W, H = w.H, c = w.camp;
    let shore = null, wood = null, sd = 1e9, wd = 1e9;
    for (let y = 2; y < H - 2; y++) for (let x = 2; x < W - 2; x++) {
      const i = y * W + x, d = Math.hypot(x - c.x, y - c.y);
      if (w.waterDist[i] === 1 && (w.terrain[i] === T.GRASS || w.terrain[i] === T.SAND) && d < sd) { sd = d; shore = { x: x + 0.5, y: y + 0.5 }; }
      if (d > 6 && d < wd) {
        let trees = 0;
        for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
          const id = w.occ[(y + dy) * W + x + dx], e = id ? w.byId.get(id) : null;
          if (e && e.ent === 'source' && e.type === 'tree' && e.growth >= 0.55) trees++;
        }
        if (trees >= 5) { wd = d; wood = { x: x + 0.5, y: y + 0.5 }; }
      }
    }
    const home = w.buildings.find((b) => b.type === 'house') || w.buildings.find((b) => b.type === 'hut');
    const pad = w.buildings.find((b) => b.type === 'paddock');
    return {
      camp: { x: c.x, y: c.y }, shore, wood,
      home: home ? { x: home.x + home.w / 2, y: home.y + home.h / 2, type: home.type } : null,
      paddock: pad ? { x: pad.x + pad.w / 2, y: pad.y + pad.h / 2 } : null,
    };
  };
  const start = (seed) => {
    const S = currentWorldSettings('normal', seed, { immigration: false });
    const fresh = new Game(S);
    g.setPlaying(false); g.setSpeed(1);
    g.restoreWorld(fresh.world, fresh.settings);
    return conditions();
  };
  const advanceTo = (tick) => { const t0 = performance.now(); g.setPlaying(false); g.advanceTicks(Math.max(0, tick - g.world.tick)); return { ...conditions(), advanceMs: Math.round(performance.now() - t0) }; };
  const play = async (on, ms) => { g.setSpeed(1); g.setPlaying(on); await frames(4); if (ms) { const s = await sample(ms); g.setPlaying(false); return s; } return null; };
  // where every creature built for the current view lives, and what it is: the arrangement a revisit must reproduce
  const arrangement = () => {
    if (!r.life) return [];
    const out = [];
    for (const list of r.life.blocks.values()) for (const c of list) out.push([c.kind, c.variant, c.key, +c.homeX.toFixed(3), +c.homeY.toFixed(3), +c.homeZ.toFixed(2)]);
    return out.sort((a, b) => a[2] - b[2]);
  };
  const revisit = async (seed, tick, zoom) => {
    const runs = [];
    for (let k = 0; k < 2; k++) {
      start(seed); advanceTo(tick);
      const c = g.world.camp;
      await look(c.x, c.y, zoom);
      runs.push(JSON.stringify(arrangement()));
    }
    start(seed + '-other'); advanceTo(tick);
    const c2 = g.world.camp;
    await look(c2.x, c2.y, zoom);
    const other = JSON.stringify(arrangement());
    return { creatures: JSON.parse(runs[0]).length, sameOnRevisit: runs[0] === runs[1], otherSeedDiffers: other !== runs[0] };
  };
  // the world drawn every tick against the same world never drawn: hash and save after n ticks, then after a save, load and m more
  const isolation = async (seed, n, m) => {
    const S = currentWorldSettings('normal', seed, { immigration: false });
    const plain = new Game(S), shown = new Game(S);
    const startSame = hashWorld(plain.world) === hashWorld(shown.world);
    g.setPlaying(false);
    g.restoreWorld(shown.world, shown.settings);
    const c = g.world.camp;
    g.camera.x = (c.x - c.y) * 32; g.camera.y = (c.x + c.y) * 16; g.camera.zoom = 1.9;
    let most = 0, kinds = new Set();
    const t0 = performance.now();
    for (let i = 0; i < n; i++) {
      g.advanceTicks(1); r.frame(1 / 60);
      if (r.life) { most = Math.max(most, r.life.visible.length); for (const v of r.life.visible) kinds.add(v.kind); }
    }
    plain.advanceTicks(n);
    const a = hashWorld(g.world), b = hashWorld(plain.world);
    const sa = serializeWorld(g.world), sb = serializeWorld(plain.world);
    g.restoreWorld(deserializeWorld(sa), shown.settings);
    for (let i = 0; i < m; i++) { g.advanceTicks(1); r.frame(1 / 60); if (r.life) most = Math.max(most, r.life.visible.length); }
    const pg = new Game(S);
    pg.restoreWorld(deserializeWorld(sb), plain.settings);
    pg.advanceTicks(m);
    const ca = hashWorld(g.world), cb = hashWorld(pg.world);
    return { seed, ticksDrawn: n, continuedAfterLoad: m, startSame, hashDrawn: a, hashPlain: b, sameHash: a === b, sameSave: sa === sb, saveChars: sa.length,
      continuedHashDrawn: ca, continuedHashPlain: cb, sameAfterLoad: ca === cb, sameSaveAfterLoad: serializeWorld(g.world) === serializeWorld(pg.world),
      mostCreaturesDrawnInAFrame: most, kindsDrawn: [...kinds].sort(), ms: Math.round(performance.now() - t0) };
  };
  const heap = () => (performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576 * 10) / 10 : null);
  const pan = async (ms, zoom) => {
    const w = g.world;
    const h0 = heap();
    const t0 = performance.now(), v = [];
    let most = 0;
    await new Promise((res) => {
      const f = () => {
        const u = (performance.now() - t0) / ms;
        const x = 6 + (w.W - 12) * u, y = 6 + (w.H - 12) * (0.5 + 0.4 * Math.sin(u * 6.283));
        g.camera.x = (x - y) * 32; g.camera.y = (x + y) * 16; g.camera.zoom = zoom;
        v.push(r.lastFrameMs);
        if (r.life) most = Math.max(most, r.life.count);
        if (u < 1) requestAnimationFrame(f); else res();
      };
      requestAnimationFrame(f);
    });
    await frames(40);
    return { frame: stats(v.slice(3)), heapBeforeMB: h0, heapAfterMB: heap(), mostBlocksHeldCreatures: most, creaturesHeldAfter: r.life ? r.life.count : 0, particles: r.fx.parts.length };
  };
  const ui = (show) => { const el = document.getElementById('ui'); if (el) el.style.display = show ? '' : 'none'; };
  // what the ambient presentation drew in the last frame, so a capture can be matched to what it shows
  const NAMES = ['bird', 'rabbit', 'squirrel', 'frog', 'dragonfly', 'butterfly', 'midges', 'firefly', 'bee'];
  const shown = () => {
    const kinds = {};
    for (const c of (r.life ? r.life.visible : [])) kinds[NAMES[c.kind]] = (kinds[NAMES[c.kind]] || 0) + 1;
    return { kinds, fireflies: r.life && r.life.lights ? r.life.lights.length : null, cloudShadows: r.atmosphere ? r.atmosphere.lastShadows : null,
      mistPatches: r.atmosphere ? r.atmosphere.lastMist : null, blooms: r.life ? r.life.ground.lastBlooms : 0, particles: r.fx.parts.length };
  };
  // the build's own mist rule, if it has one (the build before the 16 December 2026 upgrade has none)
  let mist = null;
  try {
    const fx = await import('/src/render/effects.ts');
    const ground = await import('/src/render/ambient_ground.ts');
    if (fx.mistStrength && ground.seedOf) mist = (w) => fx.mistStrength(w, ground.seedOf(w));
  } catch { mist = null; }
  // step the world on until the weather and light match, a little at a time (never past maxTicks); returns the conditions found or null
  const seek = (kind, maxTicks) => {
    const ok = () => {
      const w = g.world, x = w.weather;
      if (kind === 'cloudy-day') return w.light > 0.85 && x.cloud > 0.35 && x.cloud < 0.75 && x.rain < 0.04;
      if (kind === 'rain') return w.light > 0.6 && x.rain > 0.3;
      if (kind === 'misty-dawn') return !!mist && mist(w) > 0.6;
      return false;
    };
    g.setPlaying(false);
    for (let n = 0; n < maxTicks && !ok(); n += 30) g.advanceTicks(30);
    return ok() ? conditions() : null;
  };
  window.__alc = { ambient, look, sample, conditions, targets, start, advanceTo, play, revisit, isolation, pan, ui, heap, shown, seek };
  return true;
})()`;

const browser = await launch({ port: 9387, width: 1440, height: 900 });
const report = { generatedAt: new Date().toISOString(), url, label, seed: SEED, viewport: { width: 1440, height: 900, dpr: 1 }, phases: [], perf: [], captures: [] };
const page = (expr) => browser.evaluate(expr);
const shot = async (name) => {
  const r = await browser.send('Page.captureScreenshot', { format: 'jpeg', quality: 82 });
  writeFileSync(join(dir, name + '.jpg'), Buffer.from(r.data, 'base64'));
  report.captures.push({ file: name + '.jpg', ...(await page('window.__alc.shown()')) });
};
try {
  await browser.send('Page.navigate', { url });
  for (let i = 0; i < 150 && !(await page('!!(window.__game && window.__renderer)')); i++) await browser.sleep(100);
  report.browser = await page('navigator.userAgent');
  await page(INSTALL);
  await page('window.__alc.ui(false)');
  report.ambientHooks = await page('window.__alc.ambient(true)');
  report.start = await page(`window.__alc.start(${JSON.stringify(SEED)})`);
  for (const phase of mode === 'weather' || mode === 'mist' ? [] : PHASES) {
    const cond = await page(`window.__alc.advanceTo(${phase.tick})`);
    const where = await page('window.__alc.targets()');
    report.phases.push({ phase: phase.name, ...cond, targets: where });
    const views = [['camp-normal', where.camp, 1.3]];
    if (phase.name === 'midday') views.push(['camp-close', where.camp, 2.3], ['camp-far', where.camp, 0.55]);
    if (where.shore) views.push(['shore', where.shore, 1.9]);
    if (where.wood) views.push(['wood', where.wood, 2.0]);
    if (where.home && phase.name !== 'dawn') views.push(['home', where.home, 2.4]);
    if (where.paddock && phase.name === 'midday') views.push(['paddock', where.paddock, 2.2]);
    for (const [name, at, zoom] of views) {
      await page(`window.__alc.look(${at.x}, ${at.y}, ${zoom})`);
      await page('window.__alc.play(true)');
      await browser.sleep(900);
      await page('window.__alc.play(false)');
      await shot(`${phase.name}-${name}`);
    }
    if (full && (phase.name === 'midday' || phase.name === 'night')) {
      for (const [name, zoom] of [['close', 2.3], ['normal', 1.3], ['far', 0.55]]) {
        await page(`window.__alc.look(${where.camp.x}, ${where.camp.y}, ${zoom})`);
        const row = { phase: phase.name, view: name, zoom };
        // paused (same state every run: the cost of drawing) then playing at speed 1 (drawing plus the wildlife clock), on and off alternated
        for (const mode of ['paused', 'playing']) {
          for (const on of [true, false, true, false]) {
            await page(`window.__alc.ambient(${on})`);
            const s = mode === 'paused'
              ? await page('(async () => { await new Promise((r) => setTimeout(r, 200)); return window.__alc.sample(2000); })()')
              : await page('window.__alc.play(true, 2000)');
            (row[`${mode}${on ? 'On' : 'Off'}`] ??= []).push(s);
          }
        }
        await page('window.__alc.ambient(true)');
        report.perf.push(row);
      }
    }
    if (full && phase.name === 'midday') {
      await page('window.__alc.ambient(true)');
      report.panMidday = await page('window.__alc.pan(10000, 1.6)');
    }
  }
  // weather the four fixed moments may not have had: a bright day under broken cloud, rain by day, and a misty dawn (searched forward from
  // where the world is: up to three days for the first two, ten for the mist, which needs a calm, dry, cool morning that is a misty one)
  report.weatherPhases = [];
  for (const kind of mode === 'mist' ? ['misty-dawn'] : ['cloudy-day', 'rain', 'misty-dawn']) {
    const cond = await page(`window.__alc.seek(${JSON.stringify(kind)}, ${kind === 'misty-dawn' ? 24000 : 7200})`);
    report.weatherPhases.push({ phase: kind, found: !!cond, ...(cond ?? {}) });
    if (!cond) continue;
    const where = await page('window.__alc.targets()');
    const views = [['camp-normal', where.camp, 1.3], ['camp-close', where.camp, 2.3]];
    if (where.shore) views.push(['shore', where.shore, 1.9]);
    for (const [name, at, zoom] of views) {
      await page(`window.__alc.look(${at.x}, ${at.y}, ${zoom})`);
      await page('window.__alc.play(true)');
      await browser.sleep(900);
      await page('window.__alc.play(false)');
      await shot(`${kind}-${name}`);
    }
    for (const [name, zoom] of timed ? [['close', 2.3], ['normal', 1.3], ['far', 0.55], ...(where.shore ? [['shore', 1.9]] : [])] : []) {
      const at = name === 'shore' ? where.shore : where.camp;
      await page(`window.__alc.look(${at.x}, ${at.y}, ${zoom})`);
      const row = { phase: kind, view: name, zoom };
      for (const on of [true, false, true, false]) {
        await page(`window.__alc.ambient(${on})`);
        const s = await page('(async () => { await new Promise((r) => setTimeout(r, 200)); return window.__alc.sample(2000); })()');
        (row[on ? 'pausedOn' : 'pausedOff'] ??= []).push(s);
      }
      await page('window.__alc.ambient(true)');
      report.perf.push(row);
    }
  }
  if (full) {
    report.revisit = await page('window.__alc.revisit("ambient-revisit", 600, 1.8)');
    report.isolation = await page('window.__alc.isolation("ambient-isolation", 600, 300)');
    report.isolationSecondSeed = await page('window.__alc.isolation("ambient-isolation-b", 400, 200)');
  }
  writeFileSync(join(dir, 'results.json'), JSON.stringify(report, null, 2));
  const brief = {
    perf: report.perf.map((p) => ({ phase: p.phase, view: p.view, pausedOn: p.pausedOn.map((s) => s.frame.median), pausedOff: p.pausedOff.map((s) => s.frame.median), playingOn: (p.playingOn ?? []).map((s) => s.frame.median), playingOff: (p.playingOff ?? []).map((s) => s.frame.median), creatures: p.pausedOn.map((s) => s.creaturesDrawn) })),
    weather: report.weatherPhases.map((w) => ({ phase: w.phase, found: w.found, tick: w.tick, light: w.light, weather: w.weather })),
    pan: report.panMidday, revisit: report.revisit, isolation: report.isolation, isolationSecondSeed: report.isolationSecondSeed, captures: report.captures.length,
  };
  console.log(JSON.stringify(brief, null, 1));
} finally {
  await browser.close();
}
