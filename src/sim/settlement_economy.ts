import { carriesCommunityHistory, hasCommunityHistory } from './community_history';
// Observer accounting of actual output and transfers. Never used by inhabitant decisions.
// Inventory and ownership remain authoritative elsewhere; these bounded receipts own no goods.
import type {Activity,Building,ItemKind,Items,Person,World} from './types';
import {ALL_ITEMS,DAY,NUTRITION} from './constants';
import {runsRulesVersion} from './rulesversion';
export interface ProductionDay {day:number;townshipId:number;kind:'gathering'|'harvest'|'workshop';items:Items;lastSource:number;lastTick:number}
export interface GoodsFlow {tick:number;fromTown:number;toTown:number;from:string;to:string;item:ItemKind;amount:number;reason:string}
export interface EconomicObservations {
 since:number; production:ProductionDay[]; flows:GoodsFlow[];
 community?:CommunityReceipt[]; communitySince?:number; communityDropped?:number;
 /** First community receipt preceded any legacy production/flow; removed by its first genuine old writer. */
 communityOnly?:true;
}

/** Rules 345: viewer receipts, never an inventory, actor belief, or planning input. */
export type CommunityKind = 'deposit' | 'withdraw' | 'eat' | 'drink' | 'draw' | 'repair';
export interface CommunityReceipt {
 kind: CommunityKind; personId: number; buildingId: number; activityId: number;
 firstTick: number; lastTick: number; amount: number; item?: ItemKind;
}
export const COMMUNITY_HISTORY_CAP = 192;
export const COMMUNITY_HISTORY_LIFE = 4 * DAY;
const food = (item: ItemKind): boolean => Object.prototype.hasOwnProperty.call(NUTRITION, item);

/** The first old economic writer still owns the old recording-start tick. */
function economicRecords(w: World): EconomicObservations {
 const o = w.economicObservations ??= { since: w.tick, production: [], flows: [] };
 if (carriesCommunityHistory(w) && o.communityOnly) { o.since = w.tick; delete o.communityOnly; }
 return o;
}

/** Pure expiry: reading a quiet world never deletes or refreshes its saved evidence. */
export function communityReceipts(w: World): readonly CommunityReceipt[] {
 if (!hasCommunityHistory(w)) return [];
 const from = w.tick - COMMUNITY_HISTORY_LIFE;
 return (w.economicObservations?.community ?? []).filter(row => row.lastTick >= from);
}
export function communityWindow(w: World): { since: number | null; windowFrom: number; dropped: number } {
 const o = hasCommunityHistory(w) ? w.economicObservations : undefined;
 const since = o?.communitySince ?? null;
 return { since, windowFrom: Math.max(since ?? w.tick, w.tick - COMMUNITY_HISTORY_LIFE), dropped: o?.communityDropped ?? 0 };
}

/** Only an existing, locally executing physical activity can leave a receipt. */
function physicalCommunityWork(w: World, p: Person, b: Building, a: Activity): boolean {
 if (!hasCommunityHistory(w) || !p.alive || b.hhId !== 0 || w.byId.get(b.id) !== b
  || p.activity !== a || a.phase !== 'work' || a.targetId !== b.id
  || p.indoors && p.indoors !== b.id) return false;
 const dx = Math.max(b.x - p.x, 0, p.x - (b.x + b.w));
 const dy = Math.max(b.y - p.y, 0, p.y - (b.y + b.h));
 return Math.hypot(dx, dy) <= 2;
}

/** Called immediately after positive transfer, consumption, or repair; it changes no physical result. */
export function recordCommunityOperation(w: World, p: Person, b: Building, a: Activity, kind: CommunityKind, amount: number, item?: ItemKind): void {
 if (!Number.isFinite(amount) || amount <= 0 || !physicalCommunityWork(w, p, b, a)) return;
 if (kind === 'repair' ? a.kind !== 'repair' || item !== undefined
  : kind === 'drink' ? a.kind !== 'drink' || b.type !== 'well' || item !== 'water' || a.data.fromWell !== true
  : kind === 'draw' ? a.kind !== 'fetch_water' || b.type !== 'well' || item !== 'water' || a.data.fromWell !== true
  : kind === 'eat' ? a.kind !== 'eat_store' || a.data.table !== true || !item || !food(item)
  : kind === 'deposit' ? a.kind !== 'deposit' || !item || !food(item)
  : !['withdraw', 'eat_store'].includes(a.kind) || !item || !food(item)) return;
 const n = amount;
 if (n <= 0) return;
 const o = w.economicObservations ??= { since: w.tick, production: [], flows: [], communityOnly: true };
 if (!o.community) { o.community = []; o.communitySince = w.tick; o.communityDropped = 0; }
 const from = w.tick - COMMUNITY_HISTORY_LIFE, kept = o.community;
 // Global operation order makes expiry cheap and preserves intervening deposits or uses.
 while (kept.length && kept[0].lastTick < from) { kept.shift(); o.communityDropped!++; }
 const old = kept.at(-1);
 if (old && old.activityId === a.id && old.personId === p.id && old.buildingId === b.id && old.kind === kind && old.item === item) {
  old.lastTick = w.tick; old.amount += n; return;
 }
 kept.push({ kind, personId: p.id, buildingId: b.id, activityId: a.id, firstTick: w.tick, lastTick: w.tick, amount: n, ...(item ? { item } : {}) });
 if (kept.length > COMMUNITY_HISTORY_CAP) { kept.shift(); o.communityDropped!++; }
}

/** Existing transfer ownership supplies actual goods; no inferred lot or remote beneficiary. */
function recordCommunityTransfer(w: World, from: string, to: string, item: ItemKind, n: number): void {
 if (!hasCommunityHistory(w) || (!food(item) && item !== 'water')) return;
 const source = w.byId.get(Number(from.split(':')[1])), dest = w.byId.get(Number(to.split(':')[1]));
 if (from.startsWith('person:') && source?.ent === 'person' && to.startsWith('building:') && dest?.ent === 'building' && source.activity)
  recordCommunityOperation(w, source, dest, source.activity, 'deposit', n, item);
 else if (from.startsWith('building:') && source?.ent === 'building' && to.startsWith('person:') && dest?.ent === 'person' && dest.activity)
  recordCommunityOperation(w, dest, source, dest.activity, source.type === 'well' && item === 'water' ? 'draw' : 'withdraw', n, item);
}

function validateCommunityHistory(w: World, o: EconomicObservations): void {
 const present = o.community !== undefined || o.communitySince !== undefined || o.communityDropped !== undefined || o.communityOnly !== undefined;
 if (!present) return;
 const time = (n: unknown): n is number => Number.isSafeInteger(n) && Number(n) >= 0 && Number(n) <= w.tick;
 const id = (n: unknown): n is number => Number.isSafeInteger(n) && Number(n) > 0 && Number(n) < w.nextId;
 if (!carriesCommunityHistory(w) || !Array.isArray(o.community) || !o.community.length || o.community.length > COMMUNITY_HISTORY_CAP
  || !time(o.communitySince) || !Number.isSafeInteger(o.communityDropped) || o.communityDropped! < 0
  || o.communityOnly !== undefined && (o.communityOnly !== true || o.production.length !== 0 || o.flows.length !== 0 || o.since !== o.communitySince))
  throw Error('Invalid community history');
 let priorKey = '', last = -1;
 for (const row of o.community) {
  if (!row || !['deposit','withdraw','eat','drink','draw','repair'].includes(row.kind) || !id(row.personId) || !id(row.buildingId) || !id(row.activityId)
   || !time(row.firstTick) || !time(row.lastTick) || row.firstTick < o.communitySince || row.firstTick > row.lastTick || row.firstTick < last
   || !Number.isFinite(row.amount) || row.amount <= 0 || row.amount > Number.MAX_SAFE_INTEGER
   || Object.keys(row).some(key => !['kind','personId','buildingId','activityId','firstTick','lastTick','amount','item'].includes(key))
   || (row.kind === 'repair' ? row.item !== undefined : row.kind === 'drink' || row.kind === 'draw' ? row.item !== 'water' : !row.item || !ALL_ITEMS.includes(row.item) || !food(row.item)))
   throw Error('Invalid community receipt');
  const key = [row.activityId,row.personId,row.buildingId,row.kind,row.item ?? ''].join(':');
  if (key === priorKey) throw Error('Uncoalesced consecutive community receipt');
  priorKey = key; last = row.lastTick;
 }
}

const eligible=(w:World)=>w.settings.dynamics==='rich'&&runsRulesVersion(w,21);
export const personTown=(w:World,p:Person):number=>w.households.find(h=>h.id===p.hhId)?.townshipId??0;
function townAt(w:World,x:number,y:number):number{
 let result=0,closest=20;
 for(const t of w.townships??[]){const d=Math.hypot(t.x-x,t.y-y);if(d<closest){closest=d;result=t.id;}}
 return result;
}
export function recordProduction(w:World,townshipId:number,kind:ProductionDay['kind'],item:ItemKind,n:number,source:number):void{
 if(!eligible(w)||!townshipId||n<=0)return;
 const o=economicRecords(w);const day=Math.floor(w.tick/DAY);
 o.production=o.production.filter(p=>p.day>day-8);
 let row=o.production.find(p=>p.day===day&&p.townshipId===townshipId&&p.kind===kind);
 if(!row){row={day,townshipId,kind,items:{},lastSource:source,lastTick:w.tick};o.production.push(row);if(o.production.length>512)o.production.shift();}
 row.items[item]=(row.items[item]??0)+n;row.lastSource=source;row.lastTick=w.tick;
}
export function recordPersonalProduction(w:World,p:Person,kind:ProductionDay['kind'],item:ItemKind,n:number,source:number):void{
 if(eligible(w))recordProduction(w,personTown(w,p),kind,item,n,source);
}
export function recordWorkshopOutput(w:World,b:Building,item:ItemKind,n:number):void{
 w.hooks?.onProduction?.('output',item,n,undefined,b);
 if(!eligible(w))return;
 recordProduction(w,townAt(w,b.x+b.w/2,b.y+b.h/2),'workshop',item,n,b.id);
}
function holderTown(w:World,tag:string):number{
 const [kind,key]=tag.split(':');const e=w.byId.get(Number(key));if(!e)return 0;
 if(kind==='person'&&e.ent==='person')return personTown(w,e);
 if((kind==='building'&&e.ent==='building')||(kind==='site'&&e.ent==='site')||(kind==='cart'&&e.ent==='cart')){
  const hh=e.ent==='cart'?e.ownerHh:e.hhId;
  return hh?w.households.find(h=>h.id===hh)?.townshipId??0:townAt(w,e.x,e.y);
 }
 return 0;
}
/** Gross transfers, including returns and rollback; never represented as net trade. */
export function recordGoodsFlow(w:World,from:string,to:string,item:ItemKind,n:number,reason:string):void{
 if(!eligible(w)||n<=0)return;
 recordCommunityTransfer(w,from,to,item,n);
 const fromTown=holderTown(w,from),toTown=holderTown(w,to);
 if(!fromTown||!toTown||fromTown===toTown)return;
 const o=economicRecords(w);
 o.flows.push({tick:w.tick,fromTown,toTown,from,to,item,amount:n,reason});
 if(o.flows.length>128)o.flows.shift();
}
/** Pure summaries of retained observations, not an occupational assignment. */
export function economicHistory(w:World,townshipId:number):string[]{
 if(!eligible(w))return [];
 const o=w.economicObservations;
 const production=(o?.production??[]).filter(r=>r.townshipId===townshipId&&r.day>Math.floor(w.tick/DAY)-8);
 const rows=['Recent recorded production and resource flows:'];
 for(const kind of ['gathering','harvest','workshop'] as const){
  const rs=production.filter(r=>r.kind===kind),total:Items={};
  for(const r of rs)for(const [k,n] of Object.entries(r.items))total[k as ItemKind]=(total[k as ItemKind]??0)+n!;
  if(rs.length)rows.push(`${kind}: ${Object.entries(total).sort(([a],[b])=>a.localeCompare(b)).map(([k,n])=>`${n} ${k}`).join(', ')}; ${new Set(rs.map(r=>r.day)).size} recorded days. Last source #${rs.at(-1)!.lastSource} at tick ${rs.at(-1)!.lastTick}.`);
 }
 const repeats=new Map<string,Set<number>>();
 for(const r of production)for(const k of Object.keys(r.items)){const key=`${r.kind}: ${k}`;if(!repeats.has(key))repeats.set(key,new Set());repeats.get(key)!.add(r.day);}
 const sustained=[...repeats].filter(([,days])=>days.size>=3).map(([key,days])=>`${key} on ${days.size} days`);
 rows.push(sustained.length?`Repeated activities: ${sustained.join('; ')}.`:'Too little repeated activity recorded to describe a specialisation.');
 if(!production.length)rows.push('No production recorded in the recent window. Older production is not reconstructed.');
 const holder=(tag:string)=>{const id=Number(tag.split(':')[1]);const e=w.byId.get(id);return e?.ent==='person'?e.name:e?.ent==='building'?e.type.replaceAll('_',' '):`recorded holder #${id}`;};
 const name=(id:number)=>w.townships?.find(t=>t.id===id)?.name??`township #${id}`;
 const flows=(o?.flows??[]).filter(r=>r.fromTown===townshipId||r.toTown===townshipId).slice(-6);
 rows.push(flows.length?'Recent transfers between township affiliations (gross, including returns; not net trade):':'No transfers between township affiliations recorded.');
 for(const f of flows)rows.push(`${name(f.fromTown)} → ${name(f.toTown)}: ${f.amount} ${f.item}, ${f.reason}; ${holder(f.from)} → ${holder(f.to)}, tick ${f.tick}.`);
 return rows;
}
export function validateEconomicObservations(w:World):void{
 const o=w.economicObservations;if(!o)return;
 validateCommunityHistory(w,o);
 const town=(id:number)=>w.townships?.some(t=>t.id===id);
 if(!runsRulesVersion(w,21)||o.production.length>512||o.flows.length>128||!Number.isFinite(o.since))throw new Error('Invalid settlement economic observations');
 for(const p of o.production)if(!town(p.townshipId)||!Number.isInteger(p.day)||!['gathering','harvest','workshop'].includes(p.kind)||Object.entries(p.items).some(([k,n])=>!ALL_ITEMS.includes(k as ItemKind)||!Number.isFinite(n)||n!<0))throw new Error('Invalid production observation');
 for(const f of o.flows)if(!town(f.fromTown)||!town(f.toTown)||f.fromTown===f.toTown||!Number.isFinite(f.amount)||f.amount<=0||!ALL_ITEMS.includes(f.item)||!Number.isFinite(f.tick))throw new Error('Invalid goods-flow observation');
}
