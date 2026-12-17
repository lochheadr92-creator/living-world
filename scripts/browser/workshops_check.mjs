// Scenery Phase 3 capture (docs/SCENERY.md): a STAGED scene, for looking at the drawing only. A fresh normal world gets a brewery, a barn,
// a mill, a bakery, a timber yard and a quarry placed beside its camp, with stock and batches set by hand, and is captured close up with
// SCENERY_FLAGS.workshops on and off, then with every pile emptied and every batch idle. It says nothing about how often a real run
// builds or stocks these; the world is never stepped.
//   node scripts/browser/workshops_check.mjs [url] [label] [root]
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { launch } from './cdp.mjs';

const [url = 'http://127.0.0.1:5273/', label = 'phase-3-staged', root = 'viewer_evidence/scenery-20261217'] = process.argv.slice(2);
const dir = resolve(root, label);
if (existsSync(dir)) throw new Error('Refusing to overwrite: ' + dir);
mkdirSync(dir, { recursive: true });

const STAGE = `(async (full) => {
  const { currentWorldSettings } = await import('/src/sim/profiles.ts');
  const { createBuilding } = await import('/src/sim/buildings.ts');
  const { Game } = await import('/src/app/game.ts');
  const { SCENERY_FLAGS } = await import('/src/render/scenery_flags.ts');
  const g = window.__game;
  const fresh = new Game(currentWorldSettings('normal', 'scenery-a', { immigration: false }));
  g.setPlaying(false);
  g.restoreWorld(fresh.world, fresh.settings);
  const w = g.world, c = w.camp, hh = w.households[0].id;
  const at = (type, dx, dy) => createBuilding(w, type, Math.round(c.x) + dx, Math.round(c.y) + dy, hh);
  const job = (b, recipe, phase, worked) => { b.ops.job = { recipe, phase }; b.ops.present = worked ? { 1: w.tick } : {}; };
  const brewery = at('brewery', 6, -6), barn = at('barn', 9, -6), mill = at('mill', 6, -2), bakery = at('bakery', 9, -2);
  const yard = at('timber_yard', 6, 2), quarry = at('quarry', 10, 2);
  const dep = w.sources.find((s) => s.item === 'stone' && s.max > 0);
  quarry.ops.depositId = dep ? dep.id : 0;
  if (full) {
    brewery.store.items.beer = 12; barn.store.items.hay = 12;
    job(mill, 'mill_flour_separate', 'work', true); job(bakery, 'bake_bread', 'burn', false); job(yard, 'saw_planks', 'work', true);
    if (dep) dep.amount = Math.floor(dep.max * 0.1);
  } else {
    for (const b of [mill, bakery, yard]) b.ops.job = null;
    if (dep) dep.amount = dep.max;
  }
  const el = document.getElementById('ui'); if (el) el.style.display = 'none';
  window.__ws = { SCENERY_FLAGS, mid: { x: c.x + 8.5, y: c.y - 1 } };
  return { tick: w.tick, deposit: dep ? { amount: dep.amount, max: dep.max } : null };
})`;

const LOOK = `(async (zoom) => {
  const g = window.__game, m = window.__ws.mid;
  g.fly = null; g.following = false; g.selectedId = 0;
  g.camera.x = (m.x - m.y) * 32; g.camera.y = (m.x + m.y) * 16 + 10; g.camera.zoom = zoom;
  await new Promise((res) => { let k = 0; const f = () => (++k >= 40 ? res() : requestAnimationFrame(f)); requestAnimationFrame(f); });
  return true;
})`;

const browser = await launch({ port: 9389, width: 1440, height: 900 });
const page = (expr) => browser.evaluate(expr);
const report = { generatedAt: new Date().toISOString(), url, label, staged: true, captures: [] };
const shot = async (name, extra) => {
  const r = await browser.send('Page.captureScreenshot', { format: 'jpeg', quality: 85 });
  writeFileSync(join(dir, name + '.jpg'), Buffer.from(r.data, 'base64'));
  report.captures.push({ file: name + '.jpg', ...extra });
};
try {
  await browser.send('Page.navigate', { url });
  for (let i = 0; i < 150 && !(await page('!!(window.__game && window.__renderer)')); i++) await browser.sleep(100);
  for (const full of [true, false]) {
    report[full ? 'stocked' : 'empty'] = await page(`${STAGE}(${full})`);
    for (const on of full ? [true, false] : [true]) {
      await page(`window.__ws.SCENERY_FLAGS.workshops = ${on}`);
      for (const [zn, zoom] of [['mid', 1.6], ['close', 3.2]]) {
        await page(`${LOOK}(${zoom})`);
        await shot(`${full ? 'stocked' : 'empty'}-${on ? 'on' : 'off'}-${zn}`, { full, on, zoom });
      }
    }
  }
  await page('window.__ws.SCENERY_FLAGS.workshops = true');
} finally {
  writeFileSync(join(dir, 'results.json'), JSON.stringify(report, null, 2));
  await browser.close();
}
console.log(JSON.stringify(report, null, 2));
