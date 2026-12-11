// Renderer-only seasonal tree benchmark. Runs the production Scenery draw methods in headless Chrome.
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { launch } from './cdp.mjs';

const [url = 'http://127.0.0.1:5286/', out = 'viewer_evidence/tree-renderer-benchmark'] = process.argv.slice(2);
const output = resolve(out);
if (existsSync(output)) throw new Error('Refusing to overwrite benchmark output: ' + output);
mkdirSync(output, { recursive: true });
const browser = await launch({ port: 9351, width: 1440, height: 900 });
try {
  await browser.send('Page.navigate', { url });
  for (let i = 0; i < 100 && !await browser.evaluate('!!window.__game'); i++) await browser.sleep(100);
  const result = await browser.evaluate(`(async () => {
    const { Scenery } = await import('/src/render/scenery.ts');
    const scenery = new Scenery();
    const canvas = document.createElement('canvas');
    canvas.width = 4096; canvas.height = 4096;
    const ctx = canvas.getContext('2d', { alpha: false });
    const stats = values => {
      const s = [...values].sort((a,b)=>a-b);
      return { samples:s.length, median:s[Math.floor(s.length*.5)] ?? 0, p95:s[Math.floor(s.length*.95)] ?? 0, max:s.at(-1) ?? 0 };
    };
    const sizes = [1000, 10000, 50000], results = [];
    // Camera centred on the middle of each square synthetic forest in isometric coordinates.
    const camera = { x: 0, y: 0, zoom: 0.32 };
    const visible = (s, up=110) => {
      const sx=((s.x-s.y)*32-camera.x)*camera.zoom+720;
      const sy=((s.x+s.y+1)*16-camera.y)*camera.zoom+450;
      return sx > -50*camera.zoom && sx < 1440+50*camera.zoom && sy-up*camera.zoom < 900 && sy+40*camera.zoom > 0;
    };
    for (const count of sizes) {
      const dim = Math.ceil(Math.sqrt(count)); camera.y = dim*16;\n      const sources = Array.from({length:count},(_,i)=>({id:i+1,type:'tree',x:i%dim,y:Math.floor(i/dim),growth:1,variant:i%4,amount:0,max:0}));
      const world = { seed:'renderer-benchmark-seed', tick:180*24*60, W:dim, H:dim, settings:{dynamics:'simple'} };
      const run = (mode, includeLitter=true) => {
        const samples=[], visibleCounts=[];
        for(let pass=0;pass<11;pass++) {
          ctx.setTransform(.32,0,0,.32,2048,512);
          ctx.clearRect(-7000,-7000,14000,14000);
          const t=performance.now();
          if(mode==='canopy' || mode==='litter') {
            for(const s of sources) if(visible(s,mode==='litter'?0:110)) {
              if(mode==='canopy') scenery.drawSource(ctx,s,world.tick/60,0,world);
              else scenery.drawTreeLitter(ctx,s,world);
            }
          } else {
            const list=[];
            for(const s of sources) if(visible(s)) {
              const d=s.x+s.y+1;
              if(includeLitter && visible(s,0)) list.push({d,k:-1,s,id:s.id});
              list.push({d,k:0,s,id:s.id});
            }
            list.sort((a,b)=>a.d-b.d||a.id-b.id||a.k-b.k);
            for(const item of list) {
              if(item.k===-1) scenery.drawTreeLitter(ctx,item.s,world);
              else scenery.drawSource(ctx,item.s,world.tick/60,0,world);
            }
            visibleCounts.push(list.filter(x=>x.k===0).length);
          }
          const elapsed=performance.now()-t;
          if(pass>=3) samples.push(elapsed);
        }
        return {timing:stats(samples), visibleTreeCount:visibleCounts.length?visibleCounts[Math.floor(visibleCounts.length/2)]:null};
      };
      // Three warm-up passes, then eight timed samples per path.
      const canopy=run('canopy'), litter=run('litter');
      const combinedWithoutLitter=run('combined',false);
      const combinedWithLitter=run('combined',true);
      results.push({sourceCount:count,canopy,litter,combinedWithoutLitter,combinedWithLitter,cacheEntries:scenery.cache['map'].size});
    }
    return {browser:navigator.userAgent,viewport:{width:1440,height:900,dpr:1},camera,method:'Production Scenery.drawSource and drawTreeLitter methods; deterministic synthetic one-species tree field; three warm-up passes and eight timed passes per path; combined path scans all sources, applies the renderer visibility predicate, sorts using the renderer depth comparator, and draws visible trees. Paired combined runs isolate litter overhead. CPU submission timing, not GPU completion.',results};
  })()`);
  const report={generatedAt:new Date().toISOString(),url,result};
  writeFileSync(resolve(output,'results.json'),JSON.stringify(report,null,2));
  console.log(JSON.stringify(report,null,2));
} finally { await browser.close(); }
