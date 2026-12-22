const T=THREE,V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z),pi=Math.PI,tau=2*pi
const {sin,cos,abs,sqrt}=Math
const renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true})
renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap
renderer.setPixelRatio(Math.min(2,devicePixelRatio))
const scene=new T.Scene(),camera=new T.PerspectiveCamera(39,1,.1,100)
scene.add(new T.HemisphereLight(0xfffad9,0x8f87ff,1.18))
const sun=new T.DirectionalLight(0xffe4ae,2.65)
sun.position.set(-6,10,5);scene.add(sun)
sun.castShadow=true
sun.shadow.mapSize.set(1536,1536)
Object.assign(sun.shadow.camera,{left:-5,right:5,bottom:-5,top:5,near:1,far:24})
sun.shadow.normalBias=.016;sun.shadow.bias=-.00035
const edge=new T.DirectionalLight(0x60dbff,2.9)
edge.position.set(1,2,-5);scene.add(edge)
let seed=235657
function rand(){seed=seed*16807%2147483647;return seed/2147483647}
function group(parent,x=0,y=0,z=0){
  const g=new T.Group();parent.add(g);g.position.set(x,y,z);return g
}
const material=new T.MeshStandardMaterial({vertexColors:true,roughness:.84,flatShading:true})
function bake(parent){
  const shapes=[]
  parent.traverse(o=>{
    if(!o.isMesh)return
    o.updateWorldMatrix(true,false)
    const geom=o.geometry.index?o.geometry.toNonIndexed():o.geometry.clone()
    geom.deleteAttribute('uv')
    geom.applyMatrix4(parent.matrixWorld.clone().invert().multiply(o.matrixWorld))
    const rgb=[]
    for(let i=0;i<geom.attributes.position.count;i++)rgb.push(...o.material.color.toArray())
    geom.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
    shapes.push(geom)
    o.geometry.dispose();o.material.dispose()
  })
  parent.clear()
  const mesh=new T.Mesh(T.mergeGeometries(shapes),material)
  mesh.castShadow=mesh.receiveShadow=true
  parent.add(mesh)
  return mesh
}
function shape(parent,geometry,color,x,y,z){
  const mesh=new T.Mesh(geometry,new T.MeshLambertMaterial({color}))
  mesh.position.set(x,y,z);parent.add(mesh);return mesh
}
function box(g,c,x,y,z,w,h,d){return shape(g,new T.BoxGeometry(w,h,d),c,x,y,z)}
function cone(g,c,x,y,z,r,b,h,n=8){return shape(g,new T.CylinderGeometry(r,b,h,n),c,x,y,z)}
function rock(g,c,x,y,z,r){return shape(g,new T.DodecahedronGeometry(r),c,x,y,z)}
function ring(g,c,x,y,z,r,w){return shape(g,new T.TorusGeometry(r,w,6,40),c,x,y,z)}
const gem='#ffcb5f',stone='#524c64',wood='#844733',white='#fff1c5'
function tree(g,x,y,z,h){
  cone(g,wood,x,y+h*.22,z,.05*h,.08*h,h*.46,6)
  for(let i=0;i<3;i++)cone(g,['#12574c','#238765','#62b95f'][i],x,y+h*(.45+i*.19),z,0,h*(.32-.06*i),h*.55,7)
}
function house(g,x,y,z,h,roof='#c84435'){
  const home=group(g,x,y,z);home.scale.setScalar(h)
  box(home,'#f6d29f',0,.32,0,.72,.64,.68)
  cone(home,roof,0,.86,0,0,.72,.53,4).rotation.y=pi/4
  box(home,wood,-.12,.19,.35,.19,.38,.025)
  for(const sign of [-1,1]){
    box(home,gem,sign*.365,.35,0,.03,.2,.24)
    box(home,gem,.17,.36,sign*.345,.15,.18,.03)
  }
  box(home,'#b36543',.24,.95,-.1,.12,.38,.12)
  return home
}
const glowCanvas=document.createElement('canvas')
glowCanvas.width=glowCanvas.height=128
const pen=glowCanvas.getContext('2d'),grad=pen.createRadialGradient(64,64,0,64,64,64)
for(const [v,a] of [[0,1],[.12,.7],[.32,.24],[1,0]])grad.addColorStop(v,'rgba(255,255,255,'+a+')')
pen.fillStyle=grad;pen.fillRect(0,0,128,128)
const glowMap=new T.CanvasTexture(glowCanvas)
function glow(parent,c,x,y,z,size,opacity){
  const sprite=new T.Sprite(new T.SpriteMaterial({map:glowMap,color:c,transparent:true,opacity,depthWrite:false,blending:T.AdditiveBlending}))
  parent.add(sprite);sprite.position.set(x,y,z);sprite.scale.setScalar(size);return sprite
}
// A seeded star band gives the orbit a fixed, distant background.
const stars=[]
const dust=[],tints=[]
for(let i=0;i<7100;i++){
  const a=rand()*tau,y=(rand()+rand()+rand()-1.5)*.49+sin(a*2)*.32
  const xyz=V(cos(a),y,sin(a)).normalize().multiplyScalar(27)
  dust.push(...xyz.toArray())
  tints.push(...new T.Color(i%4?'#9bdaf9':'#ffd99a').multiplyScalar(.04+rand()**7*.95).toArray())
  if(i%72===0)glow(scene,i%3?'#3867a9':'#8470c4',...xyz.toArray(),6+rand()*9,.16)
}
const band=new T.BufferGeometry()
band.setAttribute('position',new T.Float32BufferAttribute(dust,3))
band.setAttribute('color',new T.Float32BufferAttribute(tints,3))
scene.add(new T.Points(band,new T.PointsMaterial({size:.043,vertexColors:true,transparent:true,opacity:.66})))

for(let i=0;i<2400;i++){
  const pos=V(rand()-.5,rand()-.5,rand()-.5).normalize().multiplyScalar(20+rand()*14)
  stars.push(...pos.toArray())
  if(i%43===0)glow(scene,i%2?'#ffde97':'#91dfff',...pos.toArray(),.3+rand()*.6,.6)
}
const sky=new T.BufferGeometry()
sky.setAttribute('position',new T.Float32BufferAttribute(stars,3))
scene.add(new T.Points(sky,new T.PointsMaterial({color:0xb7eaff,size:.051,transparent:true,opacity:.64})))
const planet=group(scene)
const sphere=new T.IcosahedronGeometry(1.48,23)
const verts=sphere.attributes.position,colors=[]
for(let i=0;i<verts.count;i+=3){
  const a=V()
  for(let j=0;j<3;j++)a.add(V().fromBufferAttribute(verts,i+j))
  const {x,y,z}=a.normalize()
  const v=sin(5*x+1.4*cos(6*y))+cos(6*z+2*x)+sin(7*y+cos(6*z))+.5*sin(20*z+10*x)*cos(11*y)
  const c=new T.Color(abs(y)>.92?'#c5f6fa':v>1.7?'#378855':v>.66?'#68b657':v>.33?'#ccca74':v>.03?'#2dd6c6':v>-.6?'#07a5b7':v>-1.6?'#127cac':'#145493')
  c.multiplyScalar(.84+.22*rand())
  for(let j=0;j<3;j++)colors.push(...c.toArray())
}
sphere.setAttribute('color',new T.Float32BufferAttribute(colors,3))
planet.add(new T.Mesh(sphere,material))
planet.children[0].receiveShadow=true
planet.children[0].castShadow=true
const haze=new T.Mesh(new T.SphereGeometry(1.505,64,48),new T.ShaderMaterial({
  transparent:true,depthWrite:false,blending:T.AdditiveBlending,
  vertexShader:'varying float rim; void main(){vec4 p=modelViewMatrix*vec4(position,1.);rim=pow(1.-max(0.,dot(normalize(normalMatrix*normal),normalize(-p.xyz))),3.);gl_Position=projectionMatrix*p;}',
  fragmentShader:'varying float rim;void main(){gl_FragColor=vec4(.25,.86,1.,rim*.94);}'
}))
planet.add(haze);const aura=glow(scene,'#16bdff',0,0,0,6.7,.74)
const hills=group(planet)
for(let i=0;i<95;i++){
  const n=V(rand()-.5,rand()-.5,rand()-.5).normalize()
  const {x,y,z}=n
  if(sin(5*x+1.4*cos(6*y))+cos(6*z+2*x)+sin(7*y+cos(6*z))<.9)continue
  const hill=group(hills,...n.multiplyScalar(1.44).toArray())
  hill.quaternion.setFromUnitVectors(V(0,1,0),n.normalize())
  if(i%3)tree(hill,0,0,0,.13+rand()*.2)
  else{
    cone(hill,'#658280',0,.11,0,0,.16,.36,5)
    cone(hill,'#fff6da',0,.235,0,0,.065,.13,5)
  }
}
bake(hills)
const clouds=group(planet)
for(let i=0;i<19;i++){
  const n=V(rand()-.5,rand()-.5,rand()-.5).normalize()
  const cloud=group(clouds,...n.multiplyScalar(1.58).toArray())
  cloud.quaternion.setFromUnitVectors(V(0,1,0),n.normalize())
  for(let j=0;j<4;j++)rock(cloud,'#e5f8fb',j*.09,0,rand()*.08,.08+rand()*.09).scale.set(1,.43,.8)
}
bake(clouds)
const animations=[]
const loc=[[2.05,-1.43,1.95],[3.28,.15,.32],[2.3,1.73,-.92],[-.04,2.04,-2.27],[-2.32,1.67,-.74],[-3.28,.04,.26],[-2.07,-1.43,1.93],[0,-.98,2.77]]
function island(s){
  const base=group(scene,...loc[s.i]),g=group(base)
  s.root=base;base.scale.setScalar(.83)
  cone(g,'#43395b',0,-.42,0,.68,.22,.65,9)
  cone(g,'#86614c',0,-.15,0,.73,.62,.25,10)
  cone(g,'#7fb84b',0,-.025,0,.68,.73,.13,10)
  for(let i=0;i<13;i++){
    const a=tau*i/13
    const r=rock(g,['#684d59','#514b6c','#355472'][i%3],cos(a)*.49,-.3,sin(a)*.49,.19+rand()*.08)
    r.scale.y=.84+rand()*.9
    if(i%2)rock(g,'#348d52',cos(a)*.55,.04,sin(a)*.55,.08+rand()*.06)
    if(i%3===0)cone(g,s.color,cos(a)*.36,-.61,sin(a)*.36,.095,0,.34+rand()*.27,5)
  }
  for(let i=0;i<14;i++)rock(g,i%2?white:gem,rand()-.5,.057,rand()-.5,.019)
  if(s.i===0){
    cone(g,white,0,.44,0,.19,.32,.85)
    cone(g,'#d6462f',0,1,0,0,.36,.35)
    const sails=group(base,0,.78,.32)
    for(let j=0;j<4;j++){
      const blade=group(sails);blade.rotation.z=j*pi/2
      box(blade,wood,0,.3,0,.042,.62,.045)
      box(blade,white,.066,.397,0,.117,.395,.033)
    }
    rock(sails,gem,0,0,.05,.099);bake(sails)
    animations.push(t=>sails.rotation.z=t*.7)
    for(let j=0;j<6;j++)box(g,'#f0b52f',-.4+j*.15,.109,.37,.123,.15,.29)
    tree(g,-.44,0,-.16,.55)
  }else if(s.i===1){
    for(let j=0;j<2;j++){
      const h=j?.89:1.27,x=j?.28:-.14
      cone(g,'#607482',x,h/2,-.16,0,.45,h,6)
      cone(g,'#edffff',x,h*.83,-.16,0,.166,h*.36,6)
    }
    for(let j=0;j<5;j++)tree(g,-.45+j*.22,.04,.2+rand()*.17,.36+rand()*.36)
    box(g,'#42cded',.12,-.29,.66,.16,.8,.075)
  }else if(s.i===2){
    house(g,0,0,0,1,'#ce5953')
    box(g,'#fff6cb',0,.8,.371,.41,.41,.05)
    box(g,'#eb443c',0,.8,.41,.1,.33,.05)
    box(g,'#eb443c',0,.8,.41,.33,.1,.05)
    tree(g,-.44,0,0,.72);tree(g,.43,0,-.2,.54)
  }else if(s.i===3){
    for(let j=0;j<5;j++){
      const a=j*tau/5,x=cos(a)*.43,z=sin(a)*.43
      cone(g,['#d24040','#7562ca','#ffa945','#3f91b2','#be537f'][j],x,.2,z,.063,.116,.32)
      rock(g,'#f2b891',x,.424,z,.113)
      rock(g,wood,x,.496,z,.097)
    }
    cone(g,'#ff7332',0,.28,0,0,.21,.53,6)
    cone(g,gem,0,.18,.07,0,.15,.37,5)
    const flame=glow(base,'#ff8933',0,.33,.14,1.6,1)
    animations.push(t=>flame.material.opacity=.76+.18*sin(t*11))
    tree(g,.24,0,-.39,.87)
  }else if(s.i===4){
    house(g,-.29,0,.2,.64);house(g,.24,0,.2,.68,'#116e8b')
    box(g,'#dab88b',0,.55,-.23,.56,1.1,.5)
    cone(g,'#185275',0,1.34,-.23,0,.53,.64,4).rotation.y=pi/4
    box(g,gem,0,1.01,.035,.14,.21,.05)
    box(g,wood,0,1.71,-.23,.025,.42,.025)
    box(g,'#ff5138',.14,1.844,-.23,.28,.15,.03)
  }else if(s.i===5){
    house(g,-.065,0,0,.83,'#555880')
    for(let j=0;j<2;j++){
      const h=1.2-j*.31
      cone(g,'#ae5736',.28+j*.19,h/2,-.14,.098,.135,h)
      cone(g,stone,.28+j*.19,h,-.14,.13,.13,.086)
      for(let k=0;k<3;k++)rock(g,'#abb9cb',.28+j*.19+k*.06,h+.17+k*.15,-.14,.075+k*.02)
    }
    ring(g,gem,-.06,.32,.36,.23,.05)
    for(let j=0;j<4;j++)box(g,wood,-.06,.32,.36,.46,.035,.035).rotation.z=j*pi/4
  }else if(s.i===6){
    box(g,wood,0,.61,0,.1,1.22,.1)
    for(let j=0;j<3;j++){
      const k=j===1?-1:1
      box(g,[gem,'#30b8ac','#e35e3d'][j],.09*k,1.03-j*.25,0,.74,.19,.13)
      box(g,[gem,'#30b8ac','#e35e3d'][j],.448*k,1.03-j*.25,0,.137,.137,.13).rotation.z=.785
    }
    tree(g,-.41,0,-.12,.68);tree(g,.37,0,-.08,.5)
    for(let j=0;j<4;j++)rock(g,'#b9b39b',.1*j-.16,.06,.14*j,.09).scale.y=.38
  }else{
    cone(g,stone,0,.15,0,.36,.48,.22)
    cone(g,gem,0,.29,0,.34,.39,.06)
    const arm=group(base,0,.786,0)
    ring(arm,gem,0,0,0,.51,.028)
    ring(arm,gem,0,0,0,.435,.034).rotation.y=pi/2
    ring(arm,'#f9efc5',0,0,0,.365,.023).rotation.x=1.3
    rock(arm,'#44cdda',0,0,0,.25);bake(arm)
    glow(base,'#6dffff',0,.78,.15,1.55,.84)
    animations.push(t=>arm.rotation.y=t*.74)
  }
  for(let i=0;i<6;i++){
    const a=i*tau/6
    const r=rock(g,'#4a405c',cos(a)*.69,-.67-rand()*.43,sin(a)*.69,.028+rand()*.046)
    r.scale.y=1.4
  }
  s.mesh=bake(g)
  glow(base,s.color,0,-.58,0,1.65,.54)
  makeLabel(s)
}
function makeLabel(s){
  const label=add('button','',$('tags'));label.className='tag';label.style.setProperty('--c',s.color)
  dot(label,s);label.append(s.name);label.onpointerdown=()=>{flight=null};label.onclick=()=>focus(s)
  label.onmouseenter=()=>hover=s;label.onmouseleave=()=>hover=null
  s.label=label
}
systems.forEach(island)
for(const [index,p] of pairs.entries()){
  const a=p.a.root.position.clone(),b=p.b.root.position.clone()
  a.y-=.42;b.y-=.42
  const mid=a.clone().lerp(b,.5)
  if(mid.length()<1.1)mid.set(.25,1,index%2?1:-1)
  mid.normalize().multiplyScalar(2.49+index%3*.2)
  p.curve=new T.CatmullRomCurve3([a,mid,b])
  p.arc=new T.Mesh(new T.TubeGeometry(p.curve,50,.018,5,false),new T.MeshBasicMaterial({color:0xffd492,transparent:true,depthWrite:false}))
  scene.add(p.arc)
  p.spark=glow(scene,'#ffdb77',0,0,0,.31,1)
}
planet.traverse(o=>{
  if(o.material===material){o.material=material.clone();o.material.transparent=true}
})
const ray=new T.Raycaster()
let yaw=0,pitch=.26,W,H,drag,flight,clock=0,last=0
function resize(){
  W=canvas.clientWidth;H=canvas.clientHeight
  camera.aspect=W/H;camera.updateProjectionMatrix()
  renderer.setSize(W,H,false)
}
new ResizeObserver(resize).observe(canvas)
function setSpin(v){
  spin=v;$('spin').textContent=v?'Ⅱ Pause':'▷ Spin'
}
const center=V(0,.12,0)
let savedView,arrival=0
function hideGraph(){
  for(const s of systems)s.label.hidden=true
  for(const p of pairs)p.arc.visible=p.spark.visible=false
}
function enter(s){
  hideGraph()
  savedView={yaw,pitch,zoom,spin}
  inside=s;selected=chosen=hover=null
  s.local??=makeLocal(s)
  const {cluster,nodes,edges}=s.local
  cluster.visible=true;cluster.scale.setScalar(.001)
  systems=nodes;pairs=edges
  const dir=Math.atan2(s.root.position.x,s.root.position.z)
  cluster.rotation.y=dir
  flight={yaw:yaw+Math.atan2(sin(dir-yaw),cos(dir-yaw)),pitch:.83}
  arrival=0;zoom=1;setSpin(false)
  refresh()
}
function exitIsland(external=false){
  if(!inside)return
  if(depth)leaveRules()
  const s=inside
  hideGraph()
  s.local.cluster.visible=false
  inside=selected=chosen=hover=null
  systems=islands;pairs=overview
  for(const node of islands){node.root.visible=true;node.root.scale.setScalar(.83);node.label.hidden=false}
  planet.visible=true
  ;({yaw,pitch,zoom}=savedView)
  flight=null;setSpin(savedView.spin)
  if(external){
    selected=s
    if(s.i===7)$('density').value='top'
    setSpin(false);flyTo(s)
  }
  refresh()
}
function flyTo(a,b){
  const point=a.root.position.clone()
  if(b)point.add(b.root.position)
  const target=Math.atan2(point.x,point.z)+(inside?inside.local.cluster.rotation.y:0)
  flight={yaw:yaw+Math.atan2(sin(target-yaw),cos(target-yaw)),pitch:inside ? .78 : .47}
}
function hit(e){
  ray.setFromCamera(new T.Vector2(2*e.offsetX/W-1,1-2*e.offsetY/H),camera)
  const targets=systems.map(s=>s.mesh)
  if(!inside)targets.push(planet.children[0])
  const hit=ray.intersectObjects(targets,false)[0]
  if(hit)return systems.find(s=>s.mesh===hit.object)
  if(inside){
    let nearest=11,found
    for(const p of visible)if(size(p)){
      for(let k=1;k<40;k++){
        const v=(depth?.cluster||inside.local.cluster).localToWorld(p.curve.getPoint(k/40)).project(camera)
        const d=Math.hypot((v.x+1)*W/2-e.offsetX,(1-v.y)*H/2-e.offsetY)
        if(d<nearest){nearest=d;found=p}
      }
    }
    return found
  }
}
canvas.onpointerdown=e=>{
  if(show)return
  canvas.setPointerCapture(e.pointerId)
  flight=null;drag={x:e.offsetX,y:e.offsetY,yaw,pitch}
}
canvas.onpointermove=e=>{
  if(show)return
  if(!drag){
    hover=hit(e);canvas.style.cursor=hover?'pointer':'grab'
    if(inside&&!chosen)$('hint').textContent=hover?.a?hover.a.name+' ↔ '+hover.b.name+' · '+size(hover):(depth?.node||inside).name+' · Drag to orbit'
    return
  }
  const dx=e.offsetX-drag.x,dy=e.offsetY-drag.y
  if(Math.hypot(dx,dy)>4){
    drag.moved=true;setSpin(false)
    yaw=drag.yaw-dx*.008;pitch=Math.max(depth ? .23 : -.55,Math.min(1.22,drag.pitch+dy*.007))
  }
}
canvas.onpointerup=e=>{
  if(drag&&!drag.moved){
    const target=hit(e)
    if(target?.a)inspect(target)
    else focus(target||null)
  }
  drag=null
}
canvas.onpointercancel=()=>drag=null
canvas.onpointerleave=()=>{
  hover=null
  if(inside&&!chosen)$('hint').textContent=(depth?.node||inside).name+' · Drag to orbit'
}
function scale(k){zoom=Math.max(.72,Math.min(2.25,zoom*k))}
canvas.onwheel=e=>{e.preventDefault();if(!show)scale(Math.exp(-e.deltaY*.001))}
$('in').onclick=()=>scale(1.14)
$('out').onclick=()=>scale(1/1.14)
$('spin').onclick=()=>{flight=null;setSpin(!spin)}
$('reset').onclick=()=>{
  if(inside)exitIsland()
  yaw=mode=0;pitch=.26;zoom=1;flight=null;$('density').value='top'
  setSpin(true);focus(null)
}
document.onkeydown=e=>{if(e.key==='Escape')$('back').hidden?$('reset').click():$('back').click()}
function placeLabels(){
  const boxes=[]
  for(const s of systems){
    const p=s.root.localToWorld(V(0,depth ? -.47 : -.85,0))
    s.screen=p.project(camera)
  }
  const order=[...systems].sort((a,b)=>a.screen.z-b.screen.z)
  for(const s of order){
    const pos=s.screen,tag=s.label
    tag.hidden=!!inside&&(depth?depth.t:arrival)<.72
    const w=tag.offsetWidth,h=tag.offsetHeight
    const x=Math.max(w/2+3,Math.min(W-w/2-3,(1+pos.x)*W*.5))
    let y=Math.max(49,Math.min(H-80,(1-pos.y)*H*.5))
    if(depth){
      const desired=y
      for(let j=0;j<16;j++){
        const offset=Math.ceil(j/2)*(h+3)*(j%2?1:-1)
        const candidate=desired+offset
        if(candidate>=45&&candidate<H-62&&!boxes.some(b=>abs(x-b.x)<(b.w+w)/2+2&&abs(candidate-b.y)<h+2)){
          y=candidate;break
        }
      }
    }else for(let j=0;j<10;j++){
      if(!boxes.some(b=>abs(x-b.x)<(b.w+w)/2+3&&abs(y-b.y)<h+3))break
      y+=y>H*.6?-h-4:h+4
    }
    boxes.push({x,y,w})
    tag.style.opacity=chosen&&!touches(chosen,s) ? .42 : 1
    tag.style.left=x+'px';tag.style.top=y+'px'
    tag.classList.toggle('on',s===selected||s===hover||!!(chosen&&touches(chosen,s)))
  }
}
function frame(now){
  requestAnimationFrame(frame)
  if(!W||now-last<28)return
  const dt=Math.min(60,now-last)*.001;last=now
  if(spin&&!drag)yaw+=dt*(inside ? .18 : .059)
  if(spin||inside&&arrival<1)clock+=dt
  if(flight){
    const k=1-Math.exp(-dt*5)
    yaw+=(flight.yaw-yaw)*k;pitch+=(flight.pitch-pitch)*k
    if(abs(flight.yaw-yaw)+abs(flight.pitch-pitch)<.002)flight=null
  }
  const smooth=t=>t*t*(3-2*t)
  const origin=V(0,.12,0)
  let distance=Math.max(12.1,12.6/camera.aspect)/zoom
  if(inside){
    arrival=Math.min(1,arrival+dt/1.28)
    const t=smooth(Math.min(1,arrival/.79))
    const burst=smooth(Math.max(0,(arrival-.47)/.53))
    center.lerpVectors(origin,inside.root.position,t)
    distance=T.MathUtils.lerp(Math.max(12.1,12.6/camera.aspect)/savedView.zoom,Math.max(6.65,5.9/camera.aspect)/zoom,t)-1.38*sin(pi*arrival)
    for(const s of islands){
      const scale=s===inside?(.83+.32*t)*(1-burst):.83*(1-Math.min(1,t*1.7))
      s.root.visible=scale>.01
      s.root.scale.setScalar(Math.max(.001,scale))
    }
    planet.visible=t<.57
    inside.local.cluster.scale.setScalar(Math.max(.001,burst))
  }else center.copy(origin)
  aura.visible=planet.visible
  if(depth)distance=ruleFlight(dt,smooth)
  camera.position.set(sin(yaw)*cos(pitch),sin(pitch),cos(yaw)*cos(pitch)).multiplyScalar(distance).add(center)
  camera.lookAt(center);camera.updateMatrixWorld()
  const detail=chosen||hover?.a
  planet.scale.lerp(V(1,1,1).multiplyScalar(detail ? .66 : selected ? .8 : 1),dt*6)
  planet.traverse(o=>{
    if(o.isMesh){
      o.material.opacity=detail ? .14 : 1
      o.material.depthWrite=!detail&&o!==haze
      o.visible=o!==haze||!detail
      o.castShadow=o!==haze&&!detail
    }
  })
  for(const s of systems){
    const target=chosen ? (touches(chosen,s)?1.04:.49) : s===selected ? 1.14 : selected ? .64 : .83
    if(depth)s.halo.visible=s===selected||s===hover||!!(chosen&&touches(chosen,s))
    const factor=depth?depth.scale*(s.halo.visible?1.09:1):inside?(chosen?(touches(chosen,s) ? .64 : .33):selected?(s===selected ? .73 : .49):.57):target
    s.root.scale.lerp(V(factor,factor,factor),dt*6)
  }
  planet.rotation.y=clock*.13;clouds.rotation.y=clock*.025
  for(const animate of animations)animate(clock)
  for(const [i,p] of pairs.entries()){
    const show=visible.includes(p)&&size(p)>0
    p.arc.visible=p.spark.visible=show
    if(!show)continue
    const lit=chosen||hover===p||hover?.name&&touches(p,hover)
    p.arc.material.color.set(p.color??[0xffca73,0x6fffe3,0xde9cff][mode])
    p.arc.material.opacity=lit?1:depth&&!selected&&!hover?(visible.length>14 ? .16 : .41):hover ? .12 : depth&&visible.length>20 ? .23 : visible.length>11 ? .58 : .86
    if(depth)p.spark.scale.setScalar(.094)
    p.spark.material.opacity=p.arc.material.opacity*1.5
    p.spark.material.color.copy(p.arc.material.color)
    p.curve.getPoint((clock*.21+i*.618)%1,p.spark.position)
  }
  if(depth?.ripple)rippleStep(dt)
  if(inside)(depth?.cluster||inside.local.cluster).updateMatrixWorld(true)
  if(show&&depth.t>=.98)renderShow(dt)
  else {placeLabels();renderer.render(scene,camera)}
  if(!document.body.classList.contains('ready'))document.body.classList.add('ready')
}
resize();refresh();requestAnimationFrame(frame)
