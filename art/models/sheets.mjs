// View-only contact sheets. Use the dev renderer and copies of records, never step these fixtures.
import { launch } from '../../scripts/browser/cdp.mjs';
import { resolve } from 'node:path';
import { readFileSync, writeFileSync } from 'node:fs';

const [set, mode, out] = process.argv.slice(2);
const browser = await launch({ port: 9568, profile: resolve(out, 'sheet-' + Date.now()) });
const { evaluate, send, sleep } = browser;
const run = (fn, ...args) => evaluate('(' + fn + ')(...' + JSON.stringify(args) + ')');
const save = async name => {
  const image = await evaluate('render()');
  writeFileSync(resolve(out, mode + '-' + set + '-' + name + '.png'), Buffer.from(image.split(',')[1], 'base64'));
};
try {
  await send('Page.navigate', { url: 'http://localhost:5291/?people=24&seed=Cinder&models=' + mode });
  for (let i=0; i<100 && !(await evaluate('!!window.__renderer?.table?.world')); i++) await sleep(150);
  await sleep(1800);
  await run(async () => {
    __game.setPlaying(false);
    const t = window.t = __renderer.table;
    t.frame = () => {};
    const scene = window.stage = new t.scene.constructor();
    scene.background = t.sky.bg.clone().set('#dfd7bf');
    const sun = t.sky.sun.clone();
    sun.position.set(-4,8,5);
    sun.color.set('#fff3df'); sun.intensity=2.2;
    sun.castShadow = false;
    const hemi = t.sky.hemi.clone();
    hemi.intensity=1.6; hemi.color.set('#d6e6ff'); hemi.groundColor.set('#9a7c54');
    scene.add(sun,hemi);
    const c = t.camera.clone();
    window.frame = (width,height,unit,pitch=.45,yaw=0) => {
      t.gl.setPixelRatio(1);
      t.gl.setSize(width,height,false);
      c.right=width/unit/2; c.left=-c.right; c.top=height/unit/2; c.bottom=-c.top;
      c.position.set(Math.sin(yaw)*Math.cos(pitch)*12,12*Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch)*12);
      c.lookAt(0,0,0); c.updateProjectionMatrix();
    };
    window.render = () => { t.gl.render(scene,c); return t.gl.domElement.toDataURL() };
    window.models=await import((await (await fetch('/src/render3d/scene/table.js')).text()).match(/"(\/src\/render3d\/scene\/models.js[^"]*)"/)[1]);
  });
  console.log('loaded',await evaluate('models.modelCount()'));
  if(set==='grove') {
    await run(async () => {
      const { hash2 } = await import('/src/render3d/scene/util.js');
      const n = new t.nature.constructor(stage,false);
      frame(1800,1660,250);
      window.plants=(name,blend,level)=>{
        const list=[];
        for(let i=0;i<20;i++){
          let id=i+1;
          while(Math.floor(hash2(id,7)*3)!==i%5%3)id++;
          const type = ['tree','tree','berry_bush',['rock','outcrop','ore_vein','fruit_tree','rock'][i%5]][Math.floor(i/5)];
          list.push({id,type,variant:i<5?1:0,amount:i===4||i===13?0:i===12?4:9,max:9,growth:i===3?.32:1,told:i%5===4&&i!==4,
            x:(i%5-2)*1.43-.5-(hash2(id,1)-.5)*.36,y:(Math.floor(i/5)-1.5)*3.36+1.28-.5-(hash2(id,2)-.5)*.36});
        }
        n.draw(list,[],{name,blend},()=>0,level);
      };
    });
    for(const [name,blend,level='near'] of [['spring',0],['summer',0],['summer',.5],['autumn',0],['winter',0],['summer',0,'far']]){
      await evaluate('plants('+JSON.stringify(name)+','+blend+',"'+level+'")');
      await save(name+blend+level);
    }
  }
} finally { await browser.close() }
