import { launch } from '../../scripts/browser/cdp.mjs';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
const [mode, out, url = 'http://localhost:5291/'] = process.argv.slice(2);
const browser = await launch({ port: 9567, profile: resolve(out, 'chrome-' + Date.now()) });
const { evaluate: ev, send, sleep, events, shot } = browser;
const data = { mode, frames: [] };
try {
  await send('Runtime.enable');
  await send('Log.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  await send('Page.addScriptToEvaluateOnNewDocument', {source:'performance.setResourceTimingBufferSize(2000)'});
  await send('Page.navigate', { url: url + '?people=10' + (mode.startsWith('old') ? '&models=old' : '') });
  for (let i = 0; i < 100 && !(await ev('!!window.__renderer')); i++) await sleep(150);
  await sleep(900);
  data.gpu = await ev(
    `(()=>{window.g=__game;g.setPlaying(false);window.r=__renderer;window.t=r.table;const gl=t.gl.getContext();return gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL)})()`,
  );
  console.log(data.gpu);
  if (mode === 'prod') {
    console.log(
      await ev('r.tableInfo()'),
      await ev('performance.getEntriesByType("resource").filter(e=>e.name.includes("models/")).map(e=>e.name)'),
    );
  } else {
    await ev(
      `(async()=>{window.iso=await import('/src/render/iso.ts');window.save=await import('/src/app/save.ts');document.querySelector('#ui').style.visibility='hidden';window.aim=(a,z,x=38.8,y=44.25,p=30)=>{r.controls.set(a*Math.PI/2,p*Math.PI/180);let c=iso.project(x,y);g.fly=null;g.camera={x:c.sx,y:c.sy,zoom:z}};window.restore=()=>{let w=save.deserializeWorld(raw);g.restoreWorld(w,w.settings);g.setPlaying(false)}})()`,
    );
    for (const time of ['day', 'night']) {
      const raw = readFileSync(out + '/' + time + '.json', 'utf8');
      await ev('window.raw=""');
      for (let i = 0; i < raw.length; i += 2000000) await ev('void(raw+=' + JSON.stringify(raw.slice(i, i + 2000000)) + ')');
      await ev('restore()');
      await sleep(1000);
      if (mode.endsWith('labels')) {
        await ev('g.overlays.labels=true;aim(0,3)');
        await sleep(500);
        await shot(out + '/' + mode + '-' + time + '.png');
        console.log(await ev(`(async()=>{
          const { hhColour } = await import('/src/render3d/scene/util.js');
          return g.world.buildings.filter(b=>['house','fire'].includes(b.type)).map(b=>{
            const obj=t.maps.buildings.get(b.id), trim=obj.getObjectByName('trim');
            const household=g.world.households.find(h=>h.id===b.hhId);
            const expected=household?hhColour(household.color):'#8d8578';
            let meshes=0;
            obj.traverse(o=>{
              if(!o.isMesh)return;
              meshes++;
              if(o.userData.entity!==b.id)throw Error('Missing entity tag');
            });
            if(trim && '#'+trim.material.color.getHexString()!==expected.toLowerCase())throw Error('Trim mismatch');
            return [b.id,meshes,trim?expected:null,obj.userData.facing];
          });
        })()`));
        continue;
      }
      if (mode.startsWith('missing')) {
        await ev('aim(0,5.5)');
        await sleep(300);
        data.fallback = await ev(
          `[7937,1024].map(id=>t.maps.buildings.get(id).userData.body.children.flatMap(o=>o.children.map(p=>p.name)))`,
        );
        console.log('fallback', data.fallback);
        await shot(out + '/' + mode + '.png');
        await ev('g.stepOnce()');
        await sleep(300);
        console.log(await ev('[g.world.tick,g.fault]'));
        break;
      }
      for (const z of [0.3, 1, 5.5])
        for (let a = 0; a < 4; a++) {
          await ev('aim(' + a + ',' + z + ')');
          await sleep(220);
          const label = time + '-' + z + '-' + a;
          const rec = await ev(
            `({cam:g.camera,yaw:t.at.yaw,pitch:iso.view.pitch,tick:g.world.tick,info:r.tableInfo(),fault:g.fault,parts:[7937,1024].map(id=>t.maps.buildings.get(id)?.userData.body.children.flatMap(o=>o.children.map(p=>p.name)).filter(Boolean))})`,
          );
          if (Math.abs(rec.yaw - (Math.PI / 4 + (a * Math.PI) / 2)) > 1e-6 || Math.abs(rec.pitch - Math.PI / 6) > 1e-6)
            throw Error('camera drift');
          if (rec.fault) throw Error(JSON.stringify(rec.fault));
          if (!a && time === 'day') {
            rec.ms = await ev(
              `new Promise(done=>{let prev,dt=[];function frame(now){if(prev)dt.push(now-prev);prev=now;if(dt.length<190)return requestAnimationFrame(frame);done(dt.slice(10).sort((a,b)=>a-b))}requestAnimationFrame(frame)})`,
            );
            console.log(label, rec.ms[89], rec.ms[170], rec.info, rec.parts);
          }
          data.frames.push({ label, ...rec });
          await shot(out + '/' + mode + '-' + label + '.png');
        }
      await ev('aim(0,5.5,38.5,42.5,40)');
      await sleep(250);
      await shot(out + '/' + mode + '-' + time + '-fire.png');
      for (let j = 0; j < 10; j++) {
        await ev('g.stepOnce()');
        await sleep(45);
      }
      data[time] = await ev('[g.world.tick,g.stateHash]');
      console.log(data[time]);
    }
    if (mode === 'new' || mode === 'stage4' || mode === 'stage5' || mode.startsWith('stage6')) {
      // Synthetic presentation inputs only. Reapply after sync, before the actual WebGL draw.
      await ev(`(async()=>{
 window.st=await import('/src/render3d/scene/structures.js');
 window.syncOriginal=t.syncThings;
 window.glowOriginal=t.glow;
 t.glow=function(ctx,still){
   if(sample!=='cold')return glowOriginal.call(this,ctx,still);
   const buildings=g.world.buildings.map(b=>[7937,1024].includes(b.id)?{...b,fuel:0,hearth:null}:b);
   glowOriginal.call({...this,world:{...g.world,buildings}},{...ctx,occupied:new Map()},still);
 };
 window.sample='normal';
 t.syncThings=function(ctx,...args){
   syncOriginal.call(this,ctx,...args);
   for(const id of [7937,1024]){
     const obj=t.maps.buildings.get(id), b=g.world.byId.get(id);
     const copy={...b,condition:sample==='lean'?54:sample==='sag'?29:100};
     const frame={...ctx};
     if(sample==='cold'){copy.fuel=0;copy.hearth=null;frame.occupied=new Map()}
     if(sample==='lift'){frame.lifted=7937;frame.dt=1;obj.userData.body.userData.lift=1.25}
     st.updateBuilding(obj,copy,g.world,frame);
   }
 };
 })()`);
      for (const sample of ['normal', 'lean', 'sag', 'lift', 'cold']) {
        await ev('sample=' + JSON.stringify(sample) + ';aim(0,4,38.8,44.25,45)');
        await sleep(300);
        await shot(out + '/' + mode + '-state-' + sample + '.png');
        console.log(
          sample,
          await ev(
            `(()=>{const b=t.maps.buildings.get(7937).userData.body,u=b.userData;return [b.rotation.z,b.scale.y,u.roof.position.y,u.goods?.children.length,u.panes[0].material.emissiveIntensity,t.maps.buildings.get(1024).userData.body.userData.flame.visible]})()`,
          ),
        );
      }
      await ev('t.syncThings=syncOriginal;t.glow=glowOriginal');
      for (const p of [20, 65]) {
        await ev('aim(0,4,38.8,44.25,' + p + ')');
        await sleep(400);
        await shot(out + '/' + mode + '-tilt-' + p + '.png');
      }

      data.reloads = [];
      for (let i = 0; i < 10; i++) {
        await ev('restore();aim(0,5.5)');
        await sleep(400);
        data.reloads.push(await ev('r.tableInfo()'));
      }
      console.log(data.reloads.map((x) => [x.geometries, x.textures]));
    }
  }
} finally {
  data.errors = events.filter(
    (e) => e.method === 'Runtime.exceptionThrown' || e.params.entry?.level === 'error' || e.params.type === 'error',
  );
  console.log('errors', data.errors.length, JSON.stringify(data.errors).slice(0, 500));
  writeFileSync(out + '/' + mode + '.json', JSON.stringify(data, null, 2));
  await browser.close();
}
