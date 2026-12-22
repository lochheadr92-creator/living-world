// Six landmarks per island. Their order matches the three subdivisions of each family.
const kits=[
  ['garden','silo','field','oven','table','crates'],
  ['bow','sheep','market','well','axe','forest'],
  ['bed','heart','clinic','cradle','kite','tree'],
  ['heart','kite','fire','swords','market','table'],
  ['hammer','fire','home','scroll','table','tower'],
  ['hammer','scroll','oven','market','crates','sign'],
  ['sign','scale','hammer','crates','scroll','steps'],
  ['eye','scroll','tower','lens','scale','crystal']
]
function miniature(g,kind,c){
  const post=(x,z,h=1)=>box(g,wood,x,h/2,z,.08,h,.08)
  const plank=(x,y,z,w,h,d)=>box(g,wood,x,y,z,w,h,d)
  switch(kind){
    case 'field':case 'garden':
      for(let i=-2;i<=2;i++)for(let j=-2;j<=2;j++){
        const h=kind==='field' ? .38+rand()*.23 : .16+rand()*.19
        cone(g,'#628f31',i*.19,h/2,j*.17,.02,.035,h,5)
        rock(g,kind==='field'?gem:['#ef5540','#ffc251','#ba65c6'][Math.abs(i)],i*.19,h,j*.17,.093).scale.y=kind==='field'?1.8:1
      }
      break
    case 'silo':
      cone(g,'#e6bb82',0,.54,0,.35,.35,1,12)
      for(const y of [.18,.86])cone(g,wood,0,y,0,.37,.37,.06,12)
      cone(g,'#b64834',0,1.17,0,0,.46,.36,12);break
    case 'oven':
      box(g,'#a75538',0,.37,0,.84,.65,.68)
      box(g,stone,0,.72,0,.96,.12,.76)
      box(g,'#ff8739',0,.3,.35,.52,.34,.03)
      box(g,stone,.21,.98,-.1,.23,.48,.22);break
    case 'table':case 'bed':case 'cradle':
      for(const x of [-.36,.36])for(const z of [-.21,.21])post(x,z,.4)
      plank(0,.42,0,1,.12,.61)
      if(kind==='table'){
        for(const x of [-.3,0,.3])cone(g,white,x,.52,0,.135,.085,.08)
        rock(g,'#e14830',0,.63,0,.105)
      }else{
        box(g,c,0,.55,0,.93,.2,.55);box(g,white,.29,.69,0,.27,.13,.51)
        if(kind==='cradle')for(const z of [-.29,.29])plank(0,.68,z,1,.24,.06)
      }
      break
    case 'crates':
      for(const [x,y] of [[-.27,.27],[.27,.27],[0,.75]]){
        box(g,'#c37c37',x,y,0,.48,.47,.51)
        for(const k of [-1,1])box(g,gem,x+k*.15,y,0,.04,.49,.53)
      }break
    case 'sheep':
      for(const x of [-.26,.26])for(const z of [-.16,.16])post(x,z,.38)
      rock(g,white,0,.5,0,.42).scale.set(1.2,.87,.9)
      rock(g,stone,.38,.61,.21,.225)
      for(const x of [.28,.48])rock(g,white,x,.66,.397,.043)
      break
    case 'well':
      cone(g,stone,0,.25,0,.41,.45,.42)
      cone(g,'#36cfff',0,.47,0,.35,.35,.02)
      post(-.37,0);post(.37,0);cone(g,'#ae4931',0,1.12,0,0,.7,.41,4).rotation.y=pi/4;break
    case 'forest':case 'tree':
      tree(g,0,0,-.1,1.32)
      if(kind==='forest'){tree(g,-.36,0,.21,.76);tree(g,.34,0,.17,.65)}
      break
    case 'fire':
      for(let i=0;i<9;i++)rock(g,stone,.4*cos(i*.7),.12,.4*sin(i*.7),.12)
      cone(g,'#ff6230',0,.51,0,0,.38,.94,6);cone(g,gem,0,.35,.17,0,.27,.63,5);break
    case 'tower':
      cone(g,'#e8bb82',0,.54,0,.27,.35,1)
      cone(g,c,0,1.28,0,0,.46,.61)
      box(g,gem,0,.79,.28,.14,.28,.06);break
    case 'market':
      for(const x of [-.42,.42])post(x,0,.94)
      plank(0,.36,0,1,.56,.55)
      for(let i=-3;i<=3;i++)box(g,i%2?white:c,i*.15,.95,0,.152,.14,.75).rotation.x=.18
      break
    case 'clinic':case 'home':
      house(g,0,0,0,1.06,kind==='home'?'#cc5334':c)
      if(kind==='clinic')for(const i of [0,1])box(g,'#e52b36',0,.74,.49,.1,.42,.06).rotation.z=i*pi/2
      break
    case 'steps':
      for(let i=0;i<5;i++)box(g,i%2?c:stone,0,.1+i*.092,.4-.2*i,.74,.18+i*.184,.23)
      break
    case 'scale':
      post(0,0,1.16);box(g,gem,0,1,0,1.1,.07,.07)
      for(const x of [-.42,.42]){
        box(g,gem,x,.78,0,.03,.45,.03);cone(g,gem,x,.51,0,.23,.07,.16)
      }break
    case 'hammer':case 'axe':case 'sign':
      post(0,0,1.12)
      if(kind==='sign')for(let i=0;i<3;i++)box(g,[gem,c,white][i],i===1?-.13:.13,.95-i*.25,0,.78,.2,.11)
      else box(g,'#90adc3',kind==='axe' ? .2 : 0,.95,0,.84,kind==='axe' ? .46 : .29,.29)
      break
    case 'scroll':
      box(g,white,0,.63,0,.67,.87,.075)
      for(const y of [.18,1.07])cone(g,wood,0,y,0,.09,.09,.86).rotation.z=pi/2
      for(const y of [.5,.67,.84])box(g,stone,0,y,.05,.44,.036,.02)
      break
    case 'eye':case 'lens':
      ring(g,gem,0,.75,0,.42,.074)
      if(kind==='eye')rock(g,c,0,.75,0,.27)
      else plank(.39,.27,0,.12,.65,.14).rotation.z=.65
      break
    case 'heart':
      for(const x of [-.2,.2])rock(g,'#ff535b',x,.83,0,.3)
      cone(g,'#ff535b',0,.46,0,.49,0,.61,6);break
    case 'kite':case 'crystal':
      shape(g,new T.OctahedronGeometry(.49),c,0,.8,0).scale.y=1.46
      if(kind==='crystal')ring(g,gem,0,.79,0,.58,.034).rotation.x=1.08
      break
    case 'bow':
      ring(g,wood,0,.65,0,.48,.047).scale.x=.54
      box(g,white,0,.66,0,1.13,.045,.045)
      cone(g,stone,.53,.66,0,0,.142,.26,4).rotation.z=-pi/2;break
    case 'swords':
      for(const k of [-1,1])box(g,white,0,.69,0,.11,1.36,.1).rotation.z=k*.65
      break
    default:throw Error('Unknown landmark '+kind)
  }
}
function makeLocal(s){
  const cluster=group(scene,...s.root.position.toArray())
  const nodes=s.ids.map((id,i)=>{
    const data=groups[id],a=tau*i/6
    const color=['#ffcf71','#f59080','#d7a0ff','#7ce4dc','#9cde87','#8fbcff'][i]
    const root=group(cluster,1.43*sin(a),i%2 ? .12 : -.12,-1.42*cos(a))
    const island=group(root)
    cone(island,'#494567',0,-.37,0,.65,.17,.67,9)
    cone(island,'#86614c',0,-.095,0,.71,.65,.16,10)
    cone(island,'#74b353',0,.01,0,.68,.72,.09,10)
    for(let j=0;j<7;j++){
      const b=tau*j/7
      rock(island,j%2?'#388a52':'#789557',cos(b)*.55,.074,sin(b)*.55,.09)
      cone(island,color,.37*cos(b),-.51,.37*sin(b),.095,0,.32,5)
    }
    miniature(island,kits[s.i][i],color)
    for(let j=0;j<5;j++){
      const phi=tau*j/5
      const stone=rock(island,'#564e6b',.46*cos(phi),-.35,.46*sin(phi),.18)
      stone.scale.y=1.45
      rock(island,color,.57*cos(phi),-.66,.57*sin(phi),.043)
    }
    const mesh=bake(island)
    const rim=new T.Mesh(new T.TorusGeometry(.707,.014,6,48),new T.MeshBasicMaterial({color}))
    rim.rotation.x=pi/2;root.add(rim)
    root.scale.setScalar(.57)
    glow(root,color,0,-.58,0,1.6,.5)
    const node={i,color,mesh,root,name:data.name,ids:[id],files:data.files,desc:data.family+' · '+data.files.length+' files. Select a link to see the evidence.'}
    makeLabel(node)
    return node
  })
  const edges=connections(nodes)
  for(const [index,p] of edges.entries()){
    const a=p.a.root.position.clone(),b=p.b.root.position.clone()
    const mid=a.clone().lerp(b,.5)
    mid.y=.045+.086*(index%4)
    mid.x+=(b.z-a.z)*.09
    mid.z-=(b.x-a.x)*.09
    p.curve=new T.CatmullRomCurve3([a,mid,b])
    p.arc=new T.Mesh(new T.TubeGeometry(p.curve,36,.019,6,false),new T.MeshBasicMaterial({transparent:true,depthWrite:false}))
    cluster.add(p.arc)
    p.spark=glow(cluster,'#ffdf8f',0,0,0,.25,1)
  }
  return {cluster,nodes,edges}
}
