import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { launch } from './cdp.mjs';

const output = resolve('viewer_evidence/tree-litter-diagnostics');
mkdirSync(output, { recursive: true });
const browser = await launch({ port: 9352, width: 1440, height: 900 });
try {
  await browser.send('Page.navigate', { url: 'http://127.0.0.1:5286/' });
  for (let i = 0; i < 100 && !await browser.evaluate('!!window.__game'); i++) await browser.sleep(100);
  const result = await browser.evaluate(`(async () => {
    const { Scenery } = await import('/src/render/scenery.ts');
    const { leafLitterSprite, blit } = await import('/src/render/sprites.ts');
    const { hashString } = await import('/src/sim/rng.ts');
    const scenery = new Scenery();
    const canvas = document.createElement('canvas');
    canvas.width = 4096; canvas.height = 4096;
    const ctx = canvas.getContext('2d', { alpha: false });
    const sizes = [1000, 10000, 50000];
    const stats = xs => { const a=[...xs].sort((x,y)=>x-y); return {median:a[Math.floor(a.length/2)]??0,p95:a[Math.floor(a.length*.95)]??0,max:a.at(-1)??0}; };
    const time = fn => { const out=[]; for(let p=0;p<14;p++){const t=performance.now();fn();const d=performance.now()-t;if(p>=4)out.push(d);} return stats(out); };
    const seed='renderer-benchmark-seed', seedHash=hashString(seed), tick=180*24*60;
    const world={seed,tick,W:300,H:300,settings:{dynamics:'simple'}};
    const camera={x:0,y:0,zoom:.32};
    const visible=(s,up=110)=>{const sx=((s.x-s.y)*32-camera.x)*camera.zoom+720;const sy=((s.x+s.y+1)*16-camera.y)*camera.zoom+450;return sx>-50*camera.zoom&&sx<1440+50*camera.zoom&&sy-up*camera.zoom<900&&sy+40*camera.zoom>0;};
    const results=[];
    for(const count of sizes){
      const dim=Math.ceil(Math.sqrt(count)); camera.y=dim*16;
      const sources=Array.from({length:count},(_,i)=>({id:i+1,type:'tree',x:i%dim,y:Math.floor(i/dim),growth:1,variant:i%4,amount:0,max:0}));
      const visibleTrees=sources.filter(s=>visible(s,0));
      const active=visibleTrees.filter(s=>scenery.treeSeasonCache.get(s.id,tick,seedHash).litter>.015);
      const n=active.length;
      const positions=active.map(s=>({s,x:(s.x-s.y)*32,y:(s.x+s.y+1)*16}));
      // Warm all sprite/cache paths before timing.
      for(const q of positions){const a=scenery.treeSeasonCache.get(q.s.id,tick,seedHash);leafLitterSprite(scenery.cache,a.litterVariant,a.palette);}
      const sprite=leafLitterSprite(scenery.cache,0,0);
      const base=(fn)=>time(()=>{for(let i=0;i<n;i++)fn(positions[i],i);});
      const noOp=base(()=>{});
      const appearance=base((q)=>scenery.treeSeasonCache.get(q.s.id,tick,seedHash));
      const spriteLookup=base((q)=>{const a=scenery.treeSeasonCache.get(q.s.id,tick,seedHash);leafLitterSprite(scenery.cache,a.litterVariant,a.palette);});
      const drawImageOnly=base((q)=>ctx.drawImage(sprite.canvas,q.x-29,q.y-12,58,25));
      const alphaAndDraw=base((q)=>{ctx.globalAlpha=.88;ctx.drawImage(sprite.canvas,q.x-29,q.y-12,58,25);ctx.globalAlpha=1;});
      const actual=base((q)=>scenery.drawTreeLitter(ctx,q.s,world));
      const listBuildSort=time(()=>{const list=[];for(const q of positions)list.push({d:q.s.x+q.s.y+1,k:-1,id:q.s.id});list.sort((a,b)=>a.d-b.d||a.id-b.id||a.k-b.k);});
      const combined=time(()=>{const list=[];for(const q of positions){list.push({d:q.s.x+q.s.y+1,k:-1,id:q.s.id,s:q.s});list.push({d:q.s.x+q.s.y+1,k:0,id:q.s.id,s:q.s});}list.sort((a,b)=>a.d-b.d||a.id-b.id||a.k-b.k);for(const it of list)if(it.k===-1)scenery.drawTreeLitter(ctx,it.s,world);});
      results.push({sourceCount:count,visibleTreeCount:visibleTrees.length,activeLitterTreeCount:n,measurementsMs:{loopNoOp:noOp,appearanceLookup:appearance,spriteLookup,singleDrawImage:drawImageOnly,alphaPlusDrawImage:alphaAndDraw,productionDrawTreeLitter:actual,extraDrawableBuildAndSort:listBuildSort,extraDrawableBuildSortAndProductionDraw:combined},spriteCacheEntries:scenery.cache.map.size,treeAppearanceCacheEntries:scenery.treeSeasonCache.size});
    }
    return {browser:navigator.userAgent,viewport:{width:1440,height:900,dpr:1},tick,method:'Warm-cache component isolation using production TreeSeasonVisualCache, leafLitterSprite, and Scenery.drawTreeLitter; 10 timed samples after 4 warmups; CPU submission only.',results};
  })()`);
  const report={generatedAt:new Date().toISOString(),result};
  writeFileSync(resolve(output,'results.json'),JSON.stringify(report,null,2));
  console.log(JSON.stringify(report,null,2));
} finally { await browser.close(); }
