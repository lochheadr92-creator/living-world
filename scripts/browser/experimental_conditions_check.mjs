import assert from 'node:assert/strict';
import { mkdtemp, readdir, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { launch } from './cdp.mjs';

// Run against a local Vite dev server, e.g. node scripts/browser/experimental_conditions_check.mjs http://localhost:5173.
const url = new URL(process.argv[2] ?? 'http://127.0.0.1:5173');
url.searchParams.set('people', '10');
url.searchParams.set('immigration', '1');
const browser = await launch({ port: Number(process.env.EXPERIMENT_CDP_PORT ?? 9785) });
const directory = await mkdtemp(join(tmpdir(), 'lw-experiment-reports-'));
const evaluate = browser.evaluate;
let touch = false;
async function click(selector) {
  const point = await evaluate(`(async()=>{
    const el = document.querySelector(${JSON.stringify(selector)});
    el.scrollIntoView({block:'center'});
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const r = el.getBoundingClientRect(), x = r.x+r.width/2, y = r.y+r.height/2;
    const target = document.elementFromPoint(x,y);
    return {x,y,hit:el.contains(target),top:target?.outerHTML.slice(0,140)};
  })()`);
  assert.ok(point.hit, 'unobstructed control: ' + selector + ' at ' + JSON.stringify(point));
  if (touch) {
    await browser.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:point.x,y:point.y}]});
    await browser.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    // Allow the emulated tap and resulting layout to settle before the next gesture.
    await browser.sleep(200);
  } else await browser.click(point.x, point.y);
}
async function set(selector, value) {
  await evaluate(`(()=>{const el=document.querySelector(${JSON.stringify(selector)});el.value=${JSON.stringify(String(value))};el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}))})()`);
}
async function checkLayout() {
  assert.equal(await evaluate(`(()=>{const m=document.querySelector('#lw-world-menu'),r=m.getBoundingClientRect();return r.x>=0 && r.right<=innerWidth && r.y>=0 && r.bottom<=innerHeight && m.scrollWidth===m.clientWidth})()`), true);
}
try {
  await browser.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: directory });
  for (const [width,height] of [[1440,900],[360,740],[320,640]]) {
    touch = width < 500;
    await browser.send('Emulation.setTouchEmulationEnabled', { enabled: touch });
    await browser.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor:1, mobile:width<500 });
    await browser.send('Page.navigate', {url:url.href});
    for(let i=0;i<100 && !await evaluate('!!window.__game && !!document.querySelector("#lw-exp-panel")');i++) await browser.sleep(150);
    await evaluate('window.__game.setPlaying(false)');
    await click('.seedchip');
    await browser.sleep(200);
    await checkLayout();
    assert.equal(await evaluate('document.querySelector("#lw-exp-panel").open'), false);
    await click('#lw-exp-panel > summary');
    await click('#lw-exp-enabled');
    await set('#lw-exp-preset','workshop');
    assert.equal(await evaluate('document.querySelector("#lw-exp-initial-stockpileUnits").valueAsNumber'),36);
    assert.equal(await evaluate('[...document.querySelectorAll(".exp-effective dt")].find(t=>t.textContent==="Founder count").nextElementSibling.textContent'), '28');
    await click('[data-exp-group="Population"] > summary');
    // A browser may restore input text before it fires a change event.
    await evaluate('document.querySelector("#lw-exp-initial-population").value="500"');
    await click('#lw-world-menu .primary');
    assert.equal(await evaluate('window.__game.world.settings.experiment===undefined'), true);
    await set('#lw-exp-initial-population', 500);
    assert.equal(await evaluate('document.querySelector("#lw-world-menu .primary").disabled'), true);
    assert.equal(await evaluate('window.__game.world.persons.length'), 10);
    await set('#lw-exp-initial-population', 10);
    await click('[data-exp-group="Runtime"] > summary');
    await set('#lw-exp-runtime-hungerDecay', 0.25);
    assert.match(await evaluate('document.querySelector(".exp-editor [role=status]").textContent'), /The Workshop · customised/);
    assert.equal(await evaluate('document.querySelector("#lw-exp-initial-stockpileUnits").valueAsNumber'),36);
    await click('[data-exp-group="Materials"] > summary');
    await set('#lw-exp-initial-supplies','none');
    assert.match(await evaluate('document.querySelector(".exp-error").textContent'),/stockpile/);
    assert.equal(await evaluate('document.querySelector("#lw-world-menu .primary").disabled'),true);
    await click('#lw-exp-reset-preset');
    assert.equal(await evaluate('document.querySelector("#lw-exp-runtime-hungerDecay").valueAsNumber'),0.5);
    assert.equal(await evaluate('document.querySelector("#lw-exp-initial-stockpileUnits").valueAsNumber'),36);
    assert.equal(await evaluate('document.querySelector("#lw-exp-initial-supplies").value'),'ordinary');
    assert.equal(await evaluate('document.querySelector("#lw-exp-preset option[value=thousand-year-question]").disabled'),false);
    await set('#lw-exp-initial-population',10);
    await click('[data-exp-group="Environment"] > summary');
    await set('#lw-exp-initial-landscape','lake-country');
    await set('#lw-exp-runtime-hungerDecay',0.25);
    await click('.seedchip');
    await click('.seedchip');
    await browser.sleep(200);
    assert.match(await evaluate('document.querySelector(".exp-editor [role=status]").textContent'), /The Workshop · customised · 10 founders/);
    assert.equal(await evaluate('document.querySelector("#lw-exp-runtime-hungerDecay").valueAsNumber'),0.25);
    await checkLayout();
    await set('#lw-seed-input', 'experiment-' + width);
    // Exercise the real generation failure path in this disposable, paused browser world.
    const retained = await evaluate(`(()=>{
      const game=window.__game, world=game.world, settings=game.settings;
      const rng=Object.getPrototypeOf(world.rng), original=rng.next;
      let invoked=false;
      try {
        rng.next=()=>{invoked=true;throw new Error('Generation failure fixture')};
        document.querySelector('#lw-world-menu .primary').click();
      } finally {rng.next=original;}
      return invoked && game.world===world && game.settings===settings &&
        document.body.textContent.includes('Generation failure fixture') &&
        !document.querySelector('#lw-world-menu .primary').disabled;
    })()`);
    assert.ok(retained);
    await click('#lw-world-menu .primary');
    assert.equal(await evaluate('window.__game.world.settings.experiment.runtime.hungerDecay'), 0.25);
    assert.equal(await evaluate('window.__game.world.settings.experiment.initial.landscape'), 'lake-country');
    assert.equal(await evaluate('window.__game.world.persons.length'), 10);
    await evaluate('window.__game.stepOnce()');
    await click('.seedchip');
    await browser.sleep(200);
    const report = await evaluate('window.__game.experimentalReport()');
    await click('#lw-exp-report');
    const name='living-world-experiment-' + width + '-' + report.endTick + '.json';
    for(let i=0;i<50 && !(await readdir(directory)).includes(name);i++) await browser.sleep(100);
    assert.deepEqual(JSON.parse(await readFile(join(directory,name),'utf8')),report);
    await click('#lw-world-menu [data-tip^="Save this world"] button');
    const savedThisSeed = `!!document.querySelector('#lw-world-menu button[aria-label^="Load the saved world: seed experiment-${width},"]') && !document.querySelector('#lw-world-menu [data-tip^="Save this world"] button').disabled`;
    for(let i=0;i<100 && !await evaluate(savedThisSeed);i++) await browser.sleep(100);
    assert.ok(await evaluate(savedThisSeed), 'current seed saved on this viewport');
    await click('#lw-exp-reset-defaults');
    assert.equal(await evaluate('document.querySelector("#lw-exp-enabled").checked'),false);
    await click('#lw-world-menu .primary');
    assert.equal(await evaluate('window.__game.world.settings.experiment===undefined'), true);
    await click('.seedchip');
    await browser.sleep(200);
    await click('#lw-world-menu button[aria-label^="Load the saved world"]');
    for(let i=0;i<100 && !await evaluate('window.__game.world.settings.experiment !== undefined');i++) await browser.sleep(100);
    assert.deepEqual(await evaluate('window.__game.world.settings.experiment'),report.effectiveConfiguration);
    assert.equal(await evaluate('window.__game.experimentalReport().durationTicks'),0);
    await click('.seedchip');
    await browser.sleep(200);
    assert.match(await evaluate('document.querySelector(".exp-editor [role=status]").textContent'), /Custom settings · 10 founders/);
    assert.equal(await evaluate('document.querySelector("#lw-exp-initial-stockpileUnits").valueAsNumber'),36);
    assert.equal(await evaluate('document.querySelector("#lw-exp-runtime-hungerDecay").valueAsNumber'),0.25);
    console.log(width+'×'+height+' pass: collapsed, preset, edit and reopen, incompatible input, reset, generation failure recovery, create, export, ordinary restart, save/load and width and hit tests');
  }
} finally {
  await browser.close();
}
