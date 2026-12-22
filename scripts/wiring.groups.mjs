import {readFileSync} from 'node:fs'

// Each file belongs to one editorial group. Fail on omissions and duplicates.
export const sections = [
  ['Rural','#69dfac',[
    ['Crops','act_farm farm_draw farm_products farm_scale farm_species farming grain_kept grow_more hungry_harvest seed_storage wild_seed'],
    ['Animals','carcass_supply carcass culling_parts culling hand_feeding herd_value hunting keeper_advice livestock_care livestock_food livestock_housing livestock_upkeep livestock_water livestock open_paddock wildlife_checks wildlife wolf_fight wolf_skin'],
    ['Land & water','act_resource ecology environment fishing_rods flood_access flood forestry gather_diagnostics gather_review gathering_advice gathering_knowledge geology groundwater hardship hydrology lean_years sapling_site sources stored_water_access stored_water tree_regrowth water_access water_search wells worldgen'],
    ['Food stores','bigger_reserve bread_feeds breakfast brewing cellars deposit_plenty doorway_meal eat_in_hand family_food food_help kept_target meal_danger meal_leftovers meals neighbour_food nourishment oven_load own_stores plenty preservation provision tableeating variety_315 winter_practice']
  ]],
  ['People','#fa9aa8',[
    ['Health','bedtime care_capacity care_handback care_journey care_supply daily_routines fever_sign illness metabolism needs night_experience night_sleep night_wait relief remembered_need resident_care seen_dependant visible_need welfare'],
    ['Family','birth_ask_late birth_help child_feeding child_pace child_talk_316 child_tasks childhood_rules childhood coming_of_age courting development estate_release estate grave_site kin_scenes life lifechanges lifecycle lived_life naming parent_decides people settle_child three_ages vigil'],
    ['Feelings','rules_328 rules_327 achievement companionship company_scenes company dance grief_sit hide_seek kindness leisure mood play praise quiet_company song temperament tool_pride toys wellbeing'],
    ['Social ties','argue_once dialogue grievance local_giving make_up mediation meeting misdeeds news occasion_participation occasion_recovery occasions relations reputation resident_contact reunion social_gravity social_memory social speak_for standing_up together_scenes traditions welcome']
  ]],
  ['Settlement','#ffca76',[
    ['Homes','act_build bench_access builder_fetches buildings construction_access construction_finish evening_fire fetch_home growth_room habitation hall_repair hearth_scenes hearth home_first home_interior home_replacement household_practices household_supply households hut_before_larder layout_claims layout_words living_first personal_places repair_duty retire_lean_to review_repairs shared_builders shared_stone shared_yard shelter site_supply traveller_lodging warmth_duty winter_shelter'],
    ['Workshops','act_production apprentice batch_plan batch_priority clothing crews facilities finish_job gear_stock helper_learning material_stock mending occupation_storage occupation offcuts open_workplaces passive_gear production recipes recovered_workshops skill_coaching smithy_iron techniques textile_stock tool_feasibility toolreg tools trade_switch trade wooden_spear work_handover workshop_errand'],
    ['Trade & travel','arrival_pace arrival_way carry_more cart_priority carts customers delivery_place economy errand_load exchange_journeys household_loans journey_recovery journey_state journey_supplies journey leave_heaviest light_pack loan_history local_demand market_contact pack_materials pathfinding picked_up pile_access relocation reserved_goods ring_fallback route_learning store_removal swap_and_fire taken_from transport trip_kept'],
    ['Community','chore_handover civic_benefit civic_decision communal_stock defence founding_coop handover_outcome handover_state political_alignment promise_delays promise_expectations promise_knowledge promise_outcomes promise_targets promised_supply request_cancellation responsibilities settlement_economy settlements shared_offer shared_projects stalled_ask succession township_extent townships']
  ]],
  ['Decisions','#8bbfff',[
    ['Choices','act_misc action_scope activities activity_register decision_ledger decision external handler_table options_places options_social options_survival options_work optutil ready_step'],
    ['Plans','intent_hooks intent project_acquire project_compile project_graph project_hand_inputs project_revision project_room project_step proposal_belief proposals suspended_endings'],
    ['Knowledge','answer_cause checked_accounts continuity_knowledge death_knowledge empty_news found_empty heard_helpers knowledge known_able known_adoption known_crowd known_handover known_hands known_home known_ration known_welfare known_worry learning location_question meeting_knowledge memory_retention perception seen_stock source_learning task_experience teller_confidence transmission witness_sight'],
    ['Engine','background causal_events cohortcapture constants events experiment_generation experiment_presets experiment factory final_account historical_index history id_ranges inspect_flood inspect_home_plan inspect_household_food inspect_observer inspect_water inspect_work inspect keyed_draws labels probe profiles registry rng rules_318 rules_319 rules_320 rules_321 rules rulesversion scenes shown support_floor time_text types util world']
  ]]
]
const esc = s => s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
export function grouped(nodes,rules){
  const owners=new Map()
  sections.forEach(([, ,groups],i)=>groups.forEach(([,names],j)=>{
    for(const name of names.split(' ')){
      if(owners.has(name))throw Error('Duplicate '+name)
      owners.set(name,[i,j])
    }
  }))
  const missing=nodes.filter(n=>!owners.has(n.name))
  if(missing.length||owners.size!==nodes.length)throw Error('Check groups: '+missing.map(n=>n.name))
  const edges=nodes.flatMap(n=>Object.entries(n.links).map(([to,link])=>({from:n.name,to,...link})))
  function panel(section){
    const all=section===-1
    const names=(all?sections:sections[section][2]).map(g=>g[0])
    const color=i=>sections[all?i:section][1]
    const member=name=>all||owners.get(name)[0]===section
    const id=name=>owners.get(name)[all?0:1]
    const inside=edges.filter(e=>member(e.from)&&member(e.to))
    const buckets=new Map()
    for(const e of inside){
      const key=[id(e.from),id(e.to)].sort().join('')
      if(!buckets.has(key))buckets.set(key,[])
      buckets.get(key).push(e)
    }
    const pairs=[...buckets].sort((a,b)=>b[1].length-a[1].length)
    const between=pairs.filter(([k])=>k[0]!==k[1])
    const pos=[[108,91],[292,91],[108,245],[292,245]]
    const wires=between.map(([key,items])=>{
      const [a,b]=key.split('').map(Number),[x,y]=pos[a],[u,v]=pos[b]
      const bend=a+b===3?(a===0?-62:62):0
      const d='M'+x+' '+y+' Q'+((x+u)/2+bend)+' '+((y+v)/2)+' '+u+' '+v
      return '<path data-a="'+a+'" data-b="'+b+'" d="'+d+'" stroke-width="'+(1.2+3.8*Math.sqrt(items.length/between[0][1].length))+'"/>'
    }).join('')
    const badges=between.map(([key,items])=>{
      const [a,b]=key.split('').map(Number),[x,y]=pos[a],[u,v]=pos[b]
      const bend=a+b===3?(a===0?-62:62):0
      const t=bend ? .29 : .5
      return '<text class="count" x="'+((1-t)*x+t*u+2*(1-t)*t*bend)+'" y="'+((1-t)*y+t*v+5)+'">'+items.length+'</text>'
    }).join('')
    const pins=names.map((name,i)=>{
      const [x,y]=pos[i]
      const count=nodes.filter(n=>member(n.name)&&id(n.name)===i).length
      return '<a href="#'+(all?'view'+i:'files'+section+i)+'" transform="translate('+x+' '+y+')" style="color:'+color(i)+'"><rect x="-71" y="-28" width="142" height="56" rx="15"/><circle cx="-55" cy="0" r="4"/><text x="5" y="-3">'+name+'</text><text class="sub" x="5" y="15">'+count+' files</text></a>'
    }).join('')
    function entry([key,items]){
      const [i,j]=key.split('')
      const heading=i===j?'Within '+names[i]:names[i]+' ↔ '+names[j]
      const rows=list=>list.map(e=>'<p>'+esc(e.from)+' → '+esc(e.to)+(e.runtime?'':' · type only')+'</p>').join('')
      const groups=new Map()
      for(const e of items){
        const [a,b]=owners.get(e.from),[c,d]=owners.get(e.to)
        const label=all ? sections[a][2][b][0]+' → '+sections[c][2][d][0] : e.from+'.ts'
        if(!groups.has(label))groups.set(label,[])
        groups.get(label).push(e)
      }
      const breakdown=items.length<=12?rows(items):[...groups].sort((a,b)=>b[1].length-a[1].length)
        .map(([title,list])=>'<details><summary>'+esc(title)+'<span>'+list.length+'</span></summary>'+rows(list)+'</details>').join('')
      return '<details><summary>'+heading+'<b>'+items.length+'</b></summary>'+breakdown+'</details>'
    }
    const files=all?'':names.map((name,i)=>'<details id="files'+section+i+'"><summary>'+name+'</summary><p>'+nodes.filter(n=>member(n.name)&&id(n.name)===i).map(n=>esc(n.name)).join(', ')+'</p></details>').join('')
    return '<section id="view'+section+'"><div class="scene"><div class="globe"></div><svg viewBox="0 0 400 336"><g>'+wires+'</g>'+pins+badges+'</svg></div><article><h2>'+(all?'All sections':sections[section][0])+' · '+inside.length.toLocaleString('en-US')+' links</h2><small>'+ (all?'Decisions includes the shared simulation engine. ':'')+'Thicker lines mean more imports. Tap a row to explore.</small>'+between.map(entry).join('')+'<h3>Inside each group</h3>'+pairs.filter(([k])=>k[0]===k[1]).map(entry).join('')+(files?'<h3>Files in each group</h3>'+files:'')+'</article></section>'
  }
  const html=readFileSync(new URL('./wiring.groups.html',import.meta.url),'utf8')
  return html.replace('<!--VIEWS-->',[0,1,2,3,-1].map(panel).join('')).replace('RULES',rules)
}
