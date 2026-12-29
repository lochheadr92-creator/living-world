import { launch } from '../../scripts/browser/cdp.mjs';
import {readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
const [mode,out,url='http://localhost:5291/']=process.argv.slice(2);
const browser=await launch({port:9567,profile:resolve(out,'chrome-'+Date.now())});
const {evaluate:ev,send,sleep,events,shot}=browser;
const data={mode,frames:[]};
try{
 await send('Runtime.enable');await send('Log.enable');
 await send('Emulation.setDeviceMetricsOverride',{width:1440,height:900,deviceScaleFactor:1,mobile:false});
 await send('Page.navigate',{url:url+'?people=10'+(mode==='old'?'&models=old':'')});
 for(let i=0;i<100&&!await ev('!!window.__renderer');i++)await sleep(150);
 await sleep(900);
 data.gpu=await ev(`(()=>{window.g=__game;g.setPlaying(false);window.r=__renderer;window.t=r.table;const gl=t.gl.getContext();return gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL)})()`);
 console.log(data.gpu);
 if(mode==='prod'){console.log(await ev('r.tableInfo()'),await ev('performance.getEntriesByType("resource").filter(e=>e.name.includes("models/")).map(e=>e.name)'))}
 else{
 await ev(`(async()=>{window.iso=await import('/src/render/iso.ts');window.save=await import('/src/app/save.ts');document.querySelector('#ui').style.visibility='hidden';window.aim=(a,z,x=38.8,y=44.25,p=30)=>{iso.setView(a*Math.PI/2,p*Math.PI/180);let c=iso.project(x,y);g.fly=null;g.camera={x:c.sx,y:c.sy,zoom:z}};window.restore=()=>{let w=save.deserializeWorld(raw);g.restoreWorld(w,w.settings);g.setPlaying(false)}})()`);
 for(const time of ['day','night']){
 const raw=readFileSync(out+'/'+time+'.json','utf8');
 await ev('window.raw=""');
 for(let i=0;i<raw.length;i+=2000000)await ev('void(raw+='+JSON.stringify(raw.slice(i,i+2000000))+')');
 await ev('restore()');await sleep(1000);
 for(const z of [.3,1,5.5])for(let a=0;a<4;a++){
 await ev('aim('+a+','+z+')');await sleep(220);
 const label=time+'-'+z+'-'+a;
 const rec=await ev(`({cam:g.camera,tick:g.world.tick,info:r.tableInfo(),fault:g.fault,parts:[7937,1024].map(id=>t.maps.buildings.get(id)?.userData.body.children.map(o=>o.name).filter(Boolean))})`);
 if(rec.fault)throw Error(JSON.stringify(rec.fault));
 if(!a&&time==='day'){
 rec.ms=await ev(`new Promise(done=>{let prev,dt=[];function frame(now){if(prev)dt.push(now-prev);prev=now;if(dt.length<190)return requestAnimationFrame(frame);done(dt.slice(10).sort((a,b)=>a-b))}requestAnimationFrame(frame)})`);
 console.log(label,rec.ms[89],rec.ms[170],rec.info,rec.parts);
 }
 data.frames.push({label,...rec});
 await shot(out+'/'+mode+'-'+label+'.png');
 }
 await ev('aim(0,5.5,38.5,42.5,40)');await sleep(250);await shot(out+'/'+mode+'-'+time+'-fire.png');
 for(let j=0;j<10;j++){await ev('g.stepOnce()');await sleep(45)}
 data[time]=await ev('[g.world.tick,g.stateHash]');console.log(data[time]);
 }
 if(mode==='new'){
 data.reloads=[];
 for(let i=0;i<10;i++){await ev('restore();aim(0,5.5)');await sleep(400);data.reloads.push(await ev('r.tableInfo()'))}
 console.log(data.reloads.map(x=>[x.geometries,x.textures]));
 }
 }
}finally{
 data.errors=events.filter(e=>e.method==='Runtime.exceptionThrown'||e.params.entry?.level==='error'||e.params.type==='error');
 console.log('errors',data.errors.length,JSON.stringify(data.errors).slice(0,500));
 writeFileSync(out+'/'+mode+'.json',JSON.stringify(data,null,2));await browser.close()
}
