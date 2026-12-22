// The little stage borrows two residents from the current town. No world state is advanced.
let show=null
function stageProp(parent,kind){
  const g=group(parent)
  const bark='#804638',cream='#ffe3ad',teal='#2daea4',red='#ef5053'
  const limb=(x,y,z,w,h,d,c)=>box(g,c,x,y,z,w,h,d)
  const bar=(x,y,z,w,h,d)=>limb(x,y,z,w,h,d,bark)
  function ball(x,y,z,r,c){return rock(g,c,x,y,z,r)}
  switch(kind){
    case 'house':house(g,0,0,0,1.25,'#c94434');break
    case 'frame':
      for(const x of [-.47,.47])for(const z of [-.32,.32])bar(x,.4,z,.08,.8,.08)
      for(const x of [-.47,.47])bar(x,.8,0,.09,.09,.82)
      for(const z of [-.32,.32])bar(0,.8,z,1.08,.09,.09)
      break
    case 'tree':tree(g,0,0,0,1.45);break
    case 'sprout':bar(0,.18,0,.04,.36,.04)
      for(const side of [-1,1])ball(side*.09,.25,0,.11,'#5bab32').scale.y=.65
      break
    case 'grain':
      for(let j=-2;j<=2;j++){
        const stalk=limb(j*.063,.19,0,.026,.38,.025,'#d78b33')
        stalk.rotation.z=-j*.1
        ball(j*.079,.4,0,.054,'#ffcb3d').scale.y=2
      }
      break
    case 'water':case 'well':
      cone(g,kind==='well'?'#87747e':'#4dbde2',0,.08,0,.42,.41,.16,12)
      cone(g,'#56defa',0,.165,0,.37,.37,.02,12)
      break
    case 'cart':case 'crate':case 'trap':
      for(let j=0;j<3;j++)limb(0,.09+j*.108,0,.58,.1,.41,j===1?'#a46235':'#cd8946')
      for(const x of [-.22,.22])bar(x,.19,.21,.05,.38,.04)
      if(kind==='cart')for(const z of [-.26,.26])ring(g,bark,0,.13,z,.168,.04)
      if(kind==='trap')bar(0,.49,0,.04,.4,.04).rotation.z=.7
      break
    case 'bed':limb(0,.12,0,1.36,.24,.67,'#765745');limb(0,.27,0,1.3,.12,.63,teal);limb(-.46,.36,0,.34,.12,.6,cream);break
    case 'fire':
      for(let i=0;i<8;i++)ball(.28*sin(i*pi/4),.066,.28*cos(i*pi/4),.085,'#72738a')
      cone(g,'#ff6529',0,.29,0,0,.225,.58,7);cone(g,'#ffca31',0,.22,.096,0,.151,.42,6);break
    case 'grave':limb(0,.26,0,.41,.52,.16,'#7c8199');limb(0,.29,.09,.22,.04,.035,cream);limb(0,.29,.09,.04,.24,.035,cream);break
    case 'flag':bar(0,.47,0,.033,.94,.033);limb(.2,.82,0,.4,.24,.05,red);break
    case 'book':limb(0,.147,0,.4,.31,.09,teal);limb(0,.15,.05,.32,.24,.02,cream);break
    case 'log':bar(0,.09,0,.59,.17,.17);break
    case 'spear':bar(0,0,0,1.28,.042,.042);cone(g,'#d3e3ff',.71,0,0,0,.083,.26,5).rotation.z=-pi/2;break
    case 'tool':bar(0,.18,0,.051,.45,.054);limb(.025,.41,0,.31,.145,.142,'#5e6885');break
    case 'fish':ball(0,.15,0,.15,teal).scale.x=1.6;cone(g,teal,.23,.15,0,.14,0,.17,4).rotation.z=-pi/2;break
    case 'wolf':case 'deer':case 'sheep':{
      const c=kind==='wolf'?'#6c7587':kind==='deer'?'#b87545':cream
      ball(0,.41,0,.264,c).scale.x=1.52
      ball(-.34,.56,0,.211,c)
      for(const z of [-.132,.132]){
        cone(g,c,-.31,.78,z,0,.08,.18,4)
        ball(-.465,.59,z,.03,'#261d27')
        for(const x of [-.21,.21])limb(x,.18,z,.082,.36,.088,'#563d3c')
        if(kind==='deer')bar(-.31,.86,z,.05,.39,.05).rotation.z=.32
      }
      ball(-.543,.51,0,.06,'#2b2532')
      break
    }
    case 'heart':
      for(const x of [-.099,.099])ball(x,.17,0,.135,red)
      cone(g,red,0,.046,0,.211,0,.27,4);break
    case 'ball':ball(0,0,0,.144,'#ff7342');break
    case 'child':break // The second actor plays the child.
    case 'bread':case 'wool':case 'meat':case 'ore':case 'coal':
      ball(0,.12,0,.154,{bread:'#e79534',wool:cream,meat:red,ore:'#758698',coal:'#343143'}[kind]).scale.x=1.35
      break
    default:throw Error('Unknown prop '+kind)
  }
  if(g.children.length)bake(g)
  return g
}

function stageSet(){
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(34,1,.05,30)
  scene.add(new T.HemisphereLight(0xfff5e2,0xb3caff,1.65))
  const light=new T.DirectionalLight(0xffedc6,2.43)
  light.position.set(-3,6,3);light.castShadow=true
  light.shadow.mapSize.set(1024,1024);light.shadow.normalBias=.009
  scene.add(light)
  const land=group(scene)
  cone(land,'#4a4967',0,-.25,0,2.39,1.99,.44,32)
  cone(land,'#86b965',0,-.056,0,2.412,2.38,.108,40)
  cone(land,'#e4b978',0,-.012,0,1.92,1.91,.026,48).scale.z=.51
  for(let j=0;j<14;j++){
    const a=j*2.4
    rock(land,'#5b5470',2.12*cos(a),-.25,2.12*sin(a),.23)
    if(sin(a)<-.33)tree(land,2.1*cos(a),0,2.1*sin(a),.78+.26*cos(j))
    if(sin(a)>.55)rock(land,j%2?'#f5cf46':'#ff967d',1.8*cos(a),.03,1.45*sin(a),.06)
  }
  bake(land)
  return {scene,camera,light}
}

function startShow(s){
  endShow()
  setSpin(false);flight=hover=drag=null
  show={s,time:0,paused:false}
  $('badge').style.opacity=0
  $('sceneTitle').textContent=s.name+' · '+s.title
  $('caption').textContent=s.act.cue
  $('freeze').textContent='Ⅱ Pause'
  $('elapsed').value=0
  $('show').hidden=false
  document.querySelector('main').classList.add('playing')
}
function endShow(){
  if(depth?.ripple){
    depth.ripple=null
    $('echo').hidden=true
  }
  if(!show)return
  if(show.stage){
    for(const person of show.cast){
      depth.cluster.add(person.root)
      person.root.rotation.set(0,0,0)
      person.root.visible=true
      person.root.scale.setScalar(person.height)
    }
    depth.town.advance(0)
    show.stage.light.shadow.dispose()
    show.stage.scene.traverse(o=>{
      if(o.isMesh)o.geometry.dispose()
      if(o.material&&o.material!==material)o.material.dispose()
    })
  }
  show=null
  $('show').hidden=true
  document.querySelector('main').classList.remove('playing')
}
$('freeze').onclick=()=>{
  show.paused=!show.paused
  $('freeze').textContent=show.paused?'▷ Play':'Ⅱ Pause'
}
$('finish').onclick=()=>endShow()

const marks={cross:'✕',memory:'✦',heart:'♥',worry:'?',moon:'☾',sun:'☀',star:'★',note:'♪',fever:'!',clock:'◷',flee:'››',drop:'◆'}
function prepareShow(play){
  const {action,item,result}=play.s.act
  const stage=play.stage=stageSet()
  play.cast=depth.town.people.slice(0,2)
  for(const person of play.cast)stage.scene.add(person.root)
  play.object=stageProp(stage.scene,item)
  if(!marks[result])play.output=stageProp(stage.scene,result)
  if(['work','teach','watch','build','dismantle','harvest','fish','record','defend'].includes(action))
    play.hand=stageProp(stage.scene,action==='defend'?'spear':action==='fish'?'log':action==='record'?'book':'tool')
}
function pose(person,x,z,angle,height,walk,swing,time){
  const {root,limbs}=person
  root.rotation.set(0,angle,0)
  root.scale.setScalar(height)
  const phase=sin(time*11)
  root.position.set(x,.023+.032*abs(phase)*walk,z)
  for(const [i,limb] of limbs.entries()){
    limb.rotation.x=walk*phase*(i===0||i===3?1:-1)*.56
    if(i>=2)limb.rotation.x-=swing
  }
}
function renderShow(dt){
  if(!show.stage)prepareShow(show)
  const {stage,s,cast:[actor,guest],object,output,hand}=show
  const {scene,camera}=stage
  const {action,item,result,cue}=s.act
  if(!show.paused)show.time+=dt
  const t=show.time
  const ease=(a,b)=>{const u=T.MathUtils.clamp((t-a)/(b-a),0,1);return u*u*(3-2*u)}
  const arrive=ease(.1,2.1),act=ease(2.1,4.3),finish=ease(4.35,5.5)
  const motion=sin(arrive*pi),beat=sin(t*6)*sin(act*pi)
  const is=(...names)=>names.includes(action)
  const pair=is('meet','talk','teach','watch','share','give','feed','play','join','grow','hide','comfort','sing','refuse')||item==='child'||[210,314,328].includes(s.id)
  const small=[120,156,208,211,212,280,302].includes(s.id)
  const child=item==='child'||[210,211,214,215,302].includes(s.id)
  const x=-1.58+1.07*arrive
  pose(actor,x,.13,1.13,small ? .73 : 1,motion,0,t)
  pose(guest,1.5-arrive,.1,-1.14,child ? .64 : 1,motion,0,t)
  guest.root.visible=pair
  actor.root.visible=true
  object.position.set(pair?0:.15,.015,pair?-.73:.11)
  object.scale.setScalar(1)
  object.visible=true
  if(output){
    output.visible=finish>0
    output.position.set(pair?1.16:.42,.018,pair?-.32:.08)
    output.scale.setScalar(finish)
  }
  if(hand){
    hand.position.set(x+.29,.53,.27)
    hand.rotation.z=-.73+.79*beat
  }
  const gesture=(who,angle)=>{for(const limb of who.limbs.slice(2))limb.rotation.x=-angle}
  const bend=amount=>{actor.root.rotation.x=amount;actor.root.position.x+=.045*amount}
  const carry=(u=0)=>{
    gesture(actor,1.38)
    object.scale.setScalar(.68)
    object.position.set(x+.32+.46*u,.51-.4*u,.27)
  }
  switch(action){
    case 'store':case 'carry':case 'haul':
      if(output){output.visible=true;output.scale.setScalar(.88);output.position.x=.86}
      carry(act)
      if(action==='haul'){object.position.y=.05;object.position.x=x+.5}
      bend(.39*sin(pi*act));gesture(actor,1.36*(1-act))
      break
    case 'give':case 'feed':
      carry();object.position.x=T.MathUtils.lerp(x+.31,.32,act)
      object.position.y=.51+.16*sin(pi*act)+(action==='feed'?(child?0:.28):child?-.15:0)*act
      gesture(actor,1.5*(1-finish));gesture(guest,act*1.45*(1-finish))
      if(action==='feed')object.scale.setScalar(.62*(1-finish))
      break
    case 'collect':case 'harvest':case 'fish':
      bend(.6*sin(pi*act));gesture(actor,1.35*act)
      if(output){
        output.visible=act>.15;output.scale.setScalar(.72*act)
        output.position.set(.15-.35*act,.05+.45*act,.29)
      }
      if(is('collect','harvest'))object.scale.setScalar(1-act)
      break
    case 'build':case 'dismantle':
      object.scale.y=action==='build'?.08+.92*act:1-act
      gesture(actor,arrive*(1.25+.7*beat)*(1-finish))
      if(output)output.position.x=1.12
      break
    case 'teach':case 'work':case 'record':case 'watch':
      object.position.set(.04,.06,.05)
      bend(.24*arrive*(1-finish));gesture(actor,arrive*(1.24+.7*beat)*(1-finish))
      if(pair)gesture(guest,.9*act)
      if(output){object.scale.setScalar(1-finish);output.position.set(.02,.07,.08)}
      break
    case 'eat':case 'drink':
      bend(.41*sin(pi*act));gesture(actor,1.91*act*(1-finish))
      if(action==='eat'){object.position.set(.1-.4*act,.07+.64*act,.25);object.scale.setScalar(1-finish)}
      else object.scale.y=1-.52*act
      break
    case 'plant':case 'place':case 'wilt':
      carry(act);bend(.45*sin(pi*act));gesture(actor,1.4*(1-act))
      if(output){object.scale.setScalar(.68*(1-finish));output.position.x=.34}
      if(action==='wilt'){object.rotation.z=-1.53*act;object.scale.setScalar(.7-.42*act)}
      break
    case 'play':
      for(const [i,p] of [actor,guest].entries()){
        const hop=Math.max(0,sin(t*5+i*pi))*arrive
        p.root.position.y+=hop*.135
        gesture(p,arrive*(1.1+hop))
      }
      object.position.set(.32*sin(t*3.3),.54+.38*abs(cos(t*3.3)),.19)
      break
    case 'meet':case 'talk':case 'sing':case 'share':case 'recall':case 'refuse':
      gesture(actor,arrive*(1+.44*sin(t*4)));gesture(guest,act*(.87+.43*cos(t*4)))
      if(action==='recall')actor.root.rotation.y=1.1*arrive
      if(item==='heart'){object.position.set(0,1.05+.14*sin(t*3),.08);object.scale.setScalar(act)}
      if(action==='sing')for(const p of [actor,guest])p.root.rotation.z=.12*sin(t*5)
      if(action==='refuse')guest.root.position.x+=.84*act
      if(action==='share')object.position.set(0,.42,.19)
      break
    case 'comfort':
      for(const [i,p] of [actor,guest].entries()){
        p.root.rotation.y=(i?-.32:.32)*arrive
        p.root.position.x+=(i?-1:1)*.22*act
        p.root.position.y-=.27*act
        for(const leg of p.limbs.slice(0,2))leg.rotation.x=-1.42*act
      }
      break
    case 'join':case 'grow':
      if(action==='grow')guest.root.scale.setScalar(.48+.21*arrive+.31*finish)
      else for(const p of [actor,guest]){p.root.rotation.y*=1-act;p.root.position.z+=.48*act}
      break
    case 'hide':
      guest.root.position.set(.04+.82*finish,.03,-1.05+.91*finish)
      actor.root.rotation.y=1.25+act-.98*finish
      break
    case 'defend':
      object.position.x=1.18-.86*arrive+1.42*finish
      object.rotation.y=pi*finish
      hand.position.x=x+.27+.15*beat;hand.rotation.z=.04
      gesture(actor,1.42*arrive)
      break
    case 'tend':case 'catch':
      object.position.x=1.22-.87*arrive
      object.position.y+=motion*.05*abs(sin(9*t))
      if(action==='tend'){bend(.38*act);gesture(actor,act*1.3);actor.root.position.x+=.2*act}
      if(output)output.position.set(action==='catch' ? .33 : 1.08,.03,.19)
      break
    case 'stop':
      actor.root.position.x-=.75*finish;actor.root.rotation.y-=2.21*act
      gesture(actor,1.7*sin(pi*act))
      if(output)output.position.x=1
      break
    case 'detour':
      object.position.x=0
      pose(actor,-1.52+2.84*ease(0,5.5),.85*sin(pi*ease(0,5.5)),1.45,1,1-finish,0,t)
      if(output)output.position.z=-.6
      break
    case 'enter':
      object.position.x=.54;actor.root.position.x+=1.06*act;actor.root.position.z+=.52*sin(pi*act)
      actor.root.visible=act<.96
      break
    case 'fall':case 'sleep':case 'wake':{
      const lie=action==='wake'?1-act:act
      actor.root.rotation.set(0,0,pi*.5*lie)
      actor.root.position.set((action==='wake' ? .55 : x+1.19*act),.023+(action==='fall' ? .19 : .55)*lie,.12)
      if(action==='fall'){object.visible=finish>0;object.position.z=-.36;if(output)output.visible=false}
      break
    }
    default:throw Error('Unknown action '+action)
  }
  const badge=$('badge')
  badge.textContent=marks[result]||''
  badge.style.opacity=finish
  badge.style.transform='translateY('+((1-finish)*18)+'px)'
  const last=outcome(s)
  $('caption').textContent=t<4.55?cue:last
  $('elapsed').value=t
  camera.aspect=W/H
  camera.position.set(.52*sin(t*.6),2.14,Math.max(5.55,6.5/camera.aspect)-.36*arrive)
  camera.lookAt(0,.46,0);camera.updateProjectionMatrix()
  renderer.render(scene,camera)
  if(t>=7){endShow();beginRipple(s)}
}

// Pairs are unordered. The sentence gives the direction or explains a common input.
// Only present a comparison if the atlas independently found a local source link.
const examples=new Map()
function compare(a,b,text){
  examples.set(Math.min(a,b)+'-'+Math.max(a,b),text)
}
compare(325,326,'The maker finishes a tool. Pride in that success can lift their wellbeing.')
compare(326,328,'Seeing the friend brings back a warm memory. That memory can lift the villager’s mood again.')
compare(327,328,'One good experience can leave two traces. It may change a favourite activity and become a memory. Remembering it does not teach the preference again.')
compare(326,327,'A good experience can improve how someone feels now and make a similar activity more appealing later.')
compare(31,326,'A preferred job can win a close choice. How it turns out can matter for the worker’s wellbeing.')
compare(38,326,'Seeing the building finished can give the resident a satisfying moment.')
compare(38,119,'Finishing the intended work gives the resident an outcome they can take satisfaction in.')
compare(2,46,'The family sees winter coming. The reserve plan gives them a reason to store grain that will keep.')
compare(2,253,'The longer the shortage to cover, the more food the household has reason to put away.')
compare(46,253,'A longer reserve target can mean storing more grain before winter.')
compare(2,288,'A household that sees a shortage can seek food from a neighbour as well as gathering it.')
compare(272,288,'A neighbour with spare meat may have something to offer a household asking for food.')
compare(122,125,'Butchery supplies fresh meat. A suitable facility can then dry or smoke it.')
compare(122,149,'A small preserved portion can be collected when it is ready.')
compare(125,149,'Cutting up the carcass makes it possible to prepare a recipe-sized portion.')
compare(135,152,'A solid home comes first. The family can then start a cellar for its food.')
compare(286,322,'Knowing there is food and having permission to use it can make a shared breakfast possible.')
compare(90,322,'Leftovers remain at the meal site. A diner still needs access and carrying room to take them.')
compare(267,270,'Keeping livestock creates a possible source of meat. The yield determines how many portions it provides.')
compare(226,268,'A larger grain harvest can leave more feed for animals.')
compare(129,292,'Keeping sheep creates a need for water. The keeper can stock it before the flock gets thirsty.')
compare(129,293,'A fed and watered sheep can regain health.')
compare(129,269,'If a sheep dies, the household can still recover its carcass.')
compare(129,300,'A sheep housed in an open paddock can move around within it.')
compare(129,151,'A keeper can look for other food before deciding to slaughter a sheep.')
compare(276,292,'Starting near water gives the animals access. Later a keeper can stock water at their housing.')
compare(276,293,'Access to water helps animals meet one of the conditions for recovery.')
compare(292,312,'A new keeper who cannot find water can ask the former keeper where to fill up.')
compare(292,297,'Water put aside for animals can be left in the pen instead of taken for another job.')
compare(293,297,'Protecting feed and water helps keep both supplies available for recovery.')
compare(125,269,'Recovering a carcass gives the butcher something to cut into portions.')
compare(125,271,'The carcass must still be usable when the butcher gets to work. Slower spoilage gives more time.')
compare(125,130,'Butchery provides parts that can become ingredients for other work.')
compare(269,271,'Slower spoilage gives the keeper longer to retrieve the carcass.')
compare(87,88,'Weather can replenish water while a flood can block the path to it.')
compare(134,236,'The well gives access to groundwater. Each draw takes from a finite supply.')
compare(87,134,'A well and a natural pool both have limited supplies. Drawing water uses some of what remains.')
compare(110,118,'Finding water is useful only if the thirsty person can reach it in time.')
compare(114,118,'A ripe harvest can help a hungry resident if there is time, access and pack space.')
compare(58,63,'Leaving spare seed at home frees pack space that could otherwise block a handover.')
compare(63,68,'A full pack can block a handover. A helper can use a known household store for water instead.')
compare(68,95,'If a carer fetches water but cannot hand it over, home storage offers another destination.')
compare(63,95,'A carer who cannot give food to someone with a full pack may leave it at home.')
compare(86,137,'A living cutting can grow into a new source where the land permits it.')
compare(9,195,'A cold resident may need to interrupt other work to seek warmth or shelter.')
compare(120,210,'A child can build skills by watching an adult demonstrate an age-appropriate task.')
compare(120,211,'A child with free time can choose from more ways to play.')
compare(28,211,'Free time gives children the opportunity to play.')
compare(28,215,'A toy gives children another way to spend their free time.')
compare(211,317,'Children playing near one another can become more familiar.')
compare(106,173,'A carer can see distress up close. Once apart, they must use the last signs they remember.')
compare(6,14,'Death happens first. Other people learn of it only when they see it or receive news.')
compare(6,93,'After a fatal injury, the person’s goods remain to be passed on.')
compare(6,190,'After a death the grave needs a suitable site away from entrances.')
compare(14,93,'A survivor can learn about the death while the goods still await transfer.')
compare(13,317,'A meeting can leave a lasting trace of familiarity even after the encounter ends.')
compare(95,97,'A helper can fetch supplies during illness and hand responsibility back after recovery.')
compare(260,317,'Familiarity can grow through encounters. Courtship is another choice when two people meet.')
compare(263,285,'Someone who received company during grief may later return a kindness with spare food.')
compare(98,102,'A repair promise can lead to a timber trip. Finishing the patch settles the promise.')
compare(229,230,'The building site creates demand for a part. The reduced weight changes how strongly that competes with other work.')
compare(229,257,'A needed part in a workshop counts toward the job only when the worker can take it.')
compare(229,266,'A missing building part can lead to a workshop job and a trip for an ingredient.')
compare(257,266,'When the worker can use the needed supply, the workshop errand can remain feasible.')
compare(96,123,'Fuel fetched for fire duty can keep a household hearth warm.')
compare(3,124,'Insulation and sleeping gear help residents stay warm inside the house.')
compare(3,289,'A neighbour who offers a bed gives the traveller somewhere indoors to sleep.')
compare(7,108,'Once a household claims a site, a builder can fetch the missing materials for that home.')
compare(7,100,'Someone who hears about the shortage can help supply the building while protecting a reserve.')
compare(24,104,'Sitting down together gives family members time to share customs and news about work.')
compare(80,307,'News about a delivery can tell a helper what happened when they were not there to see it.')
compare(80,82,'When people learn the outcome of a promise, they can update what they expect next time.')
compare(80,85,'Seeing the materials arrive gives the requester evidence that the promised share was delivered.')
compare(81,82,'A missed attempt can affect expectations while the final deadline is still ahead.')
compare(82,101,'A requester who expects a promised delivery can avoid a duplicate trip.')
compare(84,101,'Once cancellation is known, the requester need no longer rely on the old delivery.')
compare(83,84,'Finding that a job is impossible can give a requester a reason to cancel it.')
compare(53,92,'A survivor who heard about unfinished work has information needed to continue it.')
compare(94,296,'Passing on an animal round is one way a living worker can hand over responsibility.')
compare(143,248,'A workshop plan can become a proposal for neighbours to share the workplace.')
compare(12,185,'More buildings can extend the recorded boundary of a township.')
compare(12,15,'A township provides a setting for neighbours to decide on a shared project.')
compare(15,23,'A resident’s allegiance can affect which proposal they support.')
compare(42,49,'A diner who saw the storehouse built can remember the meal as a benefit of that project.')
compare(126,127,'A hunter can put a trap where they remember seeing deer.')
compare(126,131,'An armed trap can catch a passing deer. Setting it alone produces no catch.')
compare(126,153,'A net can hold a catch until the fisher has room to take it home.')
compare(127,128,'A remembered trail guides the site choice. The hunter can then stick to that destination.')
compare(127,131,'A familiar trail may bring a deer past a trap. A real encounter is still needed.')
compare(131,133,'A deer encounter can leave a catch for the trapper to find on the next visit.')
compare(131,150,'Once the deer is caught and the trapper knows, they can collect it before resetting.')
compare(133,150,'Checking the trap reveals whether there is still a catch to recover.')
compare(150,153,'Knowing a catch is waiting helps plan collection, but the fisher still needs pack space.')
compare(294,295,'Seeing someone make a tool gives a neighbour a lead when it needs repair.')
compare(294,313,'A failed repair can leave a kindness to make up for with spare food.')
compare(18,41,'A learner who lacks the procedure can ask someone to show it.')
compare(18,52,'Metalworking requires particular techniques that a worker can learn.')
compare(41,52,'A smith can answer a request for a lesson by demonstrating forging.')
compare(10,50,'Charcoal kept for the smithy can supply a later batch of work.')
compare(50,60,'Planning a batch requires a recipe that matches the tools and materials available.')
compare(50,61,'A batch can stall if the required tool goes missing partway through.')
compare(50,64,'A missing essential tool can become the first errand in a batch plan.')
compare(50,249,'A larger oven load lets a baker turn more ingredients into bread in one batch.')
compare(60,64,'The chosen recipe determines which tool must come first.')
compare(61,64,'Checking the tool reveals a shortage. Finding that essential tool can come before optional upgrades.')
compare(43,51,'A maker can remember a request and later offer what the customer needed.')
compare(33,247,'An errand load is worth keeping when a worker chooses which leftover to put down.')
compare(205,206,'The two-portion allowance helps determine which food to keep when lightening a load.')
compare(206,208,'Children are exempt from the ordinary two-portion limit.')
compare(20,54,'Relocation can bring consenting household members together while others stay behind.')
compare(8,57,'A job requiring metal can send the maker looking for ore.')
compare(58,309,'Storing spare seed can make room for the grain the farmer expects to harvest.')
compare(267,291,'Knowing which animals belong to the household lets the keeper plan suitable pens.')
compare(57,73,'A failed search for tool materials can redirect the maker to another source.')
compare(34,37,'Even if a full supply trip stalls, a builder carrying some materials can make a partial delivery.')
compare(34,323,'A stalled cart plan has a seven-day window. Progress can restart that wait.')
compare(36,37,'Materials released for housing can travel to the home site in smaller loads.')
compare(50,118,'A batch plan still needs a step the worker can actually perform.')
compare(310,311,'A failed journey can inform a later choice. Remembering a flood can send a thirsty traveller elsewhere.')
compare(167,168,'Someone caring for a child may later need a sitter they know can help.')
compare(174,175,'The new empty-source report corrects the listener only if they previously believed food was there.')
compare(174,176,'After learning the source is empty, the listener can pass the warning to another neighbour.')
compare(175,176,'Passing on a warning can correct another person’s outdated belief.')
compare(320,322,'Finding a full store sends a helper looking for another known place they may use.')
compare(319,321,'Shelter can look inviting at dusk, but a failing roof can interrupt the night’s sleep.')
compare(1,29,'The original world produces events. Keeping the original participants preserves who was involved.')

function outcome(s){
  const text=s.description.split(/(?<=\.) /)[0]
  return text.length>160?s.act.cue:text
}
function sceneControls(s){
  const replay=add('button','▶ Replay example');replay.id='replay'
  replay.onclick=()=>startShow(s)
  depth.links=visible.map(p=>({p,to:other(p,s),text:examples.get(p.a.id+'-'+p.b.id)})).filter(l=>l.text)
  const panel=add('div','');panel.id='effect'
  add('small','How the rules fit together',panel)
  if(!depth.links.length)add('p',visible.length?'These buildings share code. No direct effect is established here.':'No linked buildings in this town.',panel)
  for(const link of depth.links){
    const row=add('div','',panel)
    const button=add('button',link.to.name+' · '+link.to.title+' →',row)
    button.onclick=()=>focus(link.to)
    add('p',link.text,row);link.row=row
  }
}
function beginRipple(s){
  if(depth.links?.length)depth.ripple={s,time:0}
}
function rippleStep(dt){
  const r=depth.ripple
  if(!r)return
  r.time+=dt
  const i=Math.floor(r.time/5)
  const link=depth.links[i]
  for(const item of depth.links)item.row.classList.toggle('current',item===link)
  if(!link){depth.ripple=null;$('echo').hidden=true;return}
  $('echo').hidden=false
  $('echo').textContent=r.s.name+' ↔ '+link.to.name+' · '+link.text
  for(const p of visible){
    const lit=p===link.p
    p.arc.material.opacity=lit?1:.1
    p.spark.visible=lit
    if(lit){
      const u=Math.min(1,(r.time%5)/1.65)
      p.curve.getPoint(p.a===r.s?u:1-u,p.spark.position)
      p.spark.scale.setScalar(.19)
      link.to.halo.visible=u>.8
    }
  }
}
