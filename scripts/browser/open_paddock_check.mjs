// The open paddock in the real page (rules 300, src/sim/open_paddock.ts): housed farm animals standing INSIDE a paddock fence, drawn by the
// real renderer, with each animal's place written down beside the picture. STAGED: a flat all-grass world with one household, one adult and one
// paddock with four housed animals, set up as tests/open_paddock.test.ts sets it up. It shows how the open paddock is drawn and where the animals
// are; it says nothing about how often an ordinary world has a paddock or how its animals do there.
//
//   node node_modules/vite/bin/vite.js --port 5312 --strictPort        (in another shell, in the worktree you are checking)
//   node scripts/browser/open_paddock_check.mjs --url http://127.0.0.1:5312/ --out pen_evidence [--ticks 0,150,600,1200,2400] [--zoom 2]
//
// Before anything else it checks that the server serves THIS checkout (Vite's ?raw source of a few files against the file on disk, as
// animation_sheet.mjs does). Then, in the page, the world is replaced by the staged one, the game is paused, and the animals' own
// updateSheep is run one tick at a time (world.tick + 1, px/py = x/y first, as the unit test does). The renderer is called directly,
// every few ticks on the way (its animation state follows the walk) and at each tick asked for, with the camera on the paddock.
//
// Writes, under --out: pen_<tick>.png (the canvas around the paddock; <tick> = ticks since the start) and pen.json (each frame's animals:
// id, species, sex, x, y, inside the paddock footprint; the page's error count and messages). Exit status 1 if the page threw.
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { launch } from './cdp.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const { values: opt } = parseArgs({
  options: { url: { type: 'string' }, out: { type: 'string', default: 'pen_evidence' }, cdp: { type: 'string', default: '9393' }, ticks: { type: 'string', default: '0,150,600,1200,2400' }, zoom: { type: 'string', default: '2' } },
});
const fail = (msg) => { console.error('open_paddock_check: ' + msg); process.exit(2); };
if (!opt.url) fail('usage: node scripts/browser/open_paddock_check.mjs --url http://127.0.0.1:<port>/ [--out pen_evidence] [--ticks 0,150,600,1200,2400] [--zoom 2] [--cdp 9393]');
const url = new URL(opt.url).href;
const out = resolve(opt.out);
const ticks = opt.ticks.split(',').map(Number);
const zoom = Number(opt.zoom);
if (!ticks.length || ticks.some((t, i) => !Number.isInteger(t) || t < 0 || (i && t <= ticks[i - 1]))) fail('--ticks must be whole numbers, rising');
if (!(zoom > 0)) fail('--zoom must be a number above 0');

// ───────────────────────── is the server this checkout? ─────────────────────────
// The script itself exists only where it was written, which tells this checkout from a sibling with the same sources.
const IDENTITY_FILES = ['src/main.ts', 'src/render/renderer.ts', 'src/render/scenery.ts', 'src/render/building_models.ts', 'src/sim/open_paddock.ts', 'src/sim/livestock.ts', 'scripts/browser/open_paddock_check.mjs'];
const norm = (t) => t.replace(/^﻿/, '').replace(/\r\n/g, '\n');
async function servedSource(rel) {
  const res = await fetch(new URL('/' + rel + '?raw', url), { signal: AbortSignal.timeout(240000) });
  const text = await res.text();
  if (!res.ok) return { error: `HTTP ${res.status}` };
  const m = /^\s*export default ("(?:[^"\\]|\\.)*")\s*;?\s*$/s.exec(text);
  return m ? { text: JSON.parse(m[1]) } : { error: 'not a raw source module (the server does not have this file at that path)' };
}
async function verifyServer() {
  let reached = false;
  for (let t = 0; t < 60 && !reached; t++) {
    try { await fetch(new URL('/', url), { signal: AbortSignal.timeout(30000) }); reached = true; } catch { await new Promise((r) => setTimeout(r, 1000)); }
  }
  if (!reached) fail(`no server answers at ${url}`);
  for (const rel of IDENTITY_FILES) {
    const disk = norm(readFileSync(join(root, rel), 'utf8'));
    let last = 'x';
    for (let attempt = 0; attempt < 4 && last; attempt++) {
      const got = await servedSource(rel);
      last = got.text !== undefined && norm(got.text) === disk ? '' : got.error ?? 'the served source differs from the file on disk';
      if (last) await new Promise((r) => setTimeout(r, 700));
    }
    if (last) fail(`the server at ${url} is not serving this checkout (${root}): ${rel}: ${last}.\nStart Vite from this folder: node node_modules/vite/bin/vite.js --port <port> --strictPort`);
  }
}
await verifyServer();
console.log(`server ${url} serves this checkout (${root}); ${IDENTITY_FILES.length} files compared`);

// ───────────────────────── the page side ─────────────────────────
// Runs inside the page (sent as text by .toString(), so it may use nothing from this file). Returns the staging API.
async function pageSide(cfg) {
  const g = window.__game;
  const r = window.__renderer;
  if (!g || !r) throw new Error('the page has no window.__game / window.__renderer');
  const canvas = document.getElementById('world');
  const [wg, prof, ppl, hhs, rngm, bld, eco, live, op, iso, cons] = await Promise.all([
    import('/src/sim/worldgen.ts'), import('/src/sim/profiles.ts'), import('/src/sim/people.ts'), import('/src/sim/households.ts'), import('/src/sim/rng.ts'),
    import('/src/sim/buildings.ts'), import('/src/sim/economy.ts'), import('/src/sim/livestock.ts'), import('/src/sim/open_paddock.ts'), import('/src/render/iso.ts'), import('/src/sim/constants.ts'),
  ]);
  const { RNG, hashString } = rngm;

  // the staged world: flat, all grass, calm, rich dynamics at rules 300 BEFORE the paddock is registered (that is when its ground is made open)
  g.setPlaying(false);
  const w = wg.blankWorld({ ...prof.currentWorldSettings('normal', 'open-paddock-check', { immigration: false }), dynamics: 'rich', rulesVersion: 300 });
  Object.assign(w.weather, { wind: 0, cloud: 0, rain: 0, storm: 0, nextChange: 1e9 });
  w.light = 1;
  w.camp = { x: w.W - 3, y: w.H - 3 };
  w.tick = 20 * cons.DAY; // as the unit test: day 20
  const hh = hhs.createHousehold(w, new RNG(hashString('open-paddock-check|household')));
  const ada = ppl.createPerson(w, new RNG(hashString('open-paddock-check|adult')), { name: 'Ada', sex: 'f', age: 30, hhId: hh.id, x: 12.5, y: 12.5 }); // far from the paddock, out of view
  w.persons.push(ada);
  w.byId.set(ada.id, ada);
  hh.members.push(ada.id);
  hh.headId = ada.id;
  if (!ada.mood) ada.mood = { level: 0, thoughts: [] };
  g.restoreWorld(w, w.settings);
  Object.assign(g.overlays, { perception: false, paths: false, intentions: false, knowledge: false, labels: false });
  g.setViewer({ speech: 'automatic', textSize: 'normal', contrast: 'standard', reducedMotion: false });

  const pen = bld.createBuilding(w, 'paddock', 40, 40, hh.id);
  eco.addItem(pen.store.items, 'hay', 20);
  eco.addItem(pen.store.items, 'water', 20);
  const herd = [['sheep', 'f'], ['sheep', 'm'], ['cow', 'f'], ['goat', 'f']].map(([species, sex]) => {
    const a = live.makeFarmAnimal(w, pen.doorX + 0.5, pen.doorY + 0.5, species, sex);
    Object.assign(a.sheep, { hhId: hh.id, housing: pen.id, food: 40, water: 2, tether: { x: a.x, y: a.y, condition: 100 } });
    return a;
  });
  const tiles = [];
  for (let y = pen.y; y < pen.y + pen.h; y++) for (let x = pen.x; x < pen.x + pen.w; x++) tiles.push(y * w.W + x);

  const c = iso.project(pen.x + pen.w / 2, pen.y + pen.h / 2);
  g.camera = { x: c.sx, y: c.sy, zoom: cfg.zoom };
  g.fly = null;
  g.following = false;
  g.hover = null;
  g.viewInsetRight = 0;
  g.viewOcclusions = [];

  const render = () => r.frame(1 / 60);
  let done = 0; // ticks run since the start
  const step = () => {
    w.tick++;
    done++;
    for (const a of herd) { a.px = a.x; a.py = a.y; live.updateSheep(w, a); }
  };
  const frame = () => {
    render();
    const CW = cfg.cropW, CH = cfg.cropH;
    const crop = document.createElement('canvas');
    crop.width = CW;
    crop.height = CH;
    crop.getContext('2d').drawImage(canvas, Math.round(canvas.width / 2 - CW / 2), Math.round(canvas.height / 2 - cfg.cropUp), CW, CH, 0, 0, CW, CH);
    return {
      tick: done,
      worldTick: w.tick,
      png: crop.toDataURL('image/png'),
      animals: herd.map((a) => ({ id: a.id, species: a.type, sex: a.sheep.sex, x: +a.x.toFixed(3), y: +a.y.toFixed(3), inside: op.insidePen(pen, a.x, a.y), alive: w.byId.get(a.id) === a, housing: a.sheep.housing === pen.id })),
    };
  };
  return {
    info: {
      zoom: g.camera.zoom, canvas: { w: canvas.width, h: canvas.height, css: canvas.getBoundingClientRect().width },
      rulesVersion: w.settings.rulesVersion, dynamics: w.settings.dynamics,
      pen: { id: pen.id, x: pen.x, y: pen.y, w: pen.w, h: pen.h, doorX: pen.doorX, doorY: pen.doorY, store: { ...pen.store.items }, groundOpen: tiles.every((i) => w.solid[i] === 0), solidTiles: tiles.filter((i) => w.solid[i] !== 0).length, isOpenPaddock: op.isOpenPaddock(w, pen) },
      herd: herd.map((a) => ({ id: a.id, species: a.type, sex: a.sheep.sex })),
    },
    /** run on to `tick` (ticks since the start), drawing every few ticks on the way, and return that frame */
    to(tick) {
      while (done < tick) { step(); if (done % 5 === 0 && done < tick) render(); }
      return frame();
    },
  };
}

// ───────────────────────── run ─────────────────────────
const tmp = resolve(tmpdir());
const profile = resolve(join(tmp, 'living-world-open-paddock-' + randomUUID()));
if (!profile.startsWith(tmp + sep) || existsSync(profile)) fail('unsafe temporary profile');
const cdpPort = Number(opt.cdp);
try {
  await fetch(`http://127.0.0.1:${cdpPort}/json/version`, { signal: AbortSignal.timeout(3000) });
  fail('browser port in use: ' + cdpPort + ' (pass --cdp <free port>)');
} catch (e) {
  if (e && e.name !== 'TimeoutError' && e.name !== 'TypeError') throw e; // refused or timed out: free
}
mkdirSync(out, { recursive: true });

const b = await launch({ port: cdpPort, width: 1440, height: 900, profile });
const frames = [];
let info = null;
let crashed = null;
try {
  await b.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });
  await b.send('Page.navigate', { url });
  let ready = false;
  for (let n = 0; n < 720 && !ready; n++) {
    try { ready = await b.evaluate('!!(window.__game && window.__renderer)'); } catch { /* the page is still loading */ }
    if (!ready) await b.sleep(250);
  }
  if (!ready) throw new Error('the page did not start (no window.__game within three minutes)');
  const cfg = { zoom, cropW: 720, cropH: 480, cropUp: 300 };
  info = await b.evaluate(`(async () => { window.__pen = await (${pageSide.toString()})(${JSON.stringify(cfg)}); return window.__pen.info; })()`);
  if (info.canvas.w !== Math.floor(info.canvas.css)) throw new Error(`the canvas is not at device scale 1 (${info.canvas.w} px for ${info.canvas.css} css px)`);
  console.log(`page ready: rules ${info.rulesVersion} ${info.dynamics}, zoom ${info.zoom}, canvas ${info.canvas.w}x${info.canvas.h}, paddock ${info.pen.w}x${info.pen.h} at (${info.pen.x},${info.pen.y}) door (${info.pen.doorX},${info.pen.doorY}), ground open ${info.pen.groundOpen}`);
  for (const tick of ticks) {
    const f = await b.evaluate(`window.__pen.to(${tick})`);
    const file = `pen_${tick}.png`;
    writeFileSync(join(out, file), Buffer.from(f.png.slice(f.png.indexOf(',') + 1), 'base64'));
    const { png, ...rest } = f;
    frames.push({ ...rest, file, insideCount: f.animals.filter((a) => a.inside).length, of: f.animals.length });
    console.log(`tick ${String(tick).padStart(4)}: ${frames.at(-1).insideCount} of ${f.animals.length} inside  ` + f.animals.map((a) => `${a.species}/${a.sex} (${a.x.toFixed(2)}, ${a.y.toFixed(2)})${a.inside ? '' : ' OUT'}`).join('  '));
  }
} catch (err) {
  crashed = String(err && err.message ? err.message : err);
  console.error('open_paddock_check: ' + (err && err.stack ? err.stack : err));
}
// what the page reported on its own while this ran
const pageErrors = b.events
  .filter((e) => e.method === 'Runtime.exceptionThrown' || (e.method === 'Runtime.consoleAPICalled' && e.params.type === 'error'))
  .map((e) => (e.method === 'Runtime.exceptionThrown' ? e.params.exceptionDetails.exception?.description ?? e.params.exceptionDetails.text : e.params.args.map((a) => a.value ?? a.description ?? '').join(' ')));
await b.close();

let head = '';
try { head = execFileSync('git', ['rev-parse', '--short', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim(); } catch { /* not a git checkout */ }
writeFileSync(join(out, 'pen.json'), JSON.stringify({ generated: new Date().toISOString(), url, worktree: root, head, note: 'staged paddock, not an ordinary world', setup: info, frames, pageErrors: { count: pageErrors.length, messages: pageErrors }, runFailure: crashed }, null, 2));
console.log(`\n${frames.length} frames and pen.json in ${out}; page errors: ${pageErrors.length}${crashed ? '; the run failed: ' + crashed : ''}`);
for (const m of pageErrors) console.error('  page error: ' + m.split('\n')[0]);
if (crashed || pageErrors.length) process.exitCode = 1;
// let the event loop drain (a hard exit with Chrome's socket still closing trips a libuv assertion on Windows); the timer is the backstop
setTimeout(() => process.exit(process.exitCode ?? 0), 5000).unref();
