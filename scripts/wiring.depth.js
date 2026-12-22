let depth=null
function enterRules(node){
  hideGraph()
  const g=groups[node.ids[0]],ids=[...Object.keys(g.gates).map(Number),...(g.history||[])].sort((a,b)=>a-b)
  arrival=1;inside.local.cluster.scale.setScalar(1)
  const anchor=node.root.getWorldPosition(V()),cluster=group(scene,...anchor.toArray())
  cluster.rotation.y=yaw
  cluster.scale.setScalar(.001)
  const n=ids.length,plan=townPlan(n)
  depth={node,anchor,cluster,t:0,previous:{yaw,pitch,zoom,spin},scale:plan.scale,town:buildTown(cluster,plan)}
  selected=chosen=hover=null
  flight={yaw,pitch:n>9 ? .89 : .68};setSpin(false)
  zoom=1
  systems=ids.map((id,i)=>{
    const {x,z,rotation}=plan.plots[i]
    const root=group(cluster,x,0,z)
    root.rotation.y=rotation
    const color=['#91edff','#bb9cff','#ffb17e','#73efbe','#ff95b6','#ffdc7a'][i%6]
    const mesh=ruleHouse(root,color,id,catalogue[id].title)
    const halo=new T.Mesh(new T.RingGeometry(.66,.72,36),new T.MeshBasicMaterial({color,side:T.DoubleSide}))
    halo.rotation.x=-pi/2;halo.position.y=.018;root.add(halo)
    root.scale.setScalar(depth.scale)
    const refs=g.gates[id]||[catalogue[id].source]
    const files=[...new Set(refs.map(ref=>ref.replace(/^sim\//,'').split('.ts:')[0]))]
    const s={id,i,color,mesh,halo,root,refs,files,name:'#'+id,...catalogue[id]}
    makeLabel(s)
    s.label.classList.add('rule-tag')
    s.label.title=s.title
    s.label.setAttribute('aria-label',s.name+' '+s.title)
    if(n<=7&&W>740)s.label.append(' · '+s.title)
    return s
  })
  pairs=[]
  const local=imports.filter(([i,j,,,,runtime])=>i===node.ids[0]&&j===i&&runtime)
  for(const a of systems)for(const b of systems)if(a.i<b.i){
    const same=a.files.filter(f=>b.files.includes(f))
    const links=local.filter(([,,f,t])=>a.files.includes(f)&&b.files.includes(t)||b.files.includes(f)&&a.files.includes(t))
    if(!same.length&&!links.length)continue
    const evidence=[...same.map(f=>'Both in '+f+'.ts'),...links.map(([,,f,t,line])=>f+'.ts:'+line+' imports '+t+'.ts')]
    const start=a.root.position.clone(),end=b.root.position.clone()
    start.y=end.y=plan.scale*.98
    const mid=start.clone().lerp(end,.5)
    mid.y+=.14+start.distanceTo(end)*.21
    mid.x+=(end.z-start.z)*.1
    mid.z-=(end.x-start.x)*.1
    const curve=new T.QuadraticBezierCurve3(start,mid,end)
    const color=same.length?'#ffca73':'#6fffe3'
    const arc=new T.Mesh(new T.TubeGeometry(curve,28,.006,5,false),new T.MeshBasicMaterial({transparent:true,depthWrite:false,color}))
    cluster.add(arc)
    pairs.push({a,b,curve,arc,color,evidence,same,spark:glow(cluster,color,0,0,0,.094,1)})
  }
  refresh()
}
function leaveRules(isolate=false){
  endShow()
  hideGraph()
  for(const s of systems)s.label.remove()
  const {cluster,node,previous}=depth
  scene.remove(cluster)
  cluster.traverse(o=>{
    if(o.isMesh)o.geometry.dispose()
    if(o.material&&o.material!==material)o.material.dispose()
  })
  depth=null
  systems=inside.local.nodes;pairs=inside.local.edges
  inside.local.cluster.visible=true
  for(const s of systems){s.root.scale.setScalar(.57);s.label.hidden=false}
  ;({yaw,pitch,zoom}=previous)
  flight=hover=chosen=null;selected=isolate?node:null
  setSpin(!isolate&&previous.spin)
  refresh()
}
function ruleFlight(dt,smooth){
  depth.town.advance(dt)
  depth.t=Math.min(1,depth.t+dt/1.12)
  const t=smooth(depth.t),burst=smooth(Math.max(0,(depth.t-.34)/.66))
  center.lerp(depth.anchor,t)
  for(const s of inside.local.nodes)s.root.scale.setScalar(.57*Math.max(.001,1-(s===depth.node?burst:t*2)))
  inside.local.cluster.visible=depth.t<1
  depth.cluster.scale.setScalar(Math.max(.001,burst))
  return T.MathUtils.lerp(Math.max(6.65,5.9/camera.aspect)/depth.previous.zoom,Math.max(3.78,3.38/camera.aspect)/zoom,t)
}
function ruleRow(s,link){
  const btn=add('button','');btn.className='pair'
  dot(btn,s);add('b',s.name,btn);add('span',s.title,btn)
  if(link)add('em',link.same.length?'Same file':'Import',btn).style.color=link.color
  btn.onclick=()=>focus(s)
  btn.onmouseenter=()=>hover=link||s
  btn.onmouseleave=()=>hover=null
}
function refreshRules(){
  const groupName=depth.node.name
  visible=chosen?[chosen]:selected?pairs.filter(p=>touches(p,selected)):pairs
  $('back').textContent=selected||chosen?'← Back':'← Groups'
  $('world').textContent='← Groups'
  $('hint').textContent=groupName+' · Drag to orbit'
  $('eyebrow').textContent=inside.name+' / '+groupName
  $('title').textContent=chosen?chosen.a.name+' ↔ '+chosen.b.name:selected?selected.name+' · '+selected.title:groupName
  $('text').textContent=chosen?'These rules appear in '+(chosen.same.length?'the same source file.':'files linked by a direct import.'):selected?selected.description:'Pick a building to watch villagers act out its rule. Select a wire to see the source.'
  $('note').textContent='Scenes are scripted examples. The wires show source connections. Numbers identify changes to the simulation over time. A wire shows where code overlaps. It does not prove one rule triggers another. A rule can appear in several groups. Locations show the first check per file. Type-only imports are excluded here.'
  if(chosen){
    ruleRow(chosen.a);ruleRow(chosen.b)
    add('h2','Where they meet')
    add('code',chosen.evidence.join('\n'))
    for(const s of [chosen.a,chosen.b])details(s.name+' locations',s.refs.join('\n'))
  }else if(selected){
    sceneControls(selected)
    if(selected.reason)add('p',selected.reason)
    add('h2','Connected rules · '+visible.length)
    for(const p of visible)ruleRow(other(p,selected),p)
    if(visible.length){
      const list=add('details','')
      add('summary','Inspect a connection',list)
      for(const p of visible){
        const btn=add('button',selected.name+' ↔ '+other(p,selected).name,list)
        btn.className='pair';btn.onclick=()=>inspect(p)
      }
    }
    if(!visible.length)add('p','No shared file or direct import with another rule here.')
    details('Source locations',selected.refs.join('\n'))
    const elsewhere=groups.filter(g=>g.gates[selected.id]&&g!==groups[depth.node.ids[0]])
    if(elsewhere.length)details('Also checked in '+elsewhere.length+' other groups',elsewhere.map(g=>g.name+' · '+g.gates[selected.id].join(', ')).join('\n'))
  }else{
    const legend=add('div','');legend.id='legend'
    for(const [color,title] of [['#ffca73','Same file'],['#6fffe3','Code import']]){
      const el=add('span','',legend);dot(el,{color});el.append(title)
    }
    add('h2',systems.length+(systems.length===1?' rule':' rules')+' · '+pairs.length+(pairs.length===1?' link':' links'))
    if(!pairs.length)add('p','No two rules here share a file or a direct import.')
    for(const s of systems)ruleRow(s)
    const btn=add('button','See group connections');btn.id='external';btn.onclick=()=>leaveRules(true)
  }
}
