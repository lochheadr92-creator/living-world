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
      c.position.set(Math.sin(yaw)*Math.cos(pitch)*36,36*Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch)*36);
      c.lookAt(0,0,0); c.updateProjectionMatrix();
    };
    window.render = () => { t.gl.render(scene,c); return t.gl.domElement.toDataURL() };
    window.models=await import((await (await fetch('/src/render3d/scene/table.js')).text()).match(/"(\/src\/render3d\/scene\/models.js[^"]*)"/)[1]);
  });
  if (mode !== 'old') {
    const expected=Object.keys(JSON.parse(readFileSync('public/models/manifest.json','utf8')).models).length*2;
    for(let i=0;i<150 && await evaluate('models.modelCount()')!==expected;i++) await sleep(150);
    if(await evaluate('models.modelCount()')!==expected) throw Error('Incomplete models');
  }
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
      frame(1680,1040,184,pitch,yaw);
      const b= villagers.bodies, take=b.take.bind(b);
      let placements;
      b.take=(...args)=>{
        placements.push([args,b.model]);
        take(...args);
      };
      window.sample=(batch,phase)=>{
        placements=[];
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
          const a=(i%6-2.5)*280/184,b=((Math.floor(i/6)-1.5)*260/184+.38)/Math.sin(pitch);
          return {p,x:(a+b)*Math.SQRT1_2,y:0,z:(b-a)*Math.SQRT1_2};
        });
        villagers.draw(who,{paint:true,close:true,pixelsPerUnit:184,seen:'test',night:0,inView:()=>true,
          distance:o=>-o.x-o.z,angles:()=>({yaw,pitch})});
        if (new URLSearchParams(location.search).get('models') !== 'old' && !b.level) throw Error('Missing skin');
        for(const p of people){
          const pose=chars.drawPoses.get(p.id);
          if(pose.anim!==p.sampleAnim)throw Error('Wrong pose '+pose.anim);
        }
        if(b.level) {
          if(b.tailor.count!==people.length) throw Error('Missing figure');
          const {data,capacity}=b.tailor;
          if(!data.every(Number.isFinite))throw Error('Non-finite skin');
          for(const [i,[args,m]] of placements.entries()){
            const at=i*data.length/capacity;
            for(const side of [0,1]) {
              for(const [bone,x,y,goal] of [[2+side*2,side?1.52:-1.52,.93,m.arms[side][2]],
                  [5+side*2,0,-.5,m.legs[side][1]],[6+side*2,0,-1,m.legs[side][2]]]) {
                const offset=at+bone*16;
                const loc=[0,1,2].map(j=>data[offset+j]*x+data[offset+4+j]*y+data[offset+12+j]);
                const a=m.heading+Math.PI/4,d=(goal[2]-m.base[2])*32,u=goal[0]-m.base[0];
                const target=[Math.sin(a)*u-Math.cos(a)*d,d*.5-goal[1]+m.base[1],Math.cos(a)*u+Math.sin(a)*d];
                if(target.some((v,j)=>Math.abs(v-loc[j]*10*m.scale)>.001)) throw Error('Joint drift '+bone);
              }
            }
          }
        }
        return placements;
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
    writeFileSync(resolve(out,mode+'-rig.json'),result);
    if(mode!=='old'&&readFileSync(resolve(out,'old-rig.json'),'utf8')!==result)throw Error('Pose placements changed');
    console.log(names.length,'samples, two phases',frames.map(f=>f.length));
  }
  if(set==='portrait') {
    await run(()=>{
      // Standalone fitting samples. Match the supplied palette and clothing without changing any world.
      const b=new t.villagers.bodies.constructor(stage);
      window.fit=(angle,pitch)=>{
        frame(1160,780,895,pitch,angle);
        b.begin(895);
        for(const male of [false,true]){
          const f=(x,y,z)=>[x,16*z/32-y,z/32];
          const m={base:f(0,0,0),hip:f(0,10.2,0),shoulder:f(0,20.6,0),head:f(0,25.9,.46),
            scale:1,heading:Math.PI/4,build:1,headScale:1,belly:0,eyes:1,mouth:0,ornament:male?2:1,
            cut:0,hairStyle:0,hat:0,cloak:0,hood:0,belt:male?1:0,apron:male?0:1,
            shirt:male?'#6f8f56':'#4f7f9e',pants:'#5c4a3a',hair:male?'#6b4229':'#8c3f1f',
            skin:male?'#e0a883':'#c98e66',accent:male?'#e4572e':'#3fb6ac',arms:[],legs:[]};
          for(const sign of [-1,1]){
            m.arms.push([f(4.52*sign,20,0),f(6.13*sign,15.87,.37),male&&sign>0?f(6.64,10.41,2):f(3.43*sign,15.12,5.16)]);
            m.legs.push([f(2.39*sign,10.2,0),f(2.48*sign,5.3,.46),f(2.42*sign,0,.49*sign)]);
          }
          b.atlas.begin(true);b.atlas.add(m);
          const offset=male?.292:-.292;
          b.take(offset*Math.cos(angle),-.363,-offset*Math.sin(angle),-Math.PI/4,male?'m':'f');
        }
        b.end();
      };
    });
    for(let i=0;i<4;i++){
      await run(i=>fit(-.19+i*Math.PI/2,.35),i);
      await save(i);
    }
  }
  if(set==='buildings') {
    const names=await run(async ()=>{
      const source=await (await fetch('/src/render3d/scene/table.js')).text();
      const st=await import(source.match(/"(\/src\/render3d\/scene\/structures.js[^"]*)"/)[1]);
      const {BUILD_DEF}=await import('/src/sim/constants.ts');
      const names=Object.keys(BUILD_DEF);
      const placed=[];
      const pitch=.48;
      frame(2160,2100,99,pitch);
      window.lineup=(angle,level,old)=>{
        for(const g of placed)stage.remove(g);
        for(const [i,type] of names.entries()){
          const {w,h}=BUILD_DEF[type];
          const b={id:i+1,type,w,h,x:-w/2,y:-h/2,condition:100,store:{items:{}},fuel:0};
          const ctx={ground:()=>0,dusk:false,occupied:new Map(),still:true,lifted:0,dt:1};
          const g=st.makeBuilding(b,'#437574',level);
          if(!old&&!g.getObjectByName('body'))throw Error('Fallback for '+type);
          g.traverse(o=>{if(o.isMesh&&o.userData.entity!==b.id)throw Error(type+' entity')});
          st.updateBuilding(g,b,t.world,ctx);
          g.rotation.y=angle;
          g.position.set((i%5-2)*432/99,0,((Math.floor(i/5)-2)*420/99+.67)/Math.sin(pitch));
          stage.add(g);placed.push(g);
        }
      };
      window.rackTest=filled=>{
        for(const g of placed)stage.remove(g);
        const b={id:1,type:'food_rack',w:2,h:2,x:-1,y:-1,condition:100,store:{items:filled?{fish:2}:{}}};
        const g=st.makeBuilding(b,'#437574','near');
        st.updateBuilding(g,b,t.world,{ground:()=>0,still:true,dt:1});
        if(g.userData.body.userData.hung.visible!==filled)throw Error('Rack state');
        g.position.y=-.36;stage.add(g);placed.push(g);
        frame(660,370,310,.41,.32);
      };
      return names;
    });
    writeFileSync(resolve(out,'building-order.json'),JSON.stringify(names));
    for(const level of ['near','far'])for(let i=0;i<4;i++){
      await run((i,level,old)=>lineup(i*Math.PI/2-.47,level,old),i,level,mode==='old');
      await save(level+i);
    }
    for(const filled of [false,true]){
      await run(value=>rackTest(value),filled);
      await save('rack'+filled);
    }
  }
  if (set === 'farm') {
    await run(async () => {
      const src = await (await fetch('/src/render3d/scene/table.js')).text();
      const load = name => import(src.split('"').find(s => s.startsWith('/src/render3d/scene/' + name + '.js')));
      const { makeAnimal, poseAnimal } = await load('folk');
      const old = await load('structures'), { makeWares } = await load('wares');
      frame(1550, 415, 220, .32, 0);
      for (const [i, type] of ['wolf','deer','cow','goat','sheep','pig','chicken'].entries()) {
        const animal = makeAnimal(type, i, models.detail(type, 236));
        poseAnimal(animal, { x:(i-3)*.935-.08, y:-.31, z:0, heading:.39, time:0 });
        stage.add(animal);
      }
      window.props = () => {
        stage.remove(...stage.children.slice(2));
        frame(1550, 676, 259, .72);
        const stock = { wood:3, stone:1, grain:2, water:1 };
        [['plot',{state:'tilling',progress:.55}], ['plot',{state:'growing',progress:.61}],
         ['plot',{state:'ripe',progress:1}], ['site',{w:1,h:1,work:65,workTotal:100,delivered:stock}],
         ['grave',{}], ['cart',{load:{}}], ['cart',{load:stock}], ['pile',{items:stock}],
         ['pile',{items:{},carcass:true}], ['site',{w:1,h:1,work:0,workTotal:100,delivered:{}}]]
          .forEach(([kind, e], i) => {
            e.id = i;
            const obj = models.detail('wares', 259) ? makeWares(kind,e,'near') :
              old['make'+kind[0].toUpperCase()+kind.slice(1)](e);
            obj.position.set((i%5-2)*1.15,-.16,i<5?-.81:.88);
            obj.rotation.y = kind==='cart' ? -.48 : .12;
            stage.add(obj);
          });
      };
    });
    await save('animals');
    await run(()=>stage.children.slice(2).forEach(o=>{o.rotation.y+=Math.PI}));
    await save('reverse');
    await run(()=>props());
    await save('props');
    if (mode === 'refined') {
      await run(async () => {
        stage.remove(...stage.children.slice(2));
        const src = await (await fetch('/src/render3d/scene/table.js')).text();
        const { makeWares } = await import(src.split('"').find(s => s.startsWith('/src/render3d/scene/wares.js')));
        frame(1500, 825, 134, .57);
        ['house','house','house','house','house','paddock','well','kiln'].forEach((type,i) => {
          const size = type === 'paddock' ? 3 : 2;
          const delivered = i < 5 ? {bricks:2,planks:2} : i === 5 ? {wood:1} : {stone:2};
          const obj = makeWares('site',{type,id:i,w:size,h:size,delivered,work:[0,25,60,90,48,83,55,87][i],workTotal:100},'near');
          obj.position.set((i%4-1.5)*2.73,-.36,i<4?-2:2);
          obj.rotation.y = -.18;
          stage.add(obj);
        });
      });
      await save('sites');
      await run(() => {
        stage.remove(...stage.children.slice(2));
        frame(1500, 560, 690, .53);
        'planks bricks iron charcoal ore clay eggs bread berries fruit fish cheese milk beer flour hay wool cloth tool basket'.split(' ').forEach((name,i) => {
          const mesh = models.modelPart('supplies','near',name).clone();
          mesh.position.set((i%5-2)*.411,-.076,(Math.floor(i/5)-1.5)*.38);
          mesh.rotation.y = -.36;
          stage.add(mesh);
        });
      });
      await save('goods');
    }
    await run(async () => {
      const { icon } = await import('/src/ui/icons.ts');
      const canvas = document.createElement('canvas');
      const keys = ('home cart wood stone grain water sun rain berries fruit bread cheese meat fish egg milk ' +
        'basket beer flour seeds jar clay ore iron planks bricks charcoal handles saw hammer axe pick ' +
        'garment blanket wool leather shoes gloves hay toy sprout leaf paw cloud moon storm clock flame ' +
        'house kiln granary hall anvil spear hoe rod trap net bedding offcuts fibre stock_feed bacon hide').split(' ');
      canvas.width = 800; canvas.height = 160*Math.ceil(keys.length/8);
      const ctx = canvas.getContext('2d');
      for (const [index, key] of keys.entries()) {
        const i = index%8, row = 160*Math.floor(index/8);
        for (const [j, size] of [56,16].entries()) {
          ctx.fillStyle = j ? '#efe0be' : '#342c26';
          ctx.fillRect(100*i, row+100*j, 100, j ? 60 : 100);
          const img = new Image();
          const svg = icon(key, size).firstElementChild;
          svg.setAttribute('color', j ? '#342c26' : '#efe0be');
          img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg.outerHTML);
          await img.decode();
          ctx.drawImage(img, 100*i+(100-size)/2, row+100*j+22);
        }
      }
      window.render = () => canvas.toDataURL();
    });
    await save('icons');
  }
} finally { await browser.close() }
