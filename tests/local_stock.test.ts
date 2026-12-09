import { expect, it } from 'vitest';
import { deserializeWorld, serializeWorld } from '../src/app/save';
import { newActivity, startActivity, stepActivity } from '../src/sim/activities';
import { decide } from '../src/sim/decision';
import { conservationReport, transfer } from '../src/sim/economy';
import { householdFoodPerHead } from '../src/sim/lifecycle';
import { tellBelief } from '../src/sim/news';
import { rebuildMobileGrid } from '../src/sim/registry';
import { thinStores } from '../src/sim/rules_318';
import { makeSource } from '../src/sim/sources';
import { relOf } from '../src/sim/relations';
import { updateConversations } from '../src/sim/social';
import { stepWorld } from '../src/sim/world';
import { addPerson, building, done, learn, stage } from './helpers/kit';

function remote(task: 'eat' | 'gather', version: number, storeType?: 'cellar' | 'granary') {
  const s = stage('remote-supply'), w = s.w;
  w.settings = { ...w.settings, rulesVersion: version, dynamics: 'rich' };
  const p = addPerson(s, 'P', 20, 20, { age: 35, hunger: task === 'eat' ? 51 : 46, inv: task === 'eat' ? { berries: 1 } : {} });
  const q = addPerson(s, 'Q', 74, 50, { hh: p.hhId, age: 40 });
  const d = addPerson(s, 'D', 75, 50, { age: 36, inv: { grain: 6 } });
  const bush = task === 'gather' ? makeSource(w, 'berry_bush', 21, 20, 6) : null;
  const store = storeType ? building(s, storeType, 72, 48, p.hhId) : null;
  done(s);
  if (bush) learn(w, p, bush);
  return { w, p, q, d, store };
}

it.each(['eat', 'gather'] as const)('%s decision ignores a transfer between two distant packs', task => {
  for (const version of [321, 322]) {
    const a = remote(task, version), b = remote(task, version);
    expect(transfer(b.w, b.d.inv, b.q.inv, 99, 'grain', 6, 'person:' + b.d.id, 'person:' + b.q.id, 'local handover')).toBe(6);
    expect(b.p).toEqual(a.p);
    expect(b.w.rng.getState()).toEqual(a.w.rng.getState());
    expect(householdFoodPerHead(b.w, b.p) - householdFoodPerHead(a.w, a.p)).toBe(3);
    expect(conservationReport(b.w).ok).toBe(true);
    for (const f of [a, b]) decide(f.w, f.p, 'consider options');
    if (version === 321) {
      expect(a.p.activity?.kind).toBe(task);
      expect(b.p.activity?.kind).toBe('explore');
    } else {
      expect(a.p.activity?.kind).toBe(task === 'gather' ? 'gather' : 'explore');
      expect(b.p.activity?.data.optKey).toBe(a.p.activity?.data.optKey);
      const formats = [4, 5] as const;
      const twins = formats.map(format => deserializeWorld(serializeWorld(b.w, format)));
      for (let i = 0; i < 24; i++) {
        stepWorld(b.w);
        twins.forEach(stepWorld);
      }
      formats.forEach((format, i) => expect(serializeWorld(twins[i], format)).toBe(serializeWorld(b.w, format)));
      expect(conservationReport(b.w).ok).toBe(true);
    }
  }
});

it('separates own food, a distant cellar, and a report from its owner household', () => {
  const f = remote('gather', 322, 'cellar');
  const { w, p, q, d, store } = f;
  p.needs.hunger = 47;
  const before = thinStores(w, p);
  expect(transfer(w, d.inv, store!.store.items, 99, 'grain', 6, 'person:' + d.id, 'building:' + store!.id, 'put away')).toBe(6);
  expect(p.beliefs[store!.id]).toBeUndefined();
  expect(thinStores(w, p)).toBe(before);
  learn(w, q, store!);
  q.x = p.x + 1;
  q.y = p.y;
  rebuildMobileGrid(w);
  const noReport = deserializeWorld(serializeWorld(w));
  expect(tellBelief(w, q, p, q.beliefs[store!.id])).toBe(true);
  expect(p.beliefs[store!.id]).toMatchObject({ src: 'told', from: q.id, items: { grain: 6 } });
  expect(thinStores(w, p)).toBe(0);
  decide(w, p, 'after a report');
  decide(noReport, noReport.persons[0], 'without a report');
  expect(p.activity?.kind).toBe('explore');
  expect(noReport.persons[0].activity?.kind).toBe('gather');
  const own = remote('gather', 322);
  // Bring the donor to the actor to make the same six-unit transfer in person.
  own.d.x = own.p.x + 1; own.d.y = own.p.y;
  rebuildMobileGrid(own.w);
  const noHandover = deserializeWorld(serializeWorld(own.w));
  decide(noHandover, noHandover.persons[0], 'before receiving food');
  expect(noHandover.persons[0].activity?.kind).toBe('gather');
  expect(transfer(own.w, own.d.inv, own.p.inv, 99, 'grain', 6, 'person:' + own.d.id, 'person:' + own.p.id, 'handed over')).toBe(6);
  expect(thinStores(own.w, own.p)).toBe(0);
  decide(own.w, own.p, 'food in hand');
  expect(own.p.activity?.kind).toBe('eat');
  expect(conservationReport(own.w).ok).toBe(true);
  expect(conservationReport(w).ok).toBe(true);
});

it('acts on a dated store observation until arrival or a newer first-hand report', () => {
  const s = stage('stale-door'), w = s.w;
  w.settings = { ...w.settings, dynamics: 'rich', rulesVersion: 322 };
  const p = addPerson(s, 'P', 42, 24, { age: 35, hunger: 25 });
  const q = addPerson(s, 'Q', 44, 24, { hh: p.hhId, age: 40 });
  const home = building(s, 'hut', 44, 22, p.hhId, { bread: 3 });
  w.households[0].homeId = home.id;
  done(s);
  learn(w, p, home);
  p.x = 18; p.y = 24; w.tick = 300;
  transfer(w, home.store.items, q.inv, 99, 'bread', 3, 'building:' + home.id, 'person:' + q.id, 'collected at home');
  learn(w, q, home);
  expect(p.beliefs[home.id].items).toEqual({ bread: 3 });
  const told = deserializeWorld(serializeWorld(w, 5));
  const [listener, teller] = told.persons;
  teller.x = listener.x + 1; teller.y = listener.y;
  rebuildMobileGrid(told);
  expect(tellBelief(told, teller, listener, teller.beliefs[home.id])).toBe(true);
  expect(listener.beliefs[home.id]).toMatchObject({ src: 'told', from: teller.id, items: {} });
  decide(told, listener, 'heard our store is empty');
  expect(listener.activity?.kind).toBe('explore');
  decide(w, p, 'remembered the pantry');
  expect(p.activity?.data.optKey).toBe('eat_store:' + home.id);
  expect(p.activity?.phase).toBe('travel');
  for (let n = 0; p.activity && n < 800; n++) { w.tick++; stepActivity(w, p); }
  expect(p.failures[home.id].reason).toBe('no food there');
  expect(p.beliefs[home.id]).toMatchObject({ src: 'seen', items: {} });
  expect(p.needs.hunger).toBe(25);
  expect(q.inv.bread).toBe(3);
  expect(conservationReport(w).ok).toBe(true);
});

it('a household conversation transmits the teller’s granary observation and changes gathering', () => {
  for (const sawDelivery of [false, true]) {
    const { w, p, q, d, store } = remote('gather', 322, 'granary');
    p.needs.hunger = 49;
    expect(transfer(w, d.inv, store!.store.items, store!.store.cap, 'grain', 6,
      'person:' + d.id, 'building:' + store!.id, 'put away')).toBe(6);
    if (sawDelivery) learn(w, q, store!);
    q.x = p.x + 1;
    q.y = p.y;
    relOf(p, q.id).affinity = relOf(q, p.id).affinity = 60;
    rebuildMobileGrid(w);
    expect(p.beliefs[store!.id]).toBeUndefined();
    startActivity(w, q, newActivity(w, q, { kind: 'socialize', label: 'Talk', goal: 'chat',
      here: true, targetType: 'person', targetId: p.id, data: { purpose: 'chat', conv: {} } }));
    stepActivity(w, q);
    expect(q.convId).toBeGreaterThan(0);
    while (q.convId && w.tick < 400) { w.tick++; updateConversations(w); }
    expect(q.convId).toBe(0);
    expect(p.beliefs[store!.id]).toMatchObject({ src: 'told', from: q.id, origin: q.id });
    expect(p.beliefs[store!.id].items?.grain ?? 0).toBe(sawDelivery ? 6 : 0);
    expect(store!.store.items.grain).toBe(6);
    decide(w, p, 'after speaking');
    expect(p.activity?.kind).toBe(sawDelivery ? 'explore' : 'gather');
    expect(conservationReport(w).ok).toBe(true);
  }
});
