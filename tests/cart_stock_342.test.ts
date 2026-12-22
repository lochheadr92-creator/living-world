// Rules342: stock knowledge controls cart offers; actual contact controls pickup.
// Staged scenes prove the boundary. They are not ordinary-world activation evidence.
import {afterEach,expect,it} from 'vitest';
import {stage,addPerson,building,site,done,pin} from './helpers/kit';
import {observe,delBelief} from '../src/sim/knowledge';
import {newCart} from '../src/sim/carts';
import {snapshotInitial,conservationReport} from '../src/sim/economy';
import {serializeWorld,deserializeWorld} from '../src/app/save';
import {generateOptions,rankOptions} from '../src/sim/decision';
import {observeInhabitant} from '../src/agent/observe';
import {handlerOf,startActivity,endActivity} from '../src/sim/activities';
import {solidChanged} from '../src/sim/registry';
import {stepWorld} from '../src/sim/world';
import {setExternalController} from '../src/sim/external';
import {setStockObservation,knownStockMinimum} from '../src/sim/stock_observation';
import {BUILD_DEF,WEIGHT,CART_CAP} from '../src/sim/constants';
import type {World,Person,Cart,Items} from '../src/sim/types';
afterEach(()=>{setStockObservation(true);setExternalController(null);});

function fixture(version=342,heavySource=false,load:Items={wood:2}){
 const s=stage('cart-stock-knowledge'),w=s.w;w.settings.dynamics='rich';w.settings.rulesVersion=version;w.tick=1000;
 const p=addPerson(s,'Cart keeper',40.5,40.5,{age:30,hunger:100,thirst:100,energy:100});
 const other=addPerson(s,'Other keeper',75.5,65.5,{age:30,hunger:100,thirst:100,energy:100});pin(other);
 p.needs.warmth=100;p.needs.safety=100;
 const home=building(s,'hut',34,34,p.hhId,{grain:8});w.households.find(h=>h.id===p.hhId)!.homeId=home.id;
 const dest=site(s,'hut',46,40,p.hhId,p.id);dest.required.wood=10;dest.required.stone=0;
 const source=heavySource?building(s,'storehouse',52,45,0,{wood:Math.floor(BUILD_DEF.storehouse.cap/WEIGHT.wood)}):undefined;
 const cart=newCart(w,42.5,40.5,p.hhId);cart.load={...load};done(s);
 for(const e of [home,dest,cart,...(source?[source]:[])])observe(w,p,e);
 p.x=20.5;p.y=40.5;p.px=p.x;p.py=p.y;p.seen=[];snapshotInitial(w);
 return {w,p,other,cart,home,dest,source};
}
function packet(w:World,p:Person){
 const before=serializeWorld(w),ctx=generateOptions(w,p,true,true),ranked=rankOptions(ctx);
 const out={plain:observeInhabitant(w,p,ctx,ranked,{}),scored:observeInhabitant(w,p,ctx,ranked,{showScores:true}),legacyPlain:observeInhabitant(w,p,ctx,ranked,{version:18}),legacyScored:observeInhabitant(w,p,ctx,ranked,{version:18,showScores:true})};
 expect(serializeWorld(w)).toBe(before);return out;
}
function variation(raw:string,person:number,cart:number,change:(w:World,c:Cart)=>void){
 const w=deserializeWorld(raw),p=w.byId.get(person) as Person,c=w.byId.get(cart) as Cart;change(w,c);snapshotInitial(w);
 expect(conservationReport(w).ok).toBe(true);return {w,p,c};
}
const recovery=(w:World,p:Person)=>rankOptions(generateOptions(w,p,true,true)).find(o=>o.key.includes(':recover:'));
function beginCase(s:ReturnType<typeof fixture>,change:(s:ReturnType<typeof fixture>)=>void){
 const o=recovery(s.w,s.p);expect(o?.make).toBeTypeOf('function');const a=o!.make!()!;expect(a).toBeTruthy();
 s.p.x=s.cart.x;s.p.y=s.cart.y;s.p.px=s.p.x;s.p.py=s.p.y;change(s);
 const priorPuller=s.cart.puller,err=handlerOf('cart_haul')!.begin!(s.w,s.p,a);
 return {a,err,priorPuller};
}

it.each([false,true])('same342 remembered cargo gives identical whole packets despite hidden quantities/kinds/emptiness (heavy source %s)',heavy=>{
 const s=fixture(342,heavy),raw=serializeWorld(s.w),baseActor=JSON.stringify(s.p),base=packet(s.w,s.p);
 for(const items of [{wood:10},{}, {stone:2}] as Items[]){
  const q=variation(raw,s.p.id,s.cart.id,(_w,c)=>{c.load=items;});
  expect(JSON.stringify(q.p)).toBe(baseActor);expect(packet(q.w,q.p)).toEqual(base);
 }
});
it('342 remembered approach is independent of a remote cart moving, disappearing, changing households or becoming busy',()=>{
 const s=fixture(),raw=serializeWorld(s.w),base=packet(s.w,s.p);
 const changes:((w:World,c:Cart)=>void)[]=[
  (_w,c)=>{c.x+=9;c.y+=7;},
  (w,c)=>{w.carts=w.carts.filter(x=>x.id!==c.id);w.byId.delete(c.id);},
  (_w,c)=>{c.ownerHh=s.other.hhId;},
  (w,c)=>{c.puller=s.other.id;(w.byId.get(s.other.id) as Person).cartId=c.id;},
 ];
 for(const change of changes){const q=variation(raw,s.p.id,s.cart.id,change);expect(packet(q.w,q.p)).toEqual(base);}
 const moved=variation(raw,s.p.id,s.cart.id,(_w,c)=>{c.x+=9;});
 const a=recovery(moved.w,moved.p)!.make!()!;expect([a.spotX,a.spotY]).toEqual([s.p.beliefs[s.cart.id].x,s.p.beliefs[s.cart.id].y]);
});
it('341 and the342 removal retain the old cart quantity-dependent packets',()=>{
 for(const version of [341,342]){
  setStockObservation(version!==342);const s=fixture(version,true),raw=serializeWorld(s.w),base=packet(s.w,s.p);
  const q=variation(raw,s.p.id,s.cart.id,(_w,c)=>{c.load={wood:10};});expect(packet(q.w,q.p)).not.toEqual(base);
 }
});
it('no unknown destination is invented for a remembered load',()=>{
 const s=fixture();delBelief(s.p,s.home.id);delBelief(s.p,s.dest.id);expect(recovery(s.w,s.p)).toBeUndefined();
});
it('a mixed full cart gives a total-weight lower bound without fabricating its per-kind load',()=>{
 const s=fixture(342,false,{wood:3,stone:12}),b=s.p.beliefs[s.cart.id],known=knownStockMinimum(s.w,b);
 expect(known.items).toEqual({stone:1,wood:1});expect(known.appearedFull).toBe(true);expect(known.minimumWeight).toBe(CART_CAP);
 const a=recovery(s.w,s.p)!.make!()!;expect(a.data.items).toEqual(known.items);
});
it('legitimate textile counts stay distinct from a nontextile presence minimum',()=>{
 const a=fixture(342,false,{blanket:1,wood:2}),b=fixture(342,false,{blanket:2,wood:10});
 expect(knownStockMinimum(a.w,a.p.beliefs[a.cart.id]).items).toEqual({blanket:1,wood:1});
 expect(knownStockMinimum(b.w,b.p.beliefs[b.cart.id]).items).toEqual({blanket:2,wood:1});
});

it.each([
 ['moved cart',(s:ReturnType<typeof fixture>)=>{s.cart.x+=8;},/cart.*(here|reach|moved)/i],
 ['another household',(s:ReturnType<typeof fixture>)=>{s.cart.ownerHh=s.other.hhId;},/household|permission|owner/i],
 ['busy cart',(s:ReturnType<typeof fixture>)=>{s.cart.puller=s.other.id;s.other.cartId=s.cart.id;},/someone else|busy|another/i],
 ['empty load',(s:ReturnType<typeof fixture>)=>{s.cart.load={};},/empty|nothing.*cart|load.*gone/i],
 ['changed cargo',(s:ReturnType<typeof fixture>)=>{s.cart.load={stone:2};},/remembered.*(cargo|load)|cargo.*changed|load.*changed/i],
] as const)('342 pickup refuses %s before hitching',(_name,change,reason)=>{
 const s=fixture(),{err,priorPuller}=beginCase(s,change);expect(err).toMatch(reason);expect(s.p.cartId??0).toBe(0);expect(s.cart.puller).toBe(priorPuller);
});
it('missing cart and indoor pickup cannot confer remote possession',()=>{
 const missing=fixture(),a=recovery(missing.w,missing.p)!.make!()!;missing.w.byId.delete(missing.cart.id);missing.w.carts=[];
 expect(handlerOf('cart_haul')!.begin!(missing.w,missing.p,a)).toMatch(/gone/);expect(missing.p.cartId??0).toBe(0);
 const inside=fixture();const b=beginCase(inside,s=>{s.p.indoors=s.home.id;});expect(b.err).toMatch(/outside|reach|cart.*here/);expect(inside.p.cartId??0).toBe(0);
});
function chooseAndRun(s:ReturnType<typeof fixture>,reload=false){
 let chosen=false;setExternalController({controls:(_w,q)=>q.id===s.p.id,choose:()=>{if(chosen)return{kind:'defer'};chosen=true;return{kind:'pick',key:recovery(s.w,s.p)!.key};}});
 s.p.cooldowns.pause=0;s.p.nextThink=s.w.tick;stepWorld(s.w);
 const id=s.p.activity?.id;expect(id).toBeDefined();expect(s.p.activity?.phase).toBe('travel');expect(s.p.cartId??0).toBe(0);
 let w=s.w,p=s.p;for(let i=0;i<1800&&p.activity?.id===id;i++){
  stepWorld(w);
  if(reload&&i===30){const raw=serializeWorld(w);w=deserializeWorld(raw);expect(serializeWorld(w)).toBe(raw);p=w.byId.get(p.id) as Person;}
 }
 expect(p.activity?.id).not.toBe(id);expect(p.lastResult?.outcome).toBe('success');
 const cart=w.byId.get(s.cart.id) as Cart,dest=w.byId.get(s.dest.id) as typeof s.dest;
 expect(dest.delivered.wood).toBe(10);expect(cart.load.wood??0).toBe(0);expect(p.cartId??0).toBe(0);expect(cart.puller).toBe(0);expect(conservationReport(w).ok).toBe(true);
 return {w,p,cart,dest};
}
it.each([false,true])('real342 approach and unloading deliver all ten physical units, beyond presence1 (reload %s)',reload=>{
 const s=fixture();s.cart.load={wood:10};snapshotInitial(s.w);expect(s.p.beliefs[s.cart.id].items?.wood).toBe(1);chooseAndRun(s,reload);
},30000);
it('interruption after actual pickup releases the cart without losing cargo',()=>{
 const s=fixture();const a=recovery(s.w,s.p)!.make!()!;s.p.x=s.cart.x;s.p.y=s.cart.y;a.phase='work';
 startActivity(s.w,s.p,a);expect(s.p.cartId).toBe(s.cart.id);endActivity(s.w,s.p,'interrupted','another responsibility');
 expect(s.p.cartId??0).toBe(0);expect(s.cart.puller).toBe(0);expect(s.cart.load).toEqual({wood:2});expect(conservationReport(s.w).ok).toBe(true);
});

it('the sibling site-haul offer uses remembered emptiness, and unknown contents do not establish an empty cart',()=>{
 const s=fixture(342,true,{}),raw=serializeWorld(s.w),base=packet(s.w,s.p);
 expect(rankOptions(generateOptions(s.w,s.p,true,true)).some(o=>o.kind==='cart_haul'&&!o.key.includes(':recover:'))).toBe(true);
 for(const load of [{wood:10},{stone:2}] as Items[]){
  const q=variation(raw,s.p.id,s.cart.id,(_w,c)=>{c.load=load;});expect(packet(q.w,q.p)).toEqual(base);
 }
 delete s.p.beliefs[s.cart.id].items;delete s.p.beliefs[s.cart.id].stockObservation;
 expect(rankOptions(generateOptions(s.w,s.p,true,true)).filter(o=>o.kind==='cart_haul')).toEqual([]);
});
it('a site-haul pickup learns that the previously empty cart is now loaded before taking it',()=>{
 const s=fixture(342,true,{}),o=rankOptions(generateOptions(s.w,s.p,true,true)).find(o=>o.kind==='cart_haul'&&!o.key.includes(':recover:'))!;
 const a=o.make!()!;s.p.x=s.cart.x;s.p.y=s.cart.y;s.cart.load={wood:2};snapshotInitial(s.w);
 expect(handlerOf('cart_haul')!.begin!(s.w,s.p,a)).toMatch(/already loaded/);
 expect(s.p.cartId??0).toBe(0);expect(s.cart.puller).toBe(0);expect(s.p.beliefs[s.cart.id].items?.wood).toBe(1);expect(conservationReport(s.w).ok).toBe(true);
});
it('a genuinely blocked cart route still fails before hitching',()=>{
 const s=fixture(),a=recovery(s.w,s.p)!.make!()!;s.p.x=s.cart.x;s.p.y=s.cart.y;
 const x=Math.floor(s.cart.x),y=Math.floor(s.cart.y);
 for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++)if(dx||dy)s.w.solid[(y+dy)*s.w.W+x+dx]=1;
 solidChanged(s.w);
 expect(handlerOf('cart_haul')!.begin!(s.w,s.p,a)).toMatch(/no way through for a cart/);
 expect(s.p.cartId??0).toBe(0);expect(s.cart.puller).toBe(0);expect(s.cart.load).toEqual({wood:2});
});
it('341 and whole-stage removal preserve the old pickup contract',()=>{
 for(const version of [341,342]){
  setStockObservation(version!==342);const s=fixture(version),{err}=beginCase(s,q=>{q.cart.x+=8;});
  expect(err).toBeUndefined();expect(s.p.cartId).toBe(s.cart.id);
 }
});
