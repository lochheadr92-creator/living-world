import { launch } from './cdp.mjs';
const b = await launch({ port: 9384, width: 1280, height: 800 });
try {
  await b.send('Page.navigate', { url: 'http://127.0.0.1:5274/' });
  await b.sleep(2500);
  const r = await b.evaluate(`(async()=>{
    const [{Scenery},{createWorld},{currentWorldSettings},{DAY}] = await Promise.all([
      import('/src/render/scenery.ts'), import('/src/sim/factory.ts'), import('/src/sim/profiles.ts'), import('/src/sim/constants.ts')
    ]);
    const world = createWorld(currentWorldSettings('normal','seasonal-tree-benchmark'));
    world.tick = 7.2 * DAY;
    const scene = new Scenery();
    const canvas = document.createElement('canvas'); canvas.width=1280; canvas.height=800;
    const ctx = canvas.getContext('2d');
    const source = (i)=>({ent:'source',id:i,type:'tree',x:(i%80),y:(Math.floor(i/80)%80),item:'wood',amount:5,max:5,reserved:0,regrowEvery:0,regrowTimer:0,variant:i%4,growth:1,solid:true,lastTaker:0,lastTakeTick:0});
    const result={};
    for(const n of [1000,10000,50000]){
      const trees=Array.from({length:n},(_,i)=>source(i));
      const samples=[];
      for(let pass=0;pass<4;pass++){
        ctx.clearRect(0,0,1280,800);
        const t=performance.now();
        for(let i=0;i<n;i++) scene.drawSource(ctx,trees[i],pass*0.016,0.2,world);
        samples.push(performance.now()-t);
      }
      result[n]={medianMs:+samples.slice(1).sort((a,b)=>a-b)[1].toFixed(2),samples:samples.map(x=>+x.toFixed(2))};
    }
    return result;
  })()`);
  console.log(JSON.stringify(r));
} finally { await b.close(); }
