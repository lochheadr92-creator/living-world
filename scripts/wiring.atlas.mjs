import {buildSync} from 'esbuild'
import {join} from 'node:path'
import ts from 'typescript'
import {readFileSync} from 'node:fs'
import {sections,grouped} from './wiring.groups.mjs'

// Group-level evidence remains inspectable down to the file and line of each reference.
export function atlas(nodes,rules,program,files){
  grouped(nodes,rules) // validate the same partition as the section map
  // Preserve the sixteen original areas. Within each, name two explicit file
  // sets and the remaining set. The parent partition is validated by grouped().
  const cuts={
    'Crops':['Crop varieties','farm_products farm_scale farm_species','Seed stocks','seed_storage grain_kept wild_seed','Fieldwork'],
    'Animals':['Hunting','hunting wolf_fight wolf_skin wildlife_checks wildlife','Herds','livestock livestock_care livestock_food livestock_housing livestock_upkeep livestock_water open_paddock hand_feeding keeper_advice herd_value','Butchery'],
    'Land & water':['Water','flood flood_access groundwater hydrology stored_water stored_water_access water_access water_search wells','Gathering','act_resource fishing_rods gather_diagnostics gather_review gathering_advice gathering_knowledge sources','Ecosystems'],
    'Food stores':['Preservation','cellars brewing preservation bread_feeds oven_load','Meals','breakfast doorway_meal eat_in_hand meals meal_danger meal_leftovers nourishment tableeating variety_315','Food reserves'],
    'Health':['Sleep','bedtime night_experience night_sleep night_wait','Vital needs','daily_routines metabolism needs illness fever_sign','Care'],
    'Family':['Birth','birth_ask_late birth_help parent_decides','Childhood','child_feeding child_pace child_talk_316 child_tasks childhood childhood_rules coming_of_age development settle_child','Life stages'],
    'Feelings':['Mood','rules_328 rules_327 achievement mood temperament tool_pride wellbeing','Play','dance hide_seek leisure play song toys','Company'],
    'Social ties':['Disputes','argue_once grievance make_up mediation misdeeds standing_up','Occasions','occasion_participation occasion_recovery occasions traditions reunion welcome','Relationships'],
    'Homes':['Construction','act_build bench_access builder_fetches buildings construction_access construction_finish layout_claims layout_words repair_duty review_repairs retire_lean_to shared_builders shared_stone shared_yard site_supply hall_repair','Warmth','evening_fire hearth hearth_scenes warmth_duty winter_shelter','Housing'],
    'Workshops':['Tools','tools tool_feasibility toolreg smithy_iron wooden_spear mending passive_gear gear_stock','Skills','apprentice crews helper_learning occupation occupation_storage skill_coaching techniques trade trade_switch work_handover','Production'],
    'Trade & travel':['Exchange','customers economy exchange_journeys household_loans loan_history local_demand market_contact reserved_goods','Hauling','carry_more cart_priority carts delivery_place errand_load leave_heaviest light_pack pack_materials picked_up pile_access store_removal swap_and_fire taken_from transport','Travel'],
    'Community':['Promises','promise_delays promise_expectations promise_knowledge promise_outcomes promise_targets promised_supply request_cancellation stalled_ask','Cooperation','chore_handover founding_coop handover_outcome handover_state shared_offer shared_projects responsibilities succession','Civic life'],
    'Choices':['Options','options_places options_social options_survival options_work optutil','Ranking','decision decision_ledger external','Activities'],
    'Plans':['Supplies','project_acquire project_hand_inputs project_room','Proposals','proposal_belief proposals','Plan steps'],
    'Knowledge':['Perception','knowledge perception seen_stock witness_sight found_empty','Learning','learning memory_retention source_learning task_experience','Reports'],
    'Engine':['Inspection','inspect inspect_flood inspect_home_plan inspect_household_food inspect_observer inspect_water inspect_work probe labels shown time_text','Rules','rules rules_318 rules_319 rules_320 rules_321 rulesversion support_floor experiment experiment_presets experiment_generation profiles','World state']
  }
  const groups=sections.flatMap(([, ,items])=>items.flatMap(([family,list])=>{
    const [a,first,b,second,c]=cuts[family]
    const files=list.split(' ')
    const left=first.split(' '),right=second.split(' ')
    const rest=files.filter(f=>!left.includes(f)&&!right.includes(f))
    if(!rest.length||[...left,...right,...rest].sort().join()!==files.sort().join())throw Error('Bad subdivision: '+family)
    return [[a,left],[b,right],[c,rest]].map(([name,files])=>({name,family,files,fields:{},gates:{}}))
  }))
  const owner=new Map(groups.flatMap((g,i)=>g.files.map(f=>[f,i])))
  const checker=program.getTypeChecker()
  function definition(expr){
    let symbol=checker.getSymbolAtLocation(expr)
    if(symbol?.flags & ts.SymbolFlags.Alias)symbol=checker.getAliasedSymbol(symbol)
    return symbol?.valueDeclaration
  }
  function threshold(expr,seen=new Set()){
    if(!expr||seen.has(expr))return null
    seen.add(expr)
    return ts.isNumericLiteral(expr)?Number(expr.text):threshold(definition(expr)?.initializer,seen)
  }
  const imports=[]
  nodes.forEach(({name,links},i)=>{
    const id=owner.get(name),g=groups[id],src=program.getSourceFile(files[i])
    for(const [to,link] of Object.entries(links)){
      imports.push([id,owner.get(to),name,to,link.lines[0],link.runtime])
    }
    const seen=new Set()
    function add(collection,key,node){
      const k=(collection===g.fields?'f':'g')+key
      if(seen.has(k))return
      seen.add(k)
      ;(collection[key]??=[]).push(name+'.ts:'+(src.getLineAndCharacterOfPosition(node.getStart(src)).line+1))
    }
    function visit(node){
      if(ts.isPropertyAccessExpression(node)){
        const decl=definition(node.name)
        if(decl&&ts.isPropertySignature(decl)&&ts.isInterfaceDeclaration(decl.parent)){
          const entity=decl.parent.name.text
          if(['World','Person','Household'].includes(entity)&&decl.getSourceFile().fileName.endsWith('/sim/types.ts')){
            add(g.fields,entity+'.'+decl.name.getText(),node)
          }
        }
      }
      if(ts.isCallExpression(node)&&ts.isIdentifier(node.expression)&&node.expression.text==='runsRulesVersion'){
        const value=threshold(node.arguments[1])
        if(value!==null)add(g.gates,value,node)
      }
      ts.forEachChild(node,visit)
    }
    visit(src)
  })
  const count=key=>new Set(groups.flatMap(g=>Object.keys(g[key]))).size
  console.log(count('fields'),'fields',count('gates'),'version thresholds')
  if(!count('fields')||!count('gates'))throw Error('Evidence collection failed')
  const landmarks=[
  ['Harvest','#efd079',[0,3],'Growing crops, gathering the harvest, storing food and preparing meals.'],
  ['Wildlands','#79d7a6',[1,2],'Animals, woodland, water sources, weather and the materials people gather.'],
  ['Life & care','#f49b8f',[4,5],'Childhood, family, illness, sleep and how people care for one another.'],
  ['Social life','#df9dd9',[6,7],'Emotions, friendships, arguments, conversations and traditions.'],
  ['Towns','#ffab6b',[8,11],'Homes, construction, shared projects, promises and community decisions.'],
  ['Industry','#83ccec',[9,10],'Workshops, tools, trade, transport and the journeys that move goods.'],
  ['Decisions','#b7aaff',[12,13],'How people weigh choices, start activities, make plans and carry them through.'],
  ['World core','#72e0d5',[14,15],'Perception, memory, the world update, version checks and shared simulation types.']
]
  for(const landmark of landmarks)landmark[2]=landmark[2].flatMap(i=>[3*i,3*i+1,3*i+2])
  const assigned=landmarks.flatMap(l=>l[2])
  if(assigned.length!==groups.length||new Set(assigned).size!==groups.length)throw Error('Invalid landmark partition')
  const poster=process.argv[4]?'<img alt="Eight islands connected around a 3D globe" src="data:image/jpeg;base64,'+readFileSync(process.argv[4]).toString('base64')+'">':''
  const fallback=poster+'<p>Open the downloaded HTML file in a WebGL browser to rotate the globe. Explore the groups below in this preview.</p>'+landmarks.map(([name,color,ids,desc])=>{
    const files=ids.flatMap(i=>groups[i].files)
    const rows=landmarks.filter(l=>l[0]!==name).map(([label,,other])=>{
      const count=imports.filter(([i,j])=>ids.includes(i)&&other.includes(j)||ids.includes(j)&&other.includes(i)).length
      return label+' · '+count
    })
    const local=[]
    for(const i of ids)for(const j of ids)if(i<j){
      const n=imports.filter(([a,b])=>a===i&&b===j||a===j&&b===i).length
      if(n)local.push(groups[i].name+' ↔ '+groups[j].name+' · '+n)
    }
    return '<details><summary style="color:'+color+'">'+name+' · '+files.length+' files</summary><p>'+desc+'</p>Imports inside this island<code>'+local.join('\n')+'</code>Imports between systems<code>'+rows.join('\n')+'</code>'+ids.map(i=>groups[i].name+'<code>'+groups[i].files.join(', ')+'</code>').join('')+'</details>'
  }).join('')
  const catalogue={}
  for(const line of readFileSync(new URL('./wiring.rules.txt',import.meta.url),'utf8').trim().split(/\r?\n/)){
    const [,id,title,description]=line.match(/^(\d+) (.+?) \| (.+)$/)
    if(catalogue[id])throw Error('Repeated rule '+id)
    catalogue[id]={title,description}
  }
  for(const line of readFileSync(new URL('./wiring.acts.txt',import.meta.url),'utf8').trim().split(/\r?\n/)){
    const [id,action,item,result,...words]=line.split(' ')
    if(!catalogue[id]||catalogue[id].act||!words.length)throw Error('Bad scene '+line)
    catalogue[id].act={action,item,result,cue:words.join(' ')}
  }
  for(const [id,rule] of Object.entries(catalogue))if(!rule.act)throw Error('Missing scene '+id)
  const versions=program.getSourceFile(files[nodes.findIndex(n=>n.name==='rulesversion')]).text
  const expected=JSON.parse(versions.match(/SUPPORTED_RULES_VERSIONS:.*?= (\[.*?\])/)[1])
  if(expected.join()!==Object.keys(catalogue).join())throw Error('Update the atlas explanations to match the version list')
  // These historical entries have no direct version check in src/sim.
  function related(id,file,pattern,reason){
    const path=file.includes('/')?file:'sim/'+file
    const lines=readFileSync(new URL('../src/'+path+'.ts',import.meta.url),'utf8').split('\n')
    const number=lines.findIndex(line=>pattern.test(line))+1
    if(!number)throw Error('Missing source for '+id)
    catalogue[id].reason=reason
    catalogue[id].source=path+'.ts:'+number
    const group=groups[owner.get(id===160?'world':file)]
    ;(group.history??=[]).push(id)
  }
  related(1,'world',/export function stepWorld/,'The original starting point for all subsequent changes.')
  related(8,'options_work',/const oreHunt =/,'The ore search is part of the current code without a separate version check.')
  related(160,'app/save',/runsRulesVersion\(w, 160\)/,'The check happens when the app loads a world.')
  const mapped=new Set(groups.flatMap(g=>[...Object.keys(g.gates).map(Number),...(g.history||[])]))
  if(expected.some(v=>!mapped.has(v))||mapped.size!==expected.length)throw Error('Rule coverage mismatch '+expected.filter(v=>!mapped.has(v)))
  console.log(mapped.size,'numbered rules with explanations')
  const data=JSON.stringify({groups,imports,rules,landmarks,catalogue}).replaceAll('<','\\u003c')
  const template=readFileSync(new URL('./wiring.atlas.html',import.meta.url),'utf8')
  const scene=['local','town','depth','play','scene'].map(name=>readFileSync(new URL('./wiring.'+name+'.js',import.meta.url),'utf8')).join('\n')
  // Three r180 can be installed in an isolated tools folder. Embed its MIT notice for offline use.
  const root=process.env.LW_THREE_ROOT||process.cwd()
  const license=readFileSync(join(root,'node_modules/three/LICENSE'),'utf8')
  const library='/*'+license+'*/'+buildSync({
    stdin:{contents:"export * from 'three'; export {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js'",resolveDir:root},
    globalName:'THREE',bundle:true,minify:true,write:false
  }).outputFiles[0].text.replaceAll('</script','<\\/script')
  return template.replace('/*SCENE*/',()=>scene).replace('<script>',()=>'<script>'+library+'</script><script>').replace('/*DATA*/',()=>data).replace('<!--STATIC-->',()=>fallback+'<h2>Rule guide</h2>'+expected.map(id=>'<details><summary>'+id+' · '+catalogue[id].title+'</summary><p>'+catalogue[id].description+'</p></details>').join(''))
}
