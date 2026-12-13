import {launch} from './cdp.mjs';
import {mkdirSync,writeFileSync} from 'node:fs';

const out='viewer_evidence/world-menu-scroll';
mkdirSync(out,{recursive:true});
const browser=await launch({port:9365,width:390,height:844});
const results=[];
const check=(name,pass,detail='')=>{results.push({name,pass:!!pass,detail});console.log(`${pass?'PASS':'FAIL'} ${name}${detail?': '+detail:''}`);};
const inspect=()=>`(()=>{const m=document.querySelector('#lw-world-menu');const s=m?.querySelector('.wm-io button');const mr=m?.getBoundingClientRect();const sr=s?.getBoundingClientRect();return {found:!!m,hidden:m?!!m.hidden:true,active:document.activeElement?.id||'',clientHeight:m?.clientHeight||0,scrollHeight:m?.scrollHeight||0,scrollTop:m?.scrollTop||0,overflowY:m?getComputedStyle(m).overflowY:'',footerPosition:m?getComputedStyle(m.querySelector('.wm-io')).position:'',menuTop:mr?.top||0,menuBottom:mr?.bottom||0,saveTop:sr?.top||0,saveBottom:sr?.bottom||0}})()`;
try{
 await browser.send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
 await browser.send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:1});
 await browser.send('Page.navigate',{url:process.argv[2]??'http://127.0.0.1:4173/'});
 let ready=false;
 for(let i=0;i<40;i++){ready=await browser.evaluate(`!!document.querySelector('#lw-world-menu')&&!!document.querySelector('.seedchip')`);if(ready)break;await browser.sleep(250);}
 check('application UI mounts',ready);
 if(!ready)throw new Error('world menu UI did not mount');
 await browser.evaluate(`document.querySelector('.seedchip').click()`);
 await browser.sleep(250);
 let m=await browser.evaluate(inspect());
 check('world menu opens',m.found&&!m.hidden);
 check('mobile menu does not force the seed keyboard open',m.active!=='lw-seed-input',`active element: ${m.active||'none'}`);
 check('menu has a real scroll area',m.overflowY==='auto'&&m.scrollHeight>m.clientHeight,`scrollHeight ${m.scrollHeight}, clientHeight ${m.clientHeight}, overflow ${m.overflowY}`);
 check('save controls remain visible at the bottom',m.saveTop>=m.menuTop&&m.saveBottom<=m.menuBottom+1,`save ${Math.round(m.saveTop)}-${Math.round(m.saveBottom)}, menu ${Math.round(m.menuTop)}-${Math.round(m.menuBottom)}`);
 await browser.shot(`${out}/mobile-menu.png`);
 await browser.send('Emulation.setDeviceMetricsOverride',{width:390,height:500,deviceScaleFactor:1,mobile:true});
 await browser.sleep(250);
 m=await browser.evaluate(inspect());
 check('menu fits a keyboard-reduced viewport',m.clientHeight<=420,`clientHeight ${m.clientHeight}`);
 check('save controls remain visible with reduced viewport',m.saveTop>=m.menuTop&&m.saveBottom<=m.menuBottom+1,`save ${Math.round(m.saveTop)}-${Math.round(m.saveBottom)}, menu ${Math.round(m.menuTop)}-${Math.round(m.menuBottom)}`);
 await browser.evaluate(`(()=>{const m=document.querySelector('#lw-world-menu');m.scrollTop=m.scrollHeight})()`);
 await browser.sleep(100);
 m=await browser.evaluate(inspect());
 check('menu can scroll to lower sections',m.scrollTop>0,`scrollTop ${m.scrollTop}`);
 check('save controls stay visible while scrolling',m.saveTop>=m.menuTop&&m.saveBottom<=m.menuBottom+1,`save ${Math.round(m.saveTop)}-${Math.round(m.saveBottom)}, menu ${Math.round(m.menuTop)}-${Math.round(m.menuBottom)}`);
 await browser.shot(`${out}/keyboard-sized-menu.png`);
 check('no uncaught page exceptions',!browser.events.some(e=>e.method==='Runtime.exceptionThrown'));
 writeFileSync(`${out}/report.json`,JSON.stringify(results,null,2));
 if(results.some(r=>!r.pass))process.exitCode=1;
}finally{await browser.close();}
