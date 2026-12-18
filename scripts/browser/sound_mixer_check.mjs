// The sound mixer on the real page (presentation only, see docs/AUDIO_ASSETS.md, "Sound mixer"). One headless Chrome run:
//  1. The mixer button opens the panel; it says the sound is off while it is; Esc closes it and hands focus back.
//  2. Arrow keys on a slider change that level in the soundscape and in saved preferences, and do not move the map.
//  3. With sound on the note goes, the level reaches the soundscape's target gain, and a reload keeps it.
//  4. A press outside closes it. On a phone-sized window the panel fits the screen.
// Usage: node scripts/browser/sound_mixer_check.mjs [url] [outDir]   (start the dev server first: npx vite)
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { launch } from './cdp.mjs';

const [url = 'http://127.0.0.1:5273/', out = 'viewer_evidence/sound-mixer-20261219'] = process.argv.slice(2);
const dir = resolve(out);
if (existsSync(dir)) throw new Error('Refusing to overwrite: ' + dir);
mkdirSync(dir, { recursive: true });

const browser = await launch({ port: 9391, width: 1440, height: 900 });
const page = (expr) => browser.evaluate(expr);
const checks = [];
const check = (name, ok, detail = null) => {
  checks.push({ name, ok: !!ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail === null ? '' : ' ' + JSON.stringify(detail)}`);
};
const centre = async (sel) => page(`(() => { const r = document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
const open = () => page(`!document.getElementById('lw-sound-mixer').hidden`);
const BTN = '[aria-controls="lw-sound-mixer"]';
const ready = async () => {
  for (let i = 0; i < 150 && !(await page(`!!(window.__game && document.querySelector('${BTN}'))`)); i++) await browser.sleep(100);
};
const saved = () => page(`JSON.parse(localStorage.getItem('living-world:prefs:v1') || '{}').mixer ?? null`);
const sound = () => page(`import('/src/audio/soundscape.ts').then(({ soundscape }) => ({ mixer: soundscape.mixer, trims: soundscape.trimTargets, muted: soundscape.muted }))`);

try {
  await browser.send('Page.navigate', { url });
  await ready();
  const report = { generatedAt: new Date().toISOString(), url, browser: await page('navigator.userAgent') };

  // 1. open, the sound-off note, Esc
  const b = await centre(BTN);
  await browser.click(b.x, b.y);
  await browser.sleep(250);
  check('the mixer button opens the panel', await open());
  check('the button says it is expanded', (await page(`document.querySelector('${BTN}').getAttribute('aria-expanded')`)) === 'true');
  check('the panel says the sound is off', await page(`!document.querySelector('.mix-off').hidden`));
  check('seven sliders, all at 100%', await page(`[...document.querySelectorAll('.mixer-panel input[type=range]')].map((i) => i.value)`).then((v) => v.length === 7 && v.every((x) => x === '100')));
  await browser.shot(join(dir, 'desktop-open-sound-off.png'));

  // 2. arrow keys on the work slider
  const cam0 = await page('({ x: window.__game.camera.x, y: window.__game.camera.y })');
  await page(`document.getElementById('lw-mix-work').focus()`);
  for (let i = 0; i < 14; i++) await browser.key('ArrowLeft', 'ArrowLeft', 37);
  await browser.sleep(800);
  const cam1 = await page('({ x: window.__game.camera.x, y: window.__game.camera.y })');
  check('arrow keys set the work slider to 30%', (await page(`document.getElementById('lw-mix-work').value`)) === '30');
  check('the soundscape has work at 0.3', (await sound()).mixer.work === 0.3, (await sound()).mixer);
  check('the level is saved', (await saved())?.work === 0.3, await saved());
  check('the map did not move under the arrow keys', cam0.x === cam1.x && cam0.y === cam1.y, { cam0, cam1 });
  const sel0 = await page('window.__game.selectedId');
  await browser.key('Escape', 'Escape', 27);
  await browser.sleep(200);
  check('Esc closes the panel', !(await open()));
  check('focus goes back to the mixer button', await page(`document.activeElement === document.querySelector('${BTN}')`));
  check('Esc did not also change the selection', (await page('window.__game.selectedId')) === sel0);

  // 3. sound on, the note goes, the target gain, reload
  const s = await centre('[aria-label="Play nature and village voices"]');
  await browser.click(s.x, s.y);
  await browser.sleep(300);
  await browser.click(b.x, b.y);
  await browser.sleep(250);
  check('with sound on the off note is hidden', await page(`document.querySelector('.mix-off').hidden`));
  const live = await sound();
  check('work aims at 0.3 squared with sound on', Math.abs(live.trims.work - 0.09) < 1e-9 && !live.muted, live);
  await browser.shot(join(dir, 'desktop-open-sound-on.png'));
  await browser.send('Page.reload');
  await browser.sleep(500);
  await ready();
  await browser.click(b.x, b.y);
  await browser.sleep(250);
  check('after a reload the work slider still shows 30%', (await page(`document.getElementById('lw-mix-work').value`)) === '30');
  check('after a reload the soundscape still has work at 0.3', (await sound()).mixer.work === 0.3);

  // 4. a press outside, then a phone-sized window
  await browser.click(700, 600);
  await browser.sleep(200);
  check('a press on the map closes the panel', !(await open()));
  await browser.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
  await browser.sleep(600);
  if (await page(`document.querySelector('#ui').classList.contains('hud-folded')`)) {
    const f = await centre('.hud-fold');
    await browser.click(f.x, f.y);
    await browser.sleep(300);
  }
  const pb = await centre(BTN);
  await browser.click(pb.x, pb.y);
  await browser.sleep(300);
  const box = await page(`(() => { const r = document.getElementById('lw-sound-mixer').getBoundingClientRect(); return { left: r.left, top: r.top, right: r.right, bottom: r.bottom }; })()`);
  check('on a phone the panel opens and fits the screen', (await open()) && box.left >= 0 && box.right <= 390 && box.top >= 0, box);
  await browser.shot(join(dir, 'phone-open.png'));

  report.checks = checks;
  report.passed = checks.every((c) => c.ok);
  writeFileSync(join(dir, 'report.json'), JSON.stringify(report, null, 2));
  console.log(report.passed ? 'ALL PASS' : 'SOME FAILED');
} finally {
  await browser.close();
}
