
import assert from 'node:assert/strict';
import { launch } from './cdp.mjs';
const b=await launch({port:19395,profile:process.argv[2]});
try {
 await b.send('Page.navigate',{url:process.argv[3] ?? 'http://127.0.0.1:5391/'});
 await b.sleep(1200);
 assert(await b.evaluate("!!window.__game"));
 await b.evaluate("document.querySelector('.dir-toggle').click()");
 for (const [w,h,compact] of [[412,843,true],[867,388,true],[1440,900,false]]) {
   await b.send('Emulation.setDeviceMetricsOverride',{width:w,height:h,deviceScaleFactor:1,mobile:compact});
   await b.evaluate(`(() => {
     const vars = '';
     const style = document.documentElement.style;
     const edges = ['top', 'right', 'bottom', 'left'];
     const sizes = innerWidth < 600 ? [26, 0, 28, 0] : innerHeight < 620 ? [22, 24, 0, 14] : [0, 0, 0, 0];
     edges.forEach((edge, i) => style.setProperty('--safe-area-inset-' + edge, sizes[i] + 'px'));
   })()`);
   await b.sleep(1300);
   await b.evaluate("document.querySelector('#ui').dataset.personDepth !== 'full' && document.querySelector('.depth-btn').click()");
   await b.sleep(500);
   const check=await b.evaluate(`(()=>{
     const ui=document.querySelector('#ui');
     const caption=document.querySelector('.dir-caption');
     if (caption.hidden) return {captionMissing:true};
     const q=s=>document.querySelector(s), rect=e=>e.getBoundingClientRect().toJSON();
     const p=window.__game.world.persons.find(p=>p.alive);
     const panel=q('.insp');
     return {viewport:[innerWidth,innerHeight],ui:rect(ui),caption:rect(caption), body:rect(q('.dir-body')),
     hud:[...document.querySelectorAll('.dock-top .pill')].map(rect),rail:rect(q('.rail')),panel:rect(panel),
     actions:rect(q('.dir-actions')), selected:window.__game.selectedId, available:!!p,depth:ui.dataset.personDepth};
   })()`);
   console.log(JSON.stringify(check));
   assert(!check.captionMissing, 'real Director caption did not appear');
   assert.equal(check.depth, 'full');
   const {ui,caption,body,rail,panel,actions,hud}=check;
   assert(caption.left >= ui.left && caption.right <= ui.right && caption.top >= ui.top && caption.bottom <= ui.bottom);
   assert(body.width >= 125);
   const hits=(x,y)=> x.left < y.right-1 && x.right > y.left+1 && x.top < y.bottom-1 && x.bottom > y.top+1;
   if (compact) {
     assert(!hits(caption,panel),'caption intersects inspector');
     assert(!hits(caption,rail),'caption intersects viewer rail');
     assert(!hits(panel,rail),'rail intersects inspector');
     assert(hud.every(x=>!hits(caption,x)),'caption intersects HUD');
     assert(actions.bottom<=caption.bottom+1,'actions exceed card');
   }
 }
} finally { await b.close() }

