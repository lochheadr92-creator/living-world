// The real page on a saved world: what the simulation, the drawing and the panels each cost, the frames, the long stalls, and whether the
// speed asked for was reached. Everything is measured inside the page around the app's own calls. docs/SIMULATION_PERFORMANCE_OPTIMISATION.md
//
//   node scripts/perf/page.mjs build <source root> <new directory> [plain]               the app as one production bundle; plain keeps the names, for profile
//   node scripts/perf/page.mjs run <directory> <new report.json> <seconds> <where> <case ...>
//     where   window (an ordinary Chrome window on the screen) | desktop (headless) | phone (412 x 915 at 2x in desktop Chrome: a phone's shape, not a phone) | attach:PORT (a page already open, for a real phone)
//     case    save.json|cpu throttle|speed[|follow|panel|pan|autosave|near|far|profile]   profile also writes <report>.cpuprofile
//
// A real phone, USB debugging on, Chrome open on it: adb reverse tcp:5391 tcp:5391, adb forward tcp:9222 localabstract:chrome_devtools_remote,
// then `run ... attach:9222` with throttle 1. A result from any other `where` says nothing certain about a phone.
import { existsSync, mkdirSync, readFileSync, createReadStream, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { basename, dirname, extname, join, resolve } from 'node:path';
import { launch } from '../browser/cdp.mjs';

const [mode, ...args] = process.argv.slice(2);
if (mode === 'build') {
  const { buildSync } = await import('esbuild');
  const [root, out] = args.slice(0, 2).map((a) => resolve(a)), minify = args[2] !== 'plain';
  if (existsSync(out)) throw new Error(out + ' exists');
  mkdirSync(out, { recursive: true });
  const files = Object.fromEntries(['.woff2', '.png', '.svg', '.ogg', '.mp3'].map((e) => [e, 'dataurl']));
  buildSync({
    stdin: { resolveDir: root, loader: 'ts', contents: `import './src/main';
import {deserializeWorld,autosaveGame} from './src/app/save';import {hashWorld} from './src/sim/world';
window.__perf={deserializeWorld,autosaveGame,hashWorld};` },
    bundle: true, minify, platform: 'browser', format: 'esm', target: 'es2022', outfile: join(out, 'app.js'), loader: files, nodePaths: [resolve('node_modules')], logLevel: 'error',
    define: { __EXPERIMENT_REVISION__: '"perf"', 'import.meta.env.DEV': 'false', 'import.meta.env': '{}' },
  });
  // the autosave's second thread, at the address the page asks for it by; a build from before it has none
  const worker = join(root, 'src/app/save_worker.ts');
  if (existsSync(worker)) buildSync({ entryPoints: [worker], outfile: join(out, 'save_worker.ts'), bundle: true, minify: true, platform: 'browser', format: 'esm', target: 'es2022', loader: files, nodePaths: [resolve('node_modules')], logLevel: 'error', define: { 'import.meta.env.DEV': 'false', 'import.meta.env': '{}' } });
  writeFileSync(join(out, 'index.html'), readFileSync(join(root, 'index.html'), 'utf8').replace(/<script type="module"[^>]*><\/script>/, '<link rel="stylesheet" href="./app.css"><script type="module" src="./app.js"></script>'));
  console.log(out);
  process.exit(0);
}
if (mode !== 'run') throw new Error('build or run: see the head of this file');
const [dir, report, seconds, where, ...cases] = args;
if (existsSync(report)) throw new Error(report + ' exists');
let saveNow = '';
const types = { '.html': 'text/html', '.js': 'text/javascript', '.ts': 'text/javascript', '.css': 'text/css' }, home = resolve(dir);
const server = createServer((q, r) => {
  const f = q.url === '/the-save' ? saveNow : join(home, basename(q.url.split('?')[0]) || 'index.html');
  if (!existsSync(f)) { r.writeHead(404); r.end(); return; }
  r.writeHead(200, { 'content-type': types[extname(f)] ?? 'application/octet-stream' });
  createReadStream(f).pipe(r);
});
await new Promise((ok) => server.listen(5391, '127.0.0.1', ok));
const at = (a, q) => { const s = [...a].sort((x, y) => x - y); return s.length ? +s[Math.min(s.length - 1, Math.floor(q * s.length))].toFixed(1) : 0; };
const sum = (a) => a.reduce((x, y) => x + y, 0), spread = (a) => ({ p50: at(a, .5), p95: at(a, .95), p99: at(a, .99), max: at(a, 1) });
const phone = where === 'phone', visible = where === 'window', attach = where.startsWith('attach:'), rows = [];

for (const c of cases) {
  const [save, throttle, speed, action = ''] = c.split('|');
  const b = await launch({ port: attach ? +where.slice(7) : 9391, attach, visible, width: phone ? 412 : 1440, height: phone ? 915 : 900, profile: join(tmpdir(), `living-world-perf-${process.pid}-${rows.length}`) });
  try {
    if (phone) await b.send('Emulation.setDeviceMetricsOverride', { width: 412, height: 915, deviceScaleFactor: 2, mobile: true });
    await b.send('Page.addScriptToEvaluateOnNewDocument', { source: `localStorage.setItem('living-world:ui:v1',JSON.stringify({hinted:true}))` });
    await b.send('Page.navigate', { url: 'http://127.0.0.1:5391/' });
    for (let i = 0; i < 200 && !await b.evaluate('!!(window.__game&&window.__perf&&window.__ui&&window.__renderer)'); i++) await b.sleep(100);
    saveNow = resolve(save);
    await b.evaluate(`fetch('/the-save').then(r=>r.text()).then(t=>{window.__save=t;return true})`);
    await b.evaluate(`(()=>{
      const g=__game,w=__perf.deserializeWorld(__save);__save=null;g.setPlaying(false);g.restoreWorld(w,w.settings);g.setSpeed(${+speed});
      const m=window.__m={on:false,still:0,frame:[],step:[],draw:[],panels:[],long:[],input:[]};
      const time=(o,k,to)=>{const f=o[k].bind(o);o[k]=(...a)=>{const t=performance.now(),r=f(...a);if(m.on)m[to].push(performance.now()-t);return r}};
      time(g,'advance','step');time(__renderer,'frame','draw');time(__ui,'update','panels');
      new PerformanceObserver(l=>{if(m.on)for(const e of l.getEntries())m.long.push(e.duration)}).observe({entryTypes:['longtask']});
      addEventListener('pointerdown',e=>requestAnimationFrame(()=>requestAnimationFrame(()=>{if(m.on)m.input.push(performance.now()-e.timeStamp)})),true);
      let last=performance.now();const f=t=>{if(m.on){m.frame.push(t-last);if(g.holding)m.still+=t-last}last=t;requestAnimationFrame(f)};requestAnimationFrame(f);return true})()`);
    await b.send('Emulation.setCPUThrottlingRate', { rate: +throttle });
    await b.evaluate(`(()=>{const g=__game;if(${action === 'follow' || action === 'panel'}){g.focusEntity(g.world.persons.find(p=>p.alive).id);g.setFollow(true)}g.setPlaying(true);return true})()`);
    await b.sleep(4000);
    // after the opening flight of the camera, which sets a zoom of its own
    if (action === 'near' || action === 'far') { await b.evaluate(`(()=>{const g=__game;g.fly=null;g.camera.zoom=${action === 'near' ? 2.5 : 0.35};return true})()`); await b.sleep(1500); }
    if (action === 'profile') { await b.send('Profiler.enable'); await b.send('Profiler.setSamplingInterval', { interval: 250 }); await b.send('Profiler.start'); }
    const from = await b.evaluate(`(()=>{const g=__game;__m.on=true;__m.t=performance.now();return {tick:g.world.tick,dropped:g.playbackStats().dropped}})()`);
    const pointer = (type, x, y, buttons = 1) => b.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons, clickCount: 1 });
    for (let t = Date.now(), k = 1; Date.now() - t < +seconds * 1000; k++) {
      await b.sleep(900);
      if (action === 'panel') { const x = (phone ? 120 : 500) + k * 17 % 160, y = 300 + k * 23 % 160; await pointer('mousePressed', x, y); await pointer('mouseReleased', x, y, 0); }
      if (action === 'pan') {
        await pointer('mousePressed', 200, 400);
        for (let i = 1; i < 9; i++) await pointer('mouseMoved', 200 + (k % 2 ? i : -i) * 9, 400 + i * 5);
        await pointer('mouseReleased', 200 + (k % 2 ? 72 : -72), 440, 0);
      }
      if (action === 'autosave' && k === 4) await b.evaluate(`(()=>{const t=performance.now(),p=window.__autosave?__autosave():__perf.autosaveGame(__game);__m.saveHeld=performance.now()-t;p.then(ok=>{__m.saveOk=ok;__m.saveDone=performance.now()-t});return true})()`);
    }
    const end = await b.evaluate(`(()=>{const g=__game,m=__m;m.on=false;return {tick:g.world.tick,dropped:g.playbackStats().dropped,people:g.world.persons.filter(p=>p.alive).length,wall:(performance.now()-m.t)/1000,m,heap:performance.memory?.usedJSHeapSize,zoom:g.camera.zoom,card:(()=>{const c=document.createElement('canvas').getContext('webgl');const x=c&&c.getExtension('WEBGL_debug_renderer_info');return x?c.getParameter(x.UNMASKED_RENDERER_WEBGL):'none'})()}})()`);
    if (action === 'profile') writeFileSync(report + '.cpuprofile', JSON.stringify((await b.send('Profiler.stop')).profile));
    const { m, wall } = end, steps = m.step.filter((x) => x > .05), perSecond = (a) => +(sum(a) / wall).toFixed(0);
    const row = {
      build: basename(home), save: basename(dirname(save)) + '/' + basename(save), where, throttle: +throttle, speed: +speed, action, zoom: +end.zoom.toFixed(2), card: end.card, people: end.people,
      ticksPerSecond: +((end.tick - from.tick) / wall).toFixed(1), asked: 10 * speed, dropped: Math.round(end.dropped - from.dropped),
      frames: { perSecond: +(m.frame.length / wall).toFixed(1), ...spread(m.frame) }, simulation: { msPerSecond: perSecond(m.step), msPerTick: +(sum(m.step) / Math.max(1, end.tick - from.tick)).toFixed(2), perFrame: spread(steps) },
      drawing: { msPerSecond: perSecond(m.draw), ...spread(m.draw) }, panels: { msPerSecond: perSecond(m.panels), ...spread(m.panels) },
      long: { count: m.long.length, total: Math.round(sum(m.long)), max: Math.round(Math.max(0, ...m.long)) }, input: m.input.length ? spread(m.input) : undefined,
      autosave: m.saveHeld === undefined ? undefined : { held: Math.round(m.saveHeld), done: Math.round(m.saveDone ?? -1), ok: m.saveOk, still: Math.round(m.still) },
      heapMB: Math.round((end.heap ?? 0) / 1e6), errors: b.events.filter((e) => e.method === 'Runtime.exceptionThrown').length,
    };
    rows.push(row);
    console.log(JSON.stringify(row));
    writeFileSync(report, JSON.stringify({ browser: (await b.send('Browser.getVersion')).product, seconds: +seconds, rows }, null, 1));
  } finally { await b.close(); }
}
server.close();
process.exit(0);
