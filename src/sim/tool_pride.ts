import { made, used } from './wellbeing';
import { noteSeenUsed } from './own_making';
import { DAY } from './constants';
import { sameSpace } from './habitation';
import { isRich, prideThought, lift, hasWellbeing } from './mood';
import { senseRadius } from './perception';
import { runsRulesVersion, TOOL_PRIDE_FROM } from './rulesversion';
import type { Person, Tool, World } from './types';

const durable = new Set(['axe','pick','hoe','basket','rod','hammer','saw']);
const enabled = (w: World) => isRich(w) && runsRulesVersion(w, TOOL_PRIDE_FROM);

// Keep the three most recent opportunities, including unrewarded ones.
function reward(w: World, p: Person, cause: 'completions'|'sightings', why: string) {
  const memory = p.workmanship!;
  const recent = memory[cause].filter(t => t > w.tick - DAY);
  const value = [4,2,1,0][recent.length];
  memory[cause] = [...recent,w.tick].slice(-3);
  prideThought(w,p,'pride:'+cause,value,why);
}

export function completedTool(w: World, p: Person, t: Tool) {
  if (!enabled(w) || !p.alive || t.maker !== p.id || t.madeTick !== w.tick) return;
  if(!durable.has(t.kind)){
    made(w,p,t);
    lift(w,p,'pride','item',2,1200,'Finished making '+t.kind+'.','diligence',DAY);
    return;
  }
  const memory = p.workmanship ??= {ids:[],completions:[],sightings:[]};
  if (memory.ids.includes(t.id)) return;
  memory.ids = [...memory.ids,t.id].slice(-14);
  w.hooks?.onCraftEvidence?.(p,t,'completed');
  const first=made(w,p,t);
  if(first && !memory.completions.some(at=>w.tick-at<DAY)){
    memory.completions=[w.tick];
    lift(w,p,'pride','first',6,2*DAY,'Made my first '+t.kind+'.','diligence',0);
    return;
  }
  reward(w,p,'completions','Finished making '+(t.kind==='axe'?'an ':'a ')+t.kind+'.');
}

export function validateWorkmanship(w: World) {
  const tools = new Map(w.tools.map(t => [t.id,t]));
  for (const t of w.tools) {
    if (t.prideWitnessed !== undefined && (!enabled(w) || t.prideWitnessed !== true || !t.maker || (!durable.has(t.kind) && !(hasWellbeing(w)&&t.kind==='toy'))))
      throw new Error('Invalid witnessed tool');
  }
  for (const p of w.persons) {
    const m = p.workmanship;
    if (m === undefined) continue;
    if (!enabled(w) || !m || !Array.isArray(m.ids) || m.ids.length > 14 || new Set(m.ids).size !== m.ids.length ||
        m.ids.some(id => !Number.isSafeInteger(id) || id <= 0 || id >= w.nextId || (tools.has(id) && tools.get(id)?.maker !== p.id)))
      throw new Error('Invalid workmanship memory');
    for (const list of [m.completions,m.sightings])
      if (!Array.isArray(list) || list.length > 3 || list.some((t,i) => !Number.isSafeInteger(t) || t<0 || t>w.tick || (i>0 && t<list[i-1])))
        throw new Error('Invalid pride history');
  }
}

// A close look across a clear gap. Outdoors reject solid intervening cells.
function visible(w: World, p: Person, user: Person) {
  if (p.pose === 'sleep' || !sameSpace(w,p,user)) return false;
  const dx=user.x-p.x, dy=user.y-p.y;
  if (Math.hypot(dx,dy)>Math.min(3,senseRadius(w,p))) return false;
  if (!p.indoors) {
    for (let i=1;i<24;i++) {
      const x=Math.floor(p.x+dx*i/24), y=Math.floor(p.y+dy*i/24);
      if (w.solid[y*w.W+x]) return false;
    }
  }
  return true;
}

// Called before wear can destroy the tool, after the work has produced an outcome.
export function successfulUse(w: World, user: Person, t: Tool) {
  if (!enabled(w) || !user.alive || !durable.has(t.kind)) return;
  const bench = t.loan?.lender === 0 && t.loan.borrower === user.id && t.loan.due > w.tick &&
    w.byId.get(t.holder)?.ent === 'building';
  if (t.holder !== user.id && !bench) return;
  used(w,user,t);
  w.hooks?.onCraftEvidence?.(user,t,'worked');
  if (!t.maker || t.maker===user.id || t.prideWitnessed) return;
  w.hooks?.onCraftEvidence?.(user,t,'other');
  const maker=w.byId.get(t.maker);
  if (maker?.ent!=='person' || !maker.alive || !visible(w,maker,user)) return;
  w.hooks?.onCraftEvidence?.(maker,t,'visible');
  if (!maker.workmanship?.ids.includes(t.id)) return;
  t.prideWitnessed=true;
  noteSeenUsed(w,maker); // lab experiment (own_making.ts)
  w.hooks?.onCraftEvidence?.(maker,t,'recognised');
  const who=maker.relations[user.id] ? user.name : 'someone';
  reward(w,maker,'sightings','Saw '+who+' using the '+t.kind+' I made.');
}
