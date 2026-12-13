import {afterEach,expect,it} from 'vitest';
import {cartPrerequisiteScene,finishPrerequisite,selectPrerequisite} from './helpers/tool_prerequisite';
import {give,pin} from './helpers/kit';
import {generateOptions} from '../src/sim/decision';
import {demandsOf} from '../src/sim/production';
import {BATCH_PATIENCE,batchWanted} from '../src/sim/batch_plan';
import {intentBonus,intentFor,reviewIntentions,settleIntentions} from '../src/sim/intent';
import {serializeWorld,deserializeWorld} from '../src/app/save';
import {stepWorld} from '../src/sim/world';
import {newActivity} from '../src/sim/activities';
import {conservationReport} from '../src/sim/economy';
import {setCartFirst,orderBatchWants} from '../src/sim/cart_priority';
import {setExternalController} from '../src/sim/external';
import {parseIntervention} from '../scripts/lab/lab';
import {CART_BATCH_PATIENCE,CART_BATCH_MAX_LIFETIME,CART_PLAN_NUDGE,CART_COST,DAY} from '../src/sim/constants';
import {observe} from '../src/sim/knowledge';
import {ledgerCreate} from '../src/sim/economy';
import {setFoodPreparation} from '../src/sim/provision';
import {wantedTool} from '../src/sim/options_work';
afterEach(()=>{setCartFirst(true);setExternalController(null);setFoodPreparation(true);});

/** The diagnosed situation: a hammer in hand, the yard holding the cart's makings, and a known site short of planks as well as stone. */
function scene(version:number){
 const f=cartPrerequisiteScene(version);
 f.target.required.planks=6;observe(f.w,f.p,f.target);
 give(f.w,f.p,'hammer');ledgerCreate(f.w,'hammer',1,'test equipment');pin(f.p);
 // a hand tool she would otherwise take on first (the project slot is one) is staged as already held
 for(let i=0;i<8;i++){const t=wantedTool(generateOptions(f.w,f.p,true,true));if(!t)break;give(f.w,f.p,t);ledgerCreate(f.w,t,1,'test equipment');pin(f.p);}
 f.w.sceneLabel='TEST SCENE: a hammer-holder wants a cart for a site that also wants planks; the yard holds the cart\'s makings';
 return f;
}

it('takes the wanted cart on before the site planks at rules 59, and the planks at 58; the planner is pure',()=>{
 for(const version of [58,59]){
  const f=scene(version),before=serializeWorld(f.w),ctx=generateOptions(f.w,f.p,true,true);
  const d=demandsOf(ctx);
  expect(d.some(x=>x.item==='cart')).toBe(true);expect(d.some(x=>x.item==='planks'&&x.tag==='site')).toBe(true);
  expect(d.find(x=>x.item==='planks')!.base).toBeGreaterThan(d.find(x=>x.item==='cart')!.base);
  const want=batchWanted(ctx);
  expect(want?.item).toBe(version>=59?'cart':'planks');
  if(version>=59)expect(want?.recipe).toBe('build_cart');
  expect(serializeWorld(f.w)).toBe(before);
 }
});

it('gives cart plans seven days at rules 323, preserves the earlier three-day window and saves the deadline',()=>{
 setFoodPreparation(false);
 const old=scene(322);reviewIntentions(generateOptions(old.w,old.p,true));
 const oldPlan=old.p.intentions.find(i=>i.kind==='batch'&&i.makes==='cart');
 expect(oldPlan,JSON.stringify(old.p.intentions)).toBeDefined();
 expect(oldPlan!.until-old.w.tick).toBe(BATCH_PATIENCE);
 const oldStep=generateOptions(old.w,old.p,true).options.find(o=>intentFor(old.p,o)===oldPlan);
 expect(oldStep).toBeDefined();expect(intentBonus(oldPlan!,oldStep!,old.w)).toBe(14);
 const current=scene(323);reviewIntentions(generateOptions(current.w,current.p,true));
 const plan=current.p.intentions.find(i=>i.kind==='batch'&&i.makes==='cart');
 expect(plan,JSON.stringify(current.p.intentions)).toBeDefined();
 expect(BATCH_PATIENCE).toBe(DAY*3);expect(CART_BATCH_PATIENCE).toBe(DAY*7);expect(CART_PLAN_NUDGE).toBe(25);
 expect(plan!.until-current.w.tick).toBe(CART_BATCH_PATIENCE);
 const cartStep=generateOptions(current.w,current.p,true).options.find(o=>intentFor(current.p,o)===plan);
 expect(cartStep).toBeDefined();expect(intentBonus(plan!,cartStep!,current.w)).toBe(CART_PLAN_NUDGE);
 const restored=deserializeWorld(serializeWorld(current.w));
 const restoredPlan=restored.persons.find(p=>p.id===current.p.id)!.intentions.find(i=>i.id===plan!.id)!;
 expect(restoredPlan.until).toBe(plan!.until);
 for(let i=0;i<120;i++){stepWorld(current.w);stepWorld(restored);}
 expect(serializeWorld(restored)).toBe(serializeWorld(current.w));
 const other=scene(323);other.target.required.stone=0;observe(other.w,other.p,other.target);
 expect(demandsOf(generateOptions(other.w,other.p,true,true)).some(d=>d.item==='cart')).toBe(false);
 reviewIntentions(generateOptions(other.w,other.p,true));
 const otherPlan=other.p.intentions.find(i=>i.kind==='batch'&&i.makes==='planks');
 expect(otherPlan,JSON.stringify(other.p.intentions)).toBeDefined();
 expect(otherPlan!.until-other.w.tick).toBe(BATCH_PATIENCE);
 const otherStep=generateOptions(other.w,other.p,true).options.find(o=>intentFor(other.p,o)===otherPlan);
 expect(otherStep).toBeDefined();expect(intentBonus(otherPlan!,otherStep!,other.w)).toBe(14);
});

it('refreshes cart patience during plan-owned work but enforces a three-week cap and preserves rules 322',()=>{
 setFoodPreparation(false);
 const old=scene(322);reviewIntentions(generateOptions(old.w,old.p,true));
 const oldPlan=old.p.intentions.find(i=>i.kind==='batch'&&i.makes==='cart');
 expect(oldPlan).toBeDefined();
 old.w.tick=oldPlan!.since+BATCH_PATIENCE+1;
 old.p.activity=newActivity(old.w,old.p,{kind:'deposit',label:'Bring wood to the timber yard',goal:'supply the cart plan',targetId:old.yard.id,data:{forPlan:oldPlan!.id,projectSupply:oldPlan!.id}});
 settleIntentions(old.w,old.p);
 expect(oldPlan!.status).toBe('dropped');
 const current=scene(323);reviewIntentions(generateOptions(current.w,current.p,true));
 const plan=current.p.intentions.find(i=>i.kind==='batch'&&i.makes==='cart');
 expect(plan).toBeDefined();
 current.w.tick=plan!.since+CART_BATCH_PATIENCE+1;
 current.p.activity=newActivity(current.w,current.p,{kind:'deposit',label:'Bring wood to the timber yard',goal:'supply the cart plan',targetId:current.yard.id,data:{forPlan:plan!.id,projectSupply:plan!.id}});
 settleIntentions(current.w,current.p);
 expect(plan!.status).toBe('active');
 expect(plan!.until).toBe(Math.min(plan!.since+CART_BATCH_MAX_LIFETIME,current.w.tick+CART_BATCH_PATIENCE));
 current.w.tick=plan!.since+CART_BATCH_MAX_LIFETIME+1;
 settleIntentions(current.w,current.p);
 expect(plan!.status).toBe('dropped');
 expect(plan!.until).toBe(plan!.since+CART_BATCH_MAX_LIFETIME);
});

it('keeps the planks first without the hammer, and leaves a promise ahead of the site materials ahead of the cart',()=>{
 const f=cartPrerequisiteScene(59);f.target.required.planks=6;observe(f.w,f.p,f.target);pin(f.p);
 const ctx=generateOptions(f.w,f.p,true,true);
 expect(demandsOf(ctx).some(x=>x.item==='cart')).toBe(true);
 expect(batchWanted(ctx)?.item).toBe('planks');
 const wants=orderBatchWants(f.w,[{item:'planks',qty:6,have:0,base:38,why:'for the storehouse',tag:'site'},{item:'bricks',qty:2,have:0,base:50,why:'to keep my promise to bring it',tag:'promise'},{item:'cart',qty:1,have:0,base:14,why:'to haul heavy loads',tag:'craft'}]);
 expect(wants.map(w=>w.item)).toEqual(['cart','planks','bricks']);
 const ordered=orderBatchWants(f.w,[{item:'bricks',qty:2,have:0,base:50,why:'to keep my promise to bring it',tag:'promise'},{item:'planks',qty:6,have:0,base:38,why:'for the storehouse',tag:'site'},{item:'cart',qty:1,have:0,base:14,why:'to haul heavy loads',tag:'craft'}]);
 expect(ordered.map(w=>w.item)).toEqual(['bricks','cart','planks']);
});

it('adopts the cart batch, builds the handcart through the plan\'s own step and ends the plan with the cart; mid-build continuation is exact',()=>{
 const f=scene(59);
 reviewIntentions(generateOptions(f.w,f.p,true));
 const plan=f.p.intentions.find(i=>i.kind==='batch'&&i.makes==='cart');
 expect(plan,JSON.stringify(f.p.intentions)).toBeDefined();
 expect(plan!.status).toBe('active');expect(plan!.recipe).toBe('build_cart');expect(plan!.stepKey).toBe(`operate:${f.yard.id}:build_cart`);
 const {act,restore}=selectPrerequisite(f.w,f.p,plan!.stepKey!);
 for(let i=0;i<8;i++)stepWorld(f.w);
 const copy=deserializeWorld(serializeWorld(f.w));
 try{for(let i=0;i<3000&&f.p.activity?.id===act.id;i++){stepWorld(f.w);stepWorld(copy);}
  expect(serializeWorld(f.w)).toBe(serializeWorld(copy));
 }finally{restore();pin(f.p);}
 expect(f.w.carts).toHaveLength(1);expect(f.w.carts[0].ownerHh).toBe(f.p.hhId);
 for(const k of Object.keys(CART_COST) as (keyof typeof CART_COST)[])expect(f.yard.store.items[k]??0).toBe(0);
 reviewIntentions(generateOptions(f.w,f.p,true));
 const ended=f.p.intentions.find(i=>i.id===plan!.id)!;
 expect(ended.status).toBe('done');expect(ended.reason).toBe('the household has its handcart');
 expect(demandsOf(generateOptions(f.w,f.p,true,true)).some(d=>d.item==='cart')).toBe(false);
 expect(conservationReport(f.w).ok).toBe(true);
});

it('restores the rules-58 order under the lab switch and changes nothing below 59',()=>{
 const f=scene(59);
 const undo=parseIntervention('rich-no-cart-first').install!();
 try{expect(batchWanted(generateOptions(f.w,f.p,true,true))?.item).toBe('planks');}finally{undo();}
 expect(batchWanted(generateOptions(f.w,f.p,true,true))?.item).toBe('cart');
 const old=scene(58);
 expect(batchWanted(generateOptions(old.w,old.p,true,true))?.item).toBe('planks');
 reviewIntentions(generateOptions(old.w,old.p,true));
 expect(old.p.intentions.some(i=>i.makes==='cart')).toBe(false);
});

it('still makes the components first when the yard is bare, in the plan\'s own words',()=>{
 const f=scene(59);
 for(const k of Object.keys(CART_COST) as (keyof typeof CART_COST)[]){f.w.ledger.reasons['-staged away']=(f.w.ledger.reasons['-staged away']??0)+(f.yard.store.items[k]??0);delete f.yard.store.items[k];}
 observe(f.w,f.p,f.yard);pin(f.p);
 reviewIntentions(generateOptions(f.w,f.p,true));
 const plan=f.p.intentions.find(i=>i.kind==='batch'&&i.makes==='cart');
 expect(plan,JSON.stringify(f.p.intentions)).toBeDefined();
 expect(plan!.step).toMatch(/wood|planks|handles/);
 finishPrerequisite(f.w,f.p,`gather:${f.tree.id}`);
 expect(f.p.intentions.find(i=>i.id===plan!.id)!.status).toBe('active');
});
