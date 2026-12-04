import { textileProtection } from '../../src/sim/clothing';
import { DAY } from '../../src/sim/constants';
import { totalItems } from '../../src/sim/economy';
import type { Building, World } from '../../src/sim/types';

type Counts = Record<string,number>;
const sum = (counts:Counts) => Object.values(counts).reduce((a,b)=>a+b,0);
function add(counts:Counts,key:string,n:number) { if(n) counts[key]=(counts[key]??0)+n; }

function fibreStocks(w:World) {
  const counts:Counts={};
  for(const b of w.buildings) {
    add(counts,b.type+' shelves',b.store.items.fibre??0);
    add(counts,'paid batch',b.ops?.job?.held.fibre??0);
  }
  for(const p of w.persons) if(p.alive) add(counts,'person',p.inv.fibre??0);
  for(const p of w.piles) add(counts,'pile',p.items.fibre??0);
  for(const c of w.carts) add(counts,'cart',c.load.fibre??0);
  for(const s of w.sites) add(counts,'construction site',s.delivered.fibre??0);
  for(const m of w.meals) if(m.status!=='done' && m.status!=='cancelled') add(counts,'meal',m.table.fibre??0);
  for(const s of w.sources) if(s.item==='fibre') add(counts,'source',s.amount);
  if(sum(counts)!==(totalItems(w).fibre??0)) throw new Error('Unclassified fibre holder');
  return counts;
}

export function traceYardFibre(w:World) {
  const previous=w.hooks, consumed:Counts={}, transfers:{tick:number;from:string;to:string;n:number;reason:string}[]=[];
  let produced=0;
  const opening=fibreStocks(w);
  function makeRow(id:number,kind:string,b:Building) {
    return {id,kind,yard:b.id,made:w.tick,firstPickup:null as number|null,firstUse:null as number|null,
      wearers:[] as number[],wornTicks:0,insulatingTicks:0,deployedTicks:0,caught:0,collected:0,
      collectionReasons:{} as Counts,fishLosses:{} as Counts,fishAtEndpoint:0,endpoint:'',holderId:null as number|null};
  }
  const products=new Map<number,ReturnType<typeof makeRow>>();
  const daily:{tick:number;stocks:Counts}[]=[];
  w.hooks={...previous,
    onProduction(event,subject,n=1,reason,facility) {
      previous?.onProduction?.(event,subject,n,reason,facility);
      if(event!=='output'||facility?.type!=='timber_yard') return;
      if(subject==='fibre') produced+=n;
      if(subject!=='garment'&&subject!=='net') return;
      const t=w.tools.at(-1);
      if(n!==1||!t||t.kind!==subject||t.holder!==facility.id||t.madeTick!==w.tick||products.has(t.id))
        throw new Error('Could not identify freshly minted yard product');
      products.set(t.id,makeRow(t.id,subject,facility));
    },
    onMaterialConsumed(item,n,reason) {
      previous?.onMaterialConsumed?.(item,n,reason);
      if(item==='fibre') add(consumed,reason,n);
    },
    onNetCatch(id,n) { previous?.onNetCatch?.(id,n); const row=products.get(id); if(row)row.caught+=n; },
    onNetCatchLoss(id,n,reason) {
      previous?.onNetCatchLoss?.(id,n,reason);
      const row=products.get(id); if(row)add(row.fishLosses,reason,n);
    },
    onTransfer(info) {
      previous?.onTransfer?.(info);
      if(info.item==='fibre') transfers.push({tick:w.tick,...info});
      if(info.item==='fish'&&info.from.startsWith('pile:')) {
        const pile=w.byId.get(Number(info.from.split(':')[1]));
        const row=pile?.ent==='pile'&&pile.gear?products.get(pile.gear.toolId):undefined;
        if(row) {
          if(!info.to.startsWith('person:')) throw new Error('Unclassified net fish transfer');
          row.collected+=info.n;
          add(row.collectionReasons,info.reason,info.n);
        }
      }
    },
  };
  return {
    sample() {
      for(const row of products.values()) {
        const t=w.tools.find(t=>t.id===row.id), h=t&&w.byId.get(t.holder);
        row.holderId=t?.holder??null;
        row.endpoint=!t?'removed':h?.ent==='building'?h.type:h?.ent??'unregistered holder';
        if(h?.ent==='person'&&h.alive) {
          row.firstPickup??=w.tick;
          if(t?.textile?.equipped&&row.kind==='garment') {
            row.wornTicks++; row.firstUse??=w.tick;
            if(!row.wearers.includes(h.id)) row.wearers.push(h.id);
            if(textileProtection(h,t)>0) row.insulatingTicks++;
          }
        }
        row.fishAtEndpoint=0;
        if(h?.ent==='pile'&&h.gear?.toolId===row.id) {
          row.deployedTicks++; row.firstUse??=w.tick; row.endpoint='deployed';
          row.fishAtEndpoint=h.items.fish??0;
        }
      }
      if(w.tick%DAY===0) daily.push({tick:w.tick,stocks:fibreStocks(w)});
    },
    finish() {
      const end=fibreStocks(w), spoiled=w.ledger.spoiled.fibre??0;
      if(sum(opening)!==0 || produced!==(w.ledger.created.fibre??0)
          || sum(consumed)!==(w.ledger.consumed.fibre??0) || produced!==sum(end)+sum(consumed)+spoiled)
        throw new Error('Fibre provenance or mass balance failed');
      const nets=[...products.values()].filter(p=>p.kind==='net');
      const catchSpoiled=nets.reduce((n,p)=>n+sum(p.fishLosses),0);
      if(nets.some(p=>p.caught!==p.collected+p.fishAtEndpoint+sum(p.fishLosses)))
        throw new Error('Fish leaving the observed nets did not reconcile');
      return {opening,produced,consumed,spoiled,end,daily,transfers,catchSpoiled,products:[...products.values()]};
    },
  };
}
