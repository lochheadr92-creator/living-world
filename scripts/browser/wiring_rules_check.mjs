// Run with node scripts/browser/wiring_rules_check.mjs <generated-atlas.html>
import {launch} from './cdp.mjs'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'

const b=await launch({port:9691,width:1360,height:860})
try{
  const ev=b.evaluate
  await b.send('Page.navigate',{url:pathToFileURL(process.argv[2]).href})
  async function wait(expression){
    for(let i=0;i<120;i++){
      if(await ev(expression))return
      await b.sleep(100)
    }
    throw Error('Timeout waiting for '+expression)
  }
  await wait("document.body?.classList.contains('ready')")
  const result=await ev(`(()=>{
    const seen=new Set()
    let total=0,edges=0
    for(const main of islands){
      focus(main)
      for(const mini of inside.local.nodes){
        focus(mini)
        total++
        const {people,advance}=depth.town
        if(people.length<2)throw Error('Empty town')
        advance(.1)
        const before=people.map(p=>p.root.position.clone())
        advance(.1)
        if(people.some((p,i)=>before[i].distanceTo(p.root.position)<.005))throw Error('Stationary walker')
        if(!systems.length)throw Error(mini.name)
        for(const s of systems){
          focus(s)
          if(!s.description||$('text').textContent!==s.description||visible.some(p=>!touches(p,s)))throw Error(s.id)
          seen.add(s.id)
        }
        for(const p of pairs){
          inspect(p)
          if(!$('content').textContent.includes(p.evidence[0]))throw Error(mini.name)
          edges++
        }
        leaveRules()
      }
      exitIsland()
    }
    return {total,edges,unique:seen.size,expected:Object.keys(catalogue).length}
  })()`)
  assert.equal(result.total,48)
  assert.equal(result.unique,result.expected)
  assert.ok(result.edges>0)
  console.log(result)
  async function clickLabel(i){
    const coords=await ev('(()=>{const r=systems['+i+'].label.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]})()')
    await b.click(...coords)
  }
  await b.sleep(300)
  await clickLabel(5)
  await wait('inside && arrival===1')
  await clickLabel(2)
  await wait('depth && depth.t===1')
  const roof=await ev(`(()=>{
    for(const s of systems){
      const v=s.root.localToWorld(V(0,.75,0)).project(camera)
      const x=(1+v.x)*W/2,y=(1-v.y)*H/2,cy=y+canvas.getBoundingClientRect().top
      if(document.elementFromPoint(x,cy)===canvas&&hit({offsetX:x,offsetY:y})===s)return [x,cy,s.id]
    }
  })()`)
  assert.ok(roof)
  await b.click(roof[0],roof[1])
  assert.equal(await ev('selected?.id'),roof[2])
  await ev("$('back').click()")
  await clickLabel(0)
  assert.ok(await ev("selected===systems[0]&&$('text').textContent===selected.description"))
  await ev("$('back').click()")
  const wire=await ev(`(()=>{
    for(const p of visible)for(let k=8;k<33;k++){
      const v=depth.cluster.localToWorld(p.curve.getPoint(k/40)).project(camera)
      const x=(1+v.x)*W/2,y=(1-v.y)*H/2
      const cy=y+canvas.getBoundingClientRect().top
      if(document.elementFromPoint(x,cy)===canvas&&hit({offsetX:x,offsetY:y})===p)return [x,cy]
    }
  })()`)
  assert.ok(wire)
  await b.click(...wire)
  assert.ok(await ev("!!chosen&&$('content').textContent.includes(chosen.evidence[0])"))
  await ev("$('back').click();$('back').click()")
  assert.ok(await ev('!depth&&inside&&systems.length===6'))
  await ev("focus(systems[1]);$('reset').click()")
  assert.ok(await ev("!inside&&!depth&&systems.length===8&&!$('modes').hidden"))
  assert.deepEqual(b.events.filter(e=>e.method==='Runtime.exceptionThrown'),[])
  console.log('Passed zoom, rule, wire, back and reset checks')
}finally{await b.close()}
