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
  if(set==='poses') {
    const ids = (file,type) => readFileSync('src/'+file+'.ts','utf8').split('export type '+type+' =')[1]
      .split(';')[0].split('\n').map(line=>line.split('//')[0]).join('').match(/'[a-z_]+'/g).map(s=>s.slice(1,-1));
    const base=ids('sim/types','PoseKind');
    const names=[...base,...ids('render/animation','AnimId'),...ids('render/anim_work','WorkAnimId'),
      'child','youth','adult','elder','wood','water','basket','stone'];
    const raw=readFileSync(resolve(out,'day.json'),'utf8');
    await evaluate('window.raw=""');
    for(let i=0;i<raw.length;i+=2000000)await evaluate('void(raw+='+JSON.stringify(raw.slice(i,i+2000000))+')');
    await run(async base=>{
      const world=(await import('/src/app/save.ts')).deserializeWorld(raw);
      // Inject only the animation selection in an isolated copy. Ordinary page captures use real decisions.
      const code=await (await fetch('/src/render/characters.ts')).text();
      const selection='const anim = animationOf(world, p, pose, conv)';
      if(!code.includes(selection))throw Error('Animation selector changed');
      const module=code.replaceAll('from "/','from "' + location.origin + '/')
        .replace(selection,'const anim = p.sampleAnim ?? animationOf(world, p, pose, conv)');
      const {CharacterRenderer}=await import(URL.createObjectURL(new Blob([module],{type:'text/javascript'})));
      const {TICKS_PER_YEAR}=await import('/src/sim/constants.ts');
      const chars=new CharacterRenderer(), villagers=new t.villagers.constructor(stage,chars);
      const pitch=.39, yaw=Math.PI/4;
      frame(1680,1040,245,pitch,yaw);
      window.sample=(batch,phase)=>{
        chars.resetWorld();
        const people=batch.map((anim,i)=>{
          const p=world.persons[i%world.persons.length];
          const age=({child:5,youth:14,adult:32,elder:72})[anim]??(/^(game|play|skip)/.test(anim)?7:28);
          const load=['water','wood','stone','basket'].includes(anim);
          const pose=base.includes(anim)?anim:anim.startsWith('walk')||load?'walk':'stand';
          const progress=phase?13:6;
          return {...p,pose,sampleAnim:load||['child','youth','adult','elder'].includes(anim)?pose:anim,
            x:16+i,y:18,px:16+i,py:18,heading:1.03,pheading:1.03,cartId:0,convId:0,
            birthTick:world.tick-age*TICKS_PER_YEAR,ageStartTick:undefined,inv:load?{[anim]:3}:{},
            activity:{kind:'rest',duration:24,cycle:1,progress,pprogress:progress,tx:16+i,ty:19,data:{}}};
        });
        const w={...world,persons:people,byId:new Map(world.byId),tick:world.tick+phase*7};
        for(const p of people)w.byId.set(p.id,p);
        chars.beginFrame(0,true);
        villagers.step(w,.5);
        for(const p of people)if(['walk','run','pull'].includes(p.pose)||p.sampleAnim==='skip'){
          p.x+=.13+phase*.23; p.px=p.x;
        }
        villagers.step(w,.5);
        villagers.lastPainted=null;
        const who=people.map((p,i)=>{
          const a=(i%6-2.5)*280/245,b=((Math.floor(i/6)-1.5)*260/245+.33)/Math.sin(pitch);
          return {p,x:(a+b)*Math.SQRT1_2,y:0,z:(b-a)*Math.SQRT1_2};
        });
        villagers.draw(who,{paint:true,close:true,pixelsPerUnit:245,seen:'test',night:0,inView:()=>true,
          distance:o=>-o.x-o.z,angles:()=>({yaw,pitch})});
        const data=[];
        for(const p of people){
          const pose=chars.drawPoses.get(p.id);
          if(pose.anim!==p.sampleAnim)throw Error('Wrong pose '+pose.anim);
        }
        for(const m of villagers.bodies.meshes){
          data.push(m.count,...m.instanceMatrix.array.slice(0,m.count*16),...m.instanceColor.array.slice(0,m.count*3),
            ...m.geometry.attributes.layer.array.slice(0,m.count));
        }
        if(!data.every(Number.isFinite))throw Error('Non-finite pose');
        return data;
      };
    },base);
    const frames=[];
    for(let i=0;i<names.length;i+=24){
      const batch=names.slice(i,i+24);
      for(const phase of [0,1]){
        frames.push(await run((b,p)=>sample(b,p),batch,phase));
        await save(i+'-'+phase);
      }
    }
    const result=JSON.stringify({names,frames});
    writeFileSync(resolve(out,mode+'-poses.json'),result);
    if(mode!=='old'&&readFileSync(resolve(out,'old-poses.json'),'utf8')!==result)throw Error('Pose placements changed');
    console.log(names.length,'samples, two phases',frames.map(f=>f.length));
  }
} finally { await browser.close() }
