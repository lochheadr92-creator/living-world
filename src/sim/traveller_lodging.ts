import { noteHomeUse } from './found_missing';
import { DAY, SUNRISE, SUNSET, isSolidHome } from './constants';
import { dayFraction } from './environment';
import { foodUnits, transfer } from './economy';
import { addEvent, addLog } from './events';
import { homeBuildingOf, householdById, membersOf } from './households';
import { carryCap } from './people';
import { homeStoreBelief, isFoodKind } from './provision';
import { runsRulesVersion } from './rulesversion';
import type { Building, ItemKind, Person, World } from './types';

let enabled = true;
export const lodgingOn = () => enabled;
export function setLodging(on: boolean): void { enabled = on; }
export const hasLodging = (w: World) => enabled && w.settings.dynamics === 'rich' && runsRulesVersion(w,289);

export function lateForHome(w: World, p: Person, speed: number): boolean {
  if (!hasLodging(w) || p.indoors) return false;
  const frac = dayFraction(w.tick);
  if (frac < SUNSET - 2/24 || frac >= SUNSET) return false;
  const home = homeStoreBelief(p);
  if (!home) return false;
  const distance = Math.hypot(p.x-home.x,p.y-home.y);
  return distance > 8 && distance * 1.18 / Math.max(0.03,speed) > (SUNSET-frac)*DAY;
}

export function guestPass(w: World, p: Person, home: Building): boolean {
  const visit = p.lodging;
  return !!visit && hasLodging(w) && visit.until > w.tick && visit.home === home.id && visit.household === home.hhId;
}

export function answerLodging(w: World, host: Person, guest: Person, homeId: number, willing: number) {
  const home = homeBuildingOf(w,host);
  const refuse = (why: string) => ({ accepted: false, text: why });
  if (!hasLodging(w) || !home || home.id !== homeId || !isSolidHome(home.type) || home.condition <= 0 ||
      host.hhId === guest.hhId || host.indoors || guest.indoors || guest.cartId ||
      [guest,host].some(p=>Math.hypot(p.x-home.x,p.y-home.y)>6)) return refuse('We cannot use that door tonight.');
  const frac = dayFraction(w.tick);
  if (frac < SUNSET-2/24 || frac >= SUNSET+2/24) return refuse('That overnight offer is no longer timely.');
  const residents = membersOf(w,householdById(w,host.hhId));
  const guests = w.persons.filter(p=>p.alive && p.hhId !== host.hhId && (p.indoors===home.id || guestPass(w,p,home)));
  if (residents.length + guests.length >= (home.type === 'house' ? 8 : 4)) return refuse('We have no spare bed tonight.');
  if (guest.foodLoan || guest.lodging && guest.lodging.until>w.tick) return refuse('There is already a portion owed or a bed arranged.');
  if (foodUnits(home.store.items)<=residents.length*2) return refuse('We have no supper to spare.');
  if (willing<0.45) return refuse('I cannot take in a guest tonight.');
  const item = (Object.keys(home.store.items) as ItemKind[]).find(k=>isFoodKind(k) && (home.store.items[k]??0)>=1);
  if (!item || !transfer(w,home.store.items,guest.inv,carryCap(w,guest),item,1,'building:'+home.id,'person:'+guest.id,'guest supper'))
    return refuse('You cannot carry the supper portion.');
  noteHomeUse(w,host,home,1,'gave',guest.id);noteHomeUse(w,guest,home,1,'given',host.id); // rules 360
  guest.foodLoan={lender:host.id,at:w.tick};
  guest.lodging={home:home.id,household:host.hhId,host:host.id,until:w.tick+Math.ceil((1-frac+SUNRISE)*DAY)};
  return {accepted:true,item,text:host.name+' offered '+guest.name+' a bed and one portion of '+item+' for the night.'};
}

export function noteGuestSleeping(w: World,p: Person,home: Building): void {
  if (!guestPass(w,p,home) || p.lodging!.slept) return;
  p.lodging!.slept=true;
  const host=w.byId.get(p.lodging!.host);
  const line=p.name+' settled down to sleep as a guest in '+(host?.ent==='person'?host.name+'’s':'the neighbour’s')+' '+home.type+'.';
  addEvent(w,'social',line,[p.id,p.lodging!.host],p.x,p.y);
  addLog(w,p,'social',line);
}

export function validateLodging(w: World): void {
  for (const p of w.persons) {
    const v=p.lodging;
    if(v===undefined) continue;
    if(!v || w.settings.dynamics!=='rich' || !runsRulesVersion(w,289) ||
        ![v.home,v.household,v.host,v.until].every(n=>Number.isSafeInteger(n)&&n>0) ||
        v.host===p.id || v.until>w.tick+DAY || (v.slept!==undefined && v.slept!==true)) throw Error('Invalid overnight guest');
  }
}
