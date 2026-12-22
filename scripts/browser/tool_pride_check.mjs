import {launch} from './cdp.mjs';
import {createServer} from 'vite';
const server=await createServer({server:{port:5397,strictPort:true,host:'127.0.0.1'}});
await server.listen();
let browser;
try {
 browser=await launch({port:9473});
 await browser.send('Page.navigate',{url:'http://127.0.0.1:5397/?people=10'});
 for(let i=0;i<120;i++){
   await browser.sleep(1000);
   if(await browser.evaluate('!!window.__game'))break;
 }
 console.log(await browser.evaluate(`(async()=>{
 const {createWorld}=await import('/src/sim/factory.ts');
 const {currentWorldSettings}=await import('/src/sim/profiles.ts');
 const {stepWorld}=await import('/src/sim/world.ts');
 const w=createWorld(currentWorldSettings('normal','meadow',{immigration:true}));
 for(let i=0;i<1109;i++)stepWorld(w);
 const p=w.persons.find(x=>x.id===1018);
 const g=window.__game;g.setPlaying(false);g.restoreWorld(w,w.settings);g.setPlaying(false);g.select(p.id);g.flyTo(p.x,p.y);
 return [p.name,p.activity?.kind,p.mood];
 })()`));
 await browser.sleep(1000);
 await browser.evaluate(`document.querySelector('.depth-btn')?.click()`);
 await browser.sleep(1000);
 const row=await browser.evaluate(`(()=>{
 const el=[...document.querySelectorAll('.thought')].find(t=>t.textContent.includes('Finished making'));
 if(!el)return document.body.innerText.slice(-500);
 el.scrollIntoView({block:'center'});
 return [el.innerText,el.clientWidth,el.scrollWidth,el.getBoundingClientRect().height];
 })()`);
 console.log(row);
 await browser.shot('assessment_out/mood-inspector.png');
 if(!Array.isArray(row)||!row[3]||row[2]>row[1])throw Error('Check inspector');
}finally{await browser?.close();await server.close()}
