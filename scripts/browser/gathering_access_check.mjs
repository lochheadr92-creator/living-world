// STAGED browser regression: real walks, real admission, real conversation/recovery.
// It is separate evidence from ordinary autonomous population measurement.
import { existsSync, mkdirSync, writeFileSync, readFileSync, readdirSync } from 'node:fs';
import { resolve, join, sep, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import { createHash, randomUUID } from 'node:crypto';
import { createServer } from 'node:net';
import { spawn } from 'node:child_process';
import { launch } from './cdp.mjs';

const root = resolve(process.cwd()), output = resolve(process.argv[2] ?? join(tmpdir(), 'gathering-'+randomUUID()));
if (resolve(fileURLToPath(new URL('../..', import.meta.url))) !== root) throw new Error('Run from the checkout containing this check');
if (existsSync(output)) throw new Error('Fresh output required');
mkdirSync(output, { recursive: true });
const sourceIdentity = () => {
  const rows = [];
  function walk(p) { for (const d of readdirSync(p, { withFileTypes: true }).sort((a,b) => a.name.localeCompare(b.name))) {
    const file = join(p,d.name); if (d.isDirectory()) walk(file);
    else rows.push([relative(root,file),createHash('sha256').update(readFileSync(file)).digest('hex')]);
  } }
  walk(join(root,'src'));
  return { files: rows.length, sha256: createHash('sha256').update(JSON.stringify(rows)).digest('hex') };
};
const freePort = () => new Promise((res,rej) => {
  const s = createServer(); s.on('error',rej); s.listen(0,'127.0.0.1',() => { const p=s.address().port; s.close(e=>e?rej(e):res(p)); });
});
const port = await freePort(), browserPort = await freePort(), url = 'http://127.0.0.1:' + port + '/';
const beforeSources = sourceIdentity();
const server = spawn(process.execPath,[join(root,'node_modules/vite/bin/vite.js'),'--host','127.0.0.1','--port',String(port),'--strictPort'],{cwd:root,stdio:['ignore','pipe','pipe']});
const serverLog = [];
server.stdout.on('data',s=>serverLog.push(String(s)));server.stderr.on('data',s=>serverLog.push(String(s)));
let b;
const checks = [], history = [];
const check = (name,ok,detail) => { checks.push({name,ok:!!ok,detail});console.log((ok?'PASS ':'FAIL ')+name); };
const wait = ms => new Promise(r=>setTimeout(r,ms));
const profile = resolve(join(tmpdir(),'living-world-gathering-access-'+randomUUID()));
if(!profile.startsWith(resolve(tmpdir())+sep)||existsSync(profile))throw new Error('Unsafe browser profile');
try {
  let served=false;
  for(let n=0;n<100;n++){try{if((await fetch(url)).ok){served=true;break;}}catch{}await wait(100);}
  if(!served)throw new Error('Isolated dev server failed: '+serverLog.join(''));
  b=await launch({port:browserPort,width:1440,height:1000,profile});
  await b.send('Page.navigate',{url});
  for(let n=0;n<600&&!await b.evaluate('!!window.__game');n++)await b.sleep(100);
  if (!await b.evaluate('!!window.__game')) throw new Error('Page startup timed out: ' + await b.evaluate('document.body.innerText.slice(0,600)'));
  await b.evaluate('window.__game.setPlaying(false)');
  const servedVersion = await b.evaluate("import('/src/sim/rulesversion.ts?raw').then(m => m.default)");
  const expected = readFileSync(join(root, 'src/sim/rulesversion.ts'), 'utf8');
  check('served the selected checkout with rules 343', servedVersion === expected && expected.includes('RULES_343_FROM = 343;'), {root,url});
  await b.evaluate('('+ (async function(){
    const kit=await import('/tests/helpers/kit.ts'),activities=await import('/src/sim/activities.ts'),decision=await import('/src/sim/decision.ts');
    const occasion=await import('/src/sim/occasions.ts'),knowledge=await import('/src/sim/gathering_knowledge.ts');
    const save=await import('/src/app/save.ts'),world=await import('/src/sim/world.ts'),econ=await import('/src/sim/economy.ts');
    const registry=await import('/src/sim/registry.ts'),external=await import('/src/sim/external.ts'),relations=await import('/src/sim/relations.ts');
    const {project}=await import('/src/render/iso.ts'),{T}=await import('/src/sim/types.ts');
    window.__gatheringModules={kit,activities,decision,occasion,knowledge,save,world,econ,registry,external,relations,project,T};
    window.__makeGathering=(version,blocked=false)=>{
      const m=window.__gatheringModules,s=m.kit.stage('gathering-access-geometry'),w=s.w;
      w.settings.dynamics='rich';w.settings.rulesVersion=version;w.nextId=1957;
      const p=m.kit.addPerson(s,'Ari',36.415522614773366,42.37348208187613,{age:30,hunger:98,thirst:98,energy:98,traits:{sociability:1},inv:{bread:3,water:3}});
      const fire=m.kit.building(s,'fire',39,37),hut=m.kit.building(s,'hut',39,39,p.hhId,{grain:8});
      w.households.find(h=>h.id===p.hhId).homeId=hut.id;
      const q=m.kit.addPerson(s,'Ben',38.5,37.5,{age:35,hh:p.hhId,hunger:98,thirst:98,energy:98,inv:{},traits:{sociability:1}});
      if(blocked)for(let y=34;y<=40;y++)for(let x=36;x<=42;x++)if(x===36||x===42||y===34||y===40)w.terrain[y*w.W+x]=m.T.DEEP;
      m.kit.done(s);m.kit.learn(w,p,fire,hut);
      for(const person of [p,q]){person.needs.warmth=98;person.needs.safety=98;person.needs.social=30;person.nextThink=1000;}
      m.relations.adjustRel(p,q.id,w.tick,{aff:80,fam:60});m.relations.adjustRel(q,p.id,w.tick,{aff:80,fam:60});
      const o=m.occasion.callOccasion(w,'feast',[]);o.at=w.tick;o.until=w.tick+600;o.status='gathering';
      m.knowledge.learnGathering(w,p,o,'told');
      const offered=m.decision.generateOptions(w,p,true,true).options.find(x=>x.key==='attend:'+o.id);
      if(!offered?.make)throw new Error('No offered gathering');
      const a=offered.make();if(!a)throw new Error('No available physical standing point');
      a.data.optKey=offered.key;
      const start={x:p.x,y:p.y},ends=[],path=[];
      const release=m.external.setExternalController({controls:(_w,who)=>who.id===p.id||who.id===q.id,choose:()=>({kind:'defer'})});
      w.hooks={onActivityEnd:(who,act,outcome,detail)=>{if(who.id===p.id&&act.id===a.id)ends.push({tick:w.tick,outcome,detail,progress:act.progress,duration:act.duration});}};
      m.activities.startActivity(w,p,a);
      w.sceneLabel='STAGED balanced gathering access regression. Supplied adults and a told gathering. Ari must walk from outside, arrive and participate through normal activity handlers; no teleport or historical-life continuation.';
      const f={...m,s,w,p,q,fire,hut,o,a,start,ends,path,release};window.__gathering=f;
      window.__game.restoreWorld(w,w.settings);
      return {rules:version,blocked,route:m.knowledge.knowsGathering(p,o.id,w.tick)?.route,initiallyAdmitted:o.attended.includes(p.id),start,spot:{x:a.spotX,y:a.spotY},kind:p.activity?.kind,phase:p.activity?.phase,initialConserved:m.econ.conservationReport(w).ok};
    };
  }).toString()+')()');
  const shot=async name=>{
    const before=await b.evaluate('window.__gathering.save.serializeWorld(window.__gathering.w)');
    await b.evaluate('('+function(){
      const f=window.__gathering,g=window.__game;g.select(f.p.id);g.fly=null;const p=f.project(f.fire.x,f.fire.y);
      g.camera={x:p.sx+100,y:p.sy+40,zoom:2};window.__ui.update(1);
      for(const id of ['person-details','now']){const button=document.querySelector('[aria-controls="lw-sec-'+id+'"]');if(button?.getAttribute('aria-expanded')==='false')button.click();}
      window.__ui.update(1);document.querySelector('.q-doing')?.scrollIntoView({block:'center'});
    }.toString()+')()');
    await b.sleep(150);await b.shot(join(output,name+'.png'));
    const text=await b.evaluate("document.querySelector('.insp-person')?.innerText||document.querySelector('#inspector')?.innerText||''");
    check(name+' inspector purity',before===await b.evaluate('window.__gathering.save.serializeWorld(window.__gathering.w)'));
    writeFileSync(join(output,name+'.txt'),text);
    return text;
  };
  const old=await b.evaluate('window.__makeGathering(342)');
  await b.evaluate('window.__gathering.world.stepWorld(window.__gathering.w)');
  const oldText=await shot('old-offset-blocked');
  const oldResult=await b.evaluate('({admitted:window.__gathering.o.attended.length,result:window.__gathering.p.lastResult,active:window.__gathering.p.activity?.kind??null})');
  check('historical geometry fails in a fresh rules 342 fixture',oldResult.admitted===0&&oldResult.result?.outcome==='failed',{old,oldResult,text:oldText.slice(0,1600)});
  await b.evaluate('delete window.__gathering.w.hooks;window.__gathering.release()');
  const start=await b.evaluate('window.__makeGathering(343)');
  check('knowledge and offered journey are not remote admission',start.route==='told'&&!start.initiallyAdmitted&&start.phase==='travel'&&start.initialConserved,start);
  await shot('walking-to-known-gathering');
  const arrived=await b.evaluate('('+function(){
    const f=window.__gathering;let maxStep=0,walkable=true;
    for(let n=0;n<250&&f.p.activity?.id===f.a.id&&f.a.phase!=='work';n++){
      const before={x:f.p.x,y:f.p.y};f.world.stepWorld(f.w);
      maxStep=Math.max(maxStep,Math.hypot(f.p.x-before.x,f.p.y-before.y));
      walkable=walkable&&f.registry.isWalkable(f.w,Math.floor(f.p.x),Math.floor(f.p.y));
      f.path.push({tick:f.w.tick,x:f.p.x,y:f.p.y,phase:f.p.activity?.phase??null,admitted:f.o.attended.includes(f.p.id)});
    }
    for(let n=0;n<20;n++)f.world.stepWorld(f.w);
    return {maxStep,walkable,travelTicks:f.path.length,distance:Math.hypot(f.p.x-f.start.x,f.p.y-f.start.y),phase:f.a.phase,progress:f.a.progress,admitted:f.o.attended.filter(id=>id===f.p.id).length,position:{x:f.p.x,y:f.p.y},path:f.path};
  }.toString()+')()');
  history.push({stage:'arrival',...arrived});
  check('physical walk reaches and participates at the gathering',arrived.maxStep<0.2&&arrived.walkable&&arrived.distance>1&&arrived.travelTicks>0&&arrived.phase==='work'&&arrived.progress>0&&arrived.admitted===1,arrived);
  const attendingText=await shot('participating-after-walking');
  check('inspector visibly describes participation',attendingText.includes('At the feast'),attendingText.slice(0,1800));
  const talk=await b.evaluate('('+function(){
    const f=window.__gathering,opt=f.decision.generateOptions(f.w,f.q,true,true).options.find(o=>o.kind==='socialize'&&o.targetId===f.p.id&&o.label.startsWith('Chat with'));
    if(!opt?.make)throw new Error('No ordinary chat option');const chat=opt.make();if(!chat)throw new Error('No physical chat approach');f.activities.startActivity(f.w,f.q,chat);
    for(let n=0;n<100&&!f.p.convId;n++)f.world.stepWorld(f.w);
    f.paid=f.p.suspended?.progress;f.deadline=f.a.expire;f.copy=f.save.deserializeWorld(f.save.serializeWorld(f.w));
    return {kind:f.p.activity?.kind,conversation:f.p.convId,paused:f.p.suspended?.id===f.a.id,paid:f.paid,deadline:f.deadline};
  }.toString()+')()');
  check('offered accepted conversation interrupts actual attendance',talk.kind==='converse'&&talk.paused&&talk.paid>0,talk);
  const talkingText=await shot('conversation-at-gathering');
  check('inspector describes the real conversation',talkingText.includes('Talking with Ben'),talkingText.slice(0,1600));
  const resumed=await b.evaluate('('+function(){
    const f=window.__gathering;let unpaid=true;
    for(let n=0;n<350&&f.p.convId;n++){if(f.p.suspended?.id===f.a.id)unpaid=unpaid&&f.p.suspended.progress===f.paid;f.world.stepWorld(f.w);f.world.stepWorld(f.copy);}
    return {kind:f.p.activity?.kind,id:f.p.activity?.id,expected:f.a.id,paid:f.paid,progress:f.a.progress,deadline:f.a.expire,expectedDeadline:f.deadline,unpaid,twins:f.save.serializeWorld(f.w)===f.save.serializeWorld(f.copy)};
  }.toString()+')()');
  check('saved conversation resumes the same visit without free participation',resumed.kind==='attend'&&resumed.id===resumed.expected&&resumed.unpaid&&resumed.deadline===resumed.expectedDeadline&&resumed.twins,resumed);
  await shot('resumed-participation');
  const end=await b.evaluate('('+function(){
    const f=window.__gathering;for(let n=0;n<500&&!f.ends.length;n++){f.world.stepWorld(f.w);f.world.stepWorld(f.copy);}
    delete f.w.hooks;
    return {ends:f.ends,admissions:f.o.attended.filter(id=>id===f.p.id).length,twins:f.save.serializeWorld(f.w)===f.save.serializeWorld(f.copy),reload:f.save.serializeWorld(f.w)===f.save.serializeWorld(f.save.deserializeWorld(f.save.serializeWorld(f.w))),conserved:f.econ.conservationReport(f.w).ok,offeredAgain:f.decision.generateOptions(f.w,f.p,true,true).options.some(o=>o.key==='attend:'+f.o.id)};
  }.toString()+')()');
  check('visit completes once with exact reload and balanced accounting',end.ends.length===1&&end.ends[0].outcome==='success'&&end.admissions===1&&end.twins&&end.reload&&end.conserved&&!end.offeredAgain,end);
  await shot('completed-gathering');
  await b.send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
  const mobile=await b.evaluate('({innerWidth,innerHeight,visualWidth:visualViewport.width,visualHeight:visualViewport.height})');
  await shot('completed-gathering-mobile');
  check('mobile evidence uses actual 390 pixel viewport',mobile.innerWidth===390,mobile);
  await b.evaluate('window.__gathering.release()');
  await b.send('Emulation.setDeviceMetricsOverride',{width:1440,height:1000,deviceScaleFactor:1,mobile:false});
  const negative=await b.evaluate('window.__makeGathering(343,true)');
  await b.evaluate('window.__gathering.world.stepWorld(window.__gathering.w)');
  const negativeText=await shot('inaccessible-gathering');
  const negativeResult=await b.evaluate('({admitted:window.__gathering.o.attended.length,result:window.__gathering.p.lastResult,conserved:window.__gathering.econ.conservationReport(window.__gathering.w).ok})');
  check('genuinely inaccessible gathering remains a failed physical journey',negativeResult.admitted===0&&negativeResult.result?.outcome==='failed'&&!/flood/i.test(negativeResult.result?.detail??'')&&negativeResult.conserved,{negative,negativeResult,text:negativeText.slice(0,1800)});
  await b.evaluate('delete window.__gathering.w.hooks;window.__gathering.release()');
  const exceptions=b.events.filter(e=>e.method==='Runtime.exceptionThrown');
  check('no browser exceptions',exceptions.length===0,exceptions);
  check('served source remained fixed during browser evidence',JSON.stringify(beforeSources)===JSON.stringify(sourceIdentity()),{beforeSources,afterSources:sourceIdentity()});
  writeFileSync(join(output,'report.json'),JSON.stringify({classification:'STAGED execution and viewer evidence, not ordinary activation or population benefit.',root,url,port,browserPort,source:beforeSources,checks,history},null,2));
  if(checks.some(c=>!c.ok))process.exitCode=1;
}catch(error){
  writeFileSync(join(output,'failure.json'),JSON.stringify({error:String(error),stack:error?.stack,root,url,checks,history},null,2));
  console.error(error);process.exitCode=1;
}finally{
  writeFileSync(join(output,'server.log'),serverLog.join(''));
  if(b)await b.close();server.kill();
}
