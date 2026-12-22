// Rule towns use local coordinates. Doors face the footpath between the two rows.
function townPlan(n){
  const inner=n>9?Math.ceil(n*.34):0
  const street=inner ? .615 : .405
  const scale=inner?Math.min(.235,1.42/inner):Math.min(.34,2.36/n)
  const plots=Array.from({length:n},(_,i)=>{
    const near=i<inner
    const a=near?tau*(i+.5)/inner:tau*(i-inner)/(n-inner)+.24
    const r=near ? .35 : inner ? .885 : .72
    return {x:r*sin(a),z:-r*cos(a),rotation:-a+(near?pi:0),a,r}
  })
  return {plots,scale,street,inner}
}

function ruleHouse(root,color,id,title){
  const model=group(root)
  const tower=/memory|memories|knowledge|learning|watch|reports/i.test(title)||id%6===0
  const shop=/food|store|meal|market|trade|seed|tool/i.test(title)||id%3===1
  const wall=tower ? .86 : shop ? .47 : .61
  const roof=['#177e91','#74539c','#ce5136','#20765e','#a63156','#bd692a'][id%6]
  box(model,'#706078',0,.065,0,.94,.13,.79)
  box(model,'#ffe1ac',0,wall/2+.08,0,.83,wall,.7)
  for(const x of [-.39,.39])for(const z of [-.34,.34])box(model,wood,x,wall/2+.08,z,.065,wall,.065)
  box(model,wood,0,wall+.08,0,.95,.085,.84)
  cone(model,roof,0,wall+.295,0,tower?0:.19,.746,.43,4).rotation.y=pi/4
  box(model,wood,0,.265,.36,.224,.35,.044)
  box(model,gem,.062,.25,.39,.035,.035,.018)
  for(let face=0;face<4;face++){
    const side=group(model)
    side.rotation.y=face*pi/2
    for(const x of [-.245,.245]){
      const z=face%2 ? .42 : .36
      box(side,wood,x,wall*.55+.08,z,.16,.2,.035)
      box(side,'#ffcd52',x,wall*.55+.08,z+.02,.113,.15,.026)
    }
  }
  if(tower){
    box(model,wood,0,wall+.63,0,.032,.35,.032)
    box(model,color,.13,wall+.75,0,.26,.136,.03)
    for(let i=0;i<4;i++){
      const face=group(model)
      face.rotation.y=i*pi/2
      box(face,wood,0,.69,.356,.85,.04,.025)
    }
  }else{
    box(model,'#844845',.28,wall+.4,-.18,.14,.4,.14)
    box(model,'#ffdaae',.28,wall+.6,-.18,.18,.065,.18)
    if(shop)for(let j=-3;j<=3;j++)
      box(model,j%2?color:white,j*.112,.49,.459,.113,.05,.255).rotation.x=.28
    else box(model,color,0,wall+.52,0,.32,.05,.32)
  }
  return bake(model)
}

function buildTown(cluster,plan){
  const {street,scale,plots,inner}=plan
  const terrain=group(cluster)
  const meadow=['#87b84d','#5ba463','#7cb861','#9abd58','#7da054','#93ac50','#66ad78','#70b584'][inside.i]
  const radius=inner?1.09:1.045
  cone(terrain,'#454661',0,-.255,0,radius*.99,.72,.38,36)
  cone(terrain,'#995e45',0,-.088,0,radius,.99,.13,36)
  cone(terrain,meadow,0,-.021,0,radius,radius,.042,48)
  const path=inner ? .116 : .141
  const road=shape(terrain,new T.RingGeometry(street-path/2,street+path/2,72),'#ebbd78',0,.004,0)
  road.rotation.x=-pi/2
  for(const {a,r} of plots){
    const lane=group(terrain)
    lane.rotation.y=-a
    box(lane,'#ecc47f',0,.002,-(street+r)/2,.072,.002,abs(street-r))
  }
  // Stone fountain with a raised basin and a spout.
  const fountain=group(terrain)
  if(inner)fountain.scale.setScalar(.7)
  cone(fountain,'#ceb796',0,.024,0,.18,.2,.05,16)
  cone(fountain,'#38c7db',0,.052,0,.161,.161,.012,16)
  cone(fountain,'#f5d49a',0,.106,0,.029,.057,.11)
  cone(fountain,'#ffdfb9',0,.165,0,.094,.035,.04,12)
  cone(fountain,'#70e7ff',0,.19,0,.078,.078,.012,12)
  rock(fountain,'#bbffff',0,.226,0,.029)
  for(let j=0;j<36;j++){
    const a=j*tau/36,x=sin(a),z=cos(a)
    const crag=rock(terrain,j%2?'#66627b':'#555770',x*radius*.88,-.19,z*radius*.88,.125)
    crag.scale.y=1.35+.61*sin(j*7)
    const r=radius-.046
    if(plots.some(p=>Math.hypot(p.x-r*x,p.z-r*z)<scale*.79+.046))continue
    if(j%3){
      const grove=group(terrain,x*r,0,z*r)
      grove.scale.setScalar(.29+.085*sin(j*8))
      tree(grove,0,0,0,.84)
    }else rock(terrain,'#46894e',x*r,.025,z*r,.069)
  }
  for(let j=0;j<84;j++){
    const a=j*2.4,r=street+(j%2?1:-1)*(path*.5+.018)
    if(plots.some(p=>abs(sin(a-p.a))<.105))continue
    rock(terrain,['#ffcc46','#f68c71','#fff3dc'][j%3],r*sin(a),.01,-r*cos(a),.012)
  }
  bake(terrain)
  const people=Array.from({length:inner?9:7},(_,i)=>townWalker(cluster,i,inner ? .124 : .154))
  let time=0
  return {people,advance(dt){
    time+=dt
    for(const [i,person] of people.entries()){
      const direction=i%2?1:-1
      const r=street+direction*path*.265
      const distance=time*(direction>0 ? .133 : .113)
      const a=tau*i/people.length+direction*distance/r
      const phase=distance/person.height*8.6
      person.root.position.set(r*sin(a),.009+.003*abs(sin(phase)),r*cos(a))
      person.root.rotation.y=a+direction*pi/2
      for(const [j,limb] of person.limbs.entries())limb.rotation.x=sin(phase)*(j===0||j===3?1:-1)*(j<2 ? .47 : .58)
    }
  }}
}

function townWalker(cluster,i,height){
  const root=group(cluster),body=group(root),limbs=[]
  const shirt=['#e03531','#1968cf','#ffbe1a','#8d36ae','#17988d','#f67832','#cc357b'][i%7]
  const skin=['#ffbc84','#ad6441','#ef9864'][i%3]
  root.scale.setScalar(height)
  cone(body,shirt,0,.51,0,.158,.186,.36,7)
  rock(body,skin,0,.804,0,.186)
  const hair=i%2?'#4a2926':'#7e4020'
  cone(body,hair,0,.91,-.02,.141,.195,.119)
  if(i%3===0){
    cone(body,'#ffcd63',0,.95,0,.276,.276,.035)
    cone(body,'#df8d35',0,1,0,.112,.158,.09)
  }
  for(const side of [-1,1])box(body,'#302335',side*.065,.81,.16,.033,.047,.023)
  bake(body)
  for(let j=0;j<4;j++){
    const leg=j<2,limb=group(root,(j%2?1:-1)*(leg ? .077 : .175),leg ? .34 : .614,0)
    box(limb,leg?'#273251':shirt,0,-.128,0,.098,.265,.11)
    box(limb,leg?'#442633':skin,0,-.279,.025,.105,.098,leg ? .155 : .104)
    bake(limb);limbs.push(limb)
  }
  return {root,limbs,height}
}
