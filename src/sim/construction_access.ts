import { isRich } from './mood';
import { runsRulesVersion } from './rulesversion';
// Before a new footprint is occupied, all walkable perimeter exits must still
// connect. Conservative cardinal flood: false negatives refuse a site, never trap someone.
import { isWalkable } from './registry';
import type { World } from './types';
let enabled = true;
export const constructionSafetyOn = (): boolean => enabled;
export function setConstructionSafety(on: boolean): void { enabled=on; }
export const allSitesNeedAccess = (w: World): boolean => enabled && isRich(w) && runsRulesVersion(w,19);
export function preservesAccess(w: World, x: number, y: number, width: number, height: number): boolean {
 const inside=(px:number,py:number)=>px>=x&&px<x+width&&py>=y&&py<y+height;
 if(w.persons.some(p=>p.alive&&!p.indoors&&inside(Math.floor(p.x),Math.floor(p.y))))return false;
 if(w.buildings.some(b=>inside(b.doorX,b.doorY)))return false;
 const perimeter:number[]=[];
 for(let yy=y-1;yy<=y+height;yy++)for(let xx=x-1;xx<=x+width;xx++)
  if(!inside(xx,yy)&&isWalkable(w,xx,yy))perimeter.push(yy*w.W+xx);
 if(!perimeter.length)return false;
 // Tiles are marked with this search's own numbers (`goal` round the site, `been` once walked), so the marks of the last one need no
 // clearing. Asked for each of many places one after the other, a cleared map apiece was most of what laying out a site cost.
 if(marks.length<w.W*w.H||round>0xfffffff0){marks=new Uint32Array(w.W*w.H);round=0;}
 const goal=++round,been=++round;
 for(const i of perimeter)marks[i]=goal;
 const queue=[perimeter[0]];marks[perimeter[0]]=been;
 let found=1;
 for(let at=0;at<queue.length&&found<perimeter.length;at++){
  const i=queue[at],px=i%w.W,py=Math.floor(i/w.W);
  for(let side=0;side<4;side++){
   const nx=side===0?px-1:side===1?px+1:px,ny=side===2?py-1:side===3?py+1:py;
   if(inside(nx,ny)||!isWalkable(w,nx,ny))continue;
   const j=ny*w.W+nx,mark=marks[j];if(mark===been)continue;marks[j]=been;queue.push(j);if(mark===goal)found++;
  }
 }
 return found===perimeter.length;
}
let marks=new Uint32Array(0);
let round=0;
