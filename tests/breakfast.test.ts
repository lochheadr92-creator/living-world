import { describe, expect, it } from 'vitest';
import { addPerson, building, done, learn, stage } from './helpers/kit';
import { endActivity, newActivity, startActivity } from '../src/sim/activities';
import { cancelMeal, inviteAsk, inviteRespond } from '../src/sim/meals';
import { claimStoreFood } from '../src/sim/rules_320';
import type { Items, World } from '../src/sim/types';
import { generateOptions } from '../src/sim/decision';
import { consume, conservationReport } from '../src/sim/economy';
import { perceive } from '../src/sim/perception';
import { relOf } from '../src/sim/relations';
import { stepWorld } from '../src/sim/world';
import { serializeWorld, deserializeWorld } from '../src/app/save';

function family(portions: number | Items, version = 286, withClaimant = false) {
  const s = stage('breakfast-family'), w = s.w;
  w.settings.dynamics = 'rich';
  w.settings.rulesVersion = version;
  const needs = {hunger: 70, thirst: 100, energy: 100, traits: {sociability: 1, generosity: 1}};
  const host = addPerson(s, 'Ada', 42, 24, needs);
  const guest = addPerson(s, 'Bea', 44, 24, {...needs, hh: host.hhId});
  const claimant = withClaimant ? addPerson(s, 'Cy', 70, 30, {...needs, hh: host.hhId}) : undefined;
  if (claimant) claimant.cooldowns.pause = 1e12;
  const home = building(s, 'hut', 44, 22, host.hhId, typeof portions === 'number' ? { bread: portions } : portions);
  w.households.find(h => h.id === host.hhId)!.homeId = home.id;
  done(s);
  for (const p of [host,guest]) {
    learn(w,p,home); perceive(w,p); p.nextThink = 99999;
  }
  relOf(guest,host.id).affinity = 100;
  relOf(host,guest.id).affinity = 100;
  return {w,host,guest,home,claimant};
}
it('only offers breakfast with food for two and a portion left at home', () => {
  for (const [n,version,offered] of [[2,286,false],[3,285,false],[3,286,true]] as const) {
    const {w,host} = family(n,version);
    expect(generateOptions(w,host,true,true).options.some(o => o.key.startsWith('breakfast:'))).toBe(offered);
  }
});
it('two housemates share real breakfast at home and retain the accepted invitation through save/load', () => {
  const {w,host,guest,home} = family(3);
  const options = (p:typeof host) => generateOptions(w,p,true,true).options;
  const invite = options(host).find(o=>o.key.startsWith('breakfast:'))!;
  startActivity(w,host,invite.make!()!);
  for(let i=0;i<300&&!w.meals.some(m=>m.accepted.includes(guest.id));i++) stepWorld(w);
  const meal = w.meals.find(m=>m.breakfast)!;
  expect(meal?.accepted).toContain(guest.id);
  expect(deserializeWorld(serializeWorld(w)).meals.find(m=>m.id===meal.id)?.breakfast).toBe(true);
  for(let i=0;i<500&&meal.status!=='done'&&meal.status!=='cancelled';i++){
    for (const [p,kind] of [[host,'host_meal'],[guest,'attend_meal']] as const) {
      if(!p.activity){
        const o=options(p).find(candidate=>candidate.kind===kind);
        if(o)startActivity(w,p,o.make!()!);
      }
    }
    stepWorld(w);
  }
  expect(meal.end).toBe('2 ate together');
  expect(home.store.items.bread).toBe(1);
  expect(w.events.some(e=>e.text.includes('hosted a shared breakfast'))).toBe(true);
  expect(conservationReport(w).ok).toBe(true);
});

it('cancels breakfast when food is spent after the invitation', () => {
  const {w,host,guest,home} = family(3);
  const invite = generateOptions(w,host,true,true).options.find(o=>o.key.startsWith('breakfast:'))!;
  startActivity(w,host,invite.make!()!);
  for(let i=0;i<300&&!w.meals.some(m=>m.accepted.includes(guest.id));i++) stepWorld(w);
  const meal = w.meals.find(m=>m.breakfast)!;
  expect(meal.accepted).toContain(guest.id);
  consume(w,home.store.items,'bread',1,'household spent a portion');
  for(let i=0;i<500&&meal.status!=='cancelled';i++) {
    if(!host.activity){
      const lay = generateOptions(w,host,true,true).options.find(o=>o.kind==='host_meal');
      if(lay) startActivity(w,host,lay.make!()!);
    }
    stepWorld(w);
  }
  expect(meal.status).toBe('cancelled');
  expect(meal.ate).toEqual([]);
  expect(home.store.items.bread).toBe(2);
  expect(conservationReport(w).ok).toBe(true);
});

function accepted(stock: Items, version = 322) {
  const f = family(stock, version, true);
  const { w, host, guest, home } = f;
  const id = inviteAsk(w, host, guest, { mealPlan: { breakfast: true, placeId: home.id, placeName: 'the home door', x: 42, y: 24 } });
  inviteRespond(w, host, guest, id);
  const meal = w.meals.find(m => m.id === id)!;
  expect(meal.accepted).toContain(guest.id);
  return { ...f, meal };
}

function atTable(w: World, kind: 'host_meal' | 'attend_meal') {
  const m = w.meals[0];
  const p = w.persons.find(p => p.id === (kind === 'host_meal' ? m.host : m.accepted[0]))!;
  startActivity(w, p, newActivity(w, p, { kind, label: kind, goal: 'share breakfast', here: true,
    targetType: 'building', targetId: m.placeId, data: { mealId: m.id } }));
}

describe('rules 322 breakfast spends current store entitlements at the table', () => {
  for (const format of [4, 5] as const) {
    it.each(['third party', 'host', 'beneficiary', 'larger claim', 'smaller claim'] as const)(
      '%s at laying, format ' + format, who => {
        const { w, host, guest, home, claimant } = family(3, 322, true);
        const owner = who === 'host' ? host : claimant!;
        const beneficiary = who === 'beneficiary' ? host : owner;
        const hold = (amount: number) => claimStoreFood(w, owner.id, home.id, 'bread', amount, 2000, 'care', beneficiary.id);
        const id = hold(who === 'larger claim' ? 1 : 2);
        const mealId = inviteAsk(w, host, guest, {mealPlan: {breakfast: true, placeId: home.id, placeName: 'the home door', x: 42, y: 24}});
        inviteRespond(w, host, guest, mealId);
        expect(w.meals[0].accepted).toContain(guest.id);
        if (who === 'larger claim') expect(hold(2)).toBe(id);
        if (who === 'smaller claim') expect(hold(1)).toBe(id);
        const twin = deserializeWorld(serializeWorld(w, format));
        const stop = who === 'third party' || who === 'larger claim';
        for (const live of [w, twin]) {
          atTable(live, 'host_meal');
          expect(live.meals[0].status).toBe(stop ? 'cancelled' : 'gathering');
          expect(live.meals[0].table).toEqual(stop ? {} : { bread: 2 });
          expect(live.buildings[0].store.items).toEqual({ bread: stop ? 3 : 1 });
          expect(live.reservations.get(id)?.amount).toBe(stop ? 2 : who === 'smaller claim' ? 1 : undefined);
          expect(conservationReport(live).ok).toBe(true);
        }
        expect(serializeWorld(twin, format)).toBe(serializeWorld(w, format));
      });

    it('serves berries around protected bread and finishes the meal, format ' + format, () => {
      const { w, claimant, home, meal } = accepted({ bread: 2, berries: 3 });
      const id = claimStoreFood(w, claimant!.id, home.id, 'bread', 2, 2000, 'care', claimant!.id);
      atTable(w, 'host_meal');
      expect(meal.table).toEqual({ berries: 2 });
      expect(home.store.items).toEqual({ bread: 2, berries: 1 });
      atTable(w, 'attend_meal');
      const twin = deserializeWorld(serializeWorld(w, format));
      for (const live of [w, twin]) {
        for (let n = 0; n < 800 && live.meals[0].status !== 'done'; n++) stepWorld(live);
        expect(live.meals[0].end).toBe('2 ate together');
        expect(live.meals[0].table).toEqual({});
        expect(live.reservations.get(id)?.amount).toBe(2);
        expect(conservationReport(live).ok).toBe(true);
      }
      expect(serializeWorld(twin, format)).toBe(serializeWorld(w, format));
    });

    it('keeps table food through the collapse of an eating venue, format ' + format, () => {
      for (const version of [321, 322]) {
        const { w, home, meal } = accepted({ bread: 5 }, version);
        atTable(w, 'host_meal');
        atTable(w, 'attend_meal');
        for (let n = 0; n < 800 && meal.status !== 'eating'; n++) stepWorld(w);
        expect(meal.status).toBe('eating');
        expect(meal.table.bread).toBe(2);
        if (version === 322) {
          const wire = JSON.parse(serializeWorld(w, format));
          const orphan = wire.world.meals[0];
          orphan.placeId = wire.world.nextId++;
          for (const account of Object.values(orphan.heard) as { placeId: number }[]) account.placeId = orphan.placeId;
          expect(() => deserializeWorld(JSON.stringify(wire))).toThrow(/stocked meal table has no known venue/);
        }
        home.condition = 1e-8;
        stepWorld(w);
        expect(w.byId.has(home.id)).toBe(false);
        if (version === 322) expect(meal.status).toBe('cancelled');
        const twin = deserializeWorld(serializeWorld(w, format));
        expect(conservationReport(twin).ok).toBe(true);
        for (const live of [w, twin]) {
          for (let n = 0; n < 10; n++) stepWorld(live);
          expect(live.meals[0].status).toBe('cancelled');
          expect(live.piles.find(p => p.mealFood?.mealId === meal.id)?.items).toEqual({ bread: 2 });
          expect(conservationReport(live).ok).toBe(true);
        }
        expect(serializeWorld(twin, format)).toBe(serializeWorld(w, format));
      }
    });
  }

  it('returns exactly the laid food on interruption and spends nothing on early cancellation', () => {
    for (const laid of [false, true]) {
      const { w, host, claimant, home, meal } = accepted({ bread: 2, berries: 3 });
      const id = claimStoreFood(w, claimant!.id, home.id, 'bread', 2, 2000, 'care', claimant!.id);
      if (laid) {
        atTable(w, 'host_meal');
        endActivity(w, host, 'interrupted', 'an urgent need');
      } else cancelMeal(w, meal, 'called off before laying', host);
      cancelMeal(w, meal, 'already cancelled', host);
      expect(meal.status).toBe('cancelled');
      expect(home.store.items).toEqual({ bread: 2, berries: laid ? 1 : 3 });
      expect(w.piles.filter(p => p.mealFood?.mealId === meal.id).map(p => p.items)).toEqual(laid ? [{ berries: 2 }] : []);
      expect(meal.table).toEqual({});
      expect(w.reservations.get(id)?.amount).toBe(2);
      expect(conservationReport(w).ok).toBe(true);
    }
  });

  it('keeps the recorded rules-321 breakfast choice', () => {
    const { w, claimant, home, meal } = accepted({ bread: 2, berries: 3 }, 321);
    claimStoreFood(w, claimant!.id, home.id, 'bread', 2, 2000, 'care', claimant!.id);
    atTable(w, 'host_meal');
    expect(meal.table).toEqual({ bread: 2 });
    expect(conservationReport(w).ok).toBe(true);
  });
});
