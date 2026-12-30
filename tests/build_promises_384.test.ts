import { addPerson, done, learn, site as newSite, stage } from './helpers/kit';
import { startActivity, stepActivity } from '../src/sim/activities';
import { conservationReport } from '../src/sim/economy';
import { receiveOutcomeReport } from '../src/sim/promise_outcomes';
import { createWorld } from '../src/sim/factory';
import { currentWorldSettings } from '../src/sim/profiles';
import { stepWorld } from '../src/sim/world';
import { initializeWater } from '../src/sim/hydrology';
import { expect, it } from 'vitest';
import { contestFixture } from './helpers/contest';
import { answerRecruit, checkCommitments, createRequest } from '../src/sim/social';
import { mandate, recount } from '../src/sim/civic_decision';
import { mayWorkProject, recordProjectResponse } from '../src/sim/townships';
import { siteCargo } from '../src/sim/build_promises';
import { materialNeeds } from '../src/sim/options_work';
import { generateOptions } from '../src/sim/decision';
import { parseIntervention } from '../scripts/lab/lab';
import { deserializeWorld, serializeWorld } from '../src/app/save';

function fixture(version = 384) {
  const { w, a, b, c, q, site } = contestFixture();
  w.settings.rulesVersion = version;
  initializeWater(w);
  const ask = () => {
    const r = createRequest(w, a, b, { kind: 'help_build', siteId: site.id, amount: 1 });
    answerRecruit(w, a, b, r, site.id, 0);
    recordProjectResponse(w, a, b, r);
    return r;
  };
  const rival = () => {
    q.council!.candidates.push({ personId: c.id, tick: w.tick, reason: 'rival' });
    q.participants.push({ personId: c.id, status: 'supporting', supports: c.id, requestId: 0,
      reason: 'challenge', since: w.tick, materials: {}, work: 0 });
    q.participants[0].supports = c.id;
    recount(w, q);
  };
  return { w, a, b, c, q, site, ask, rival };
}

it('a losing supporter backs the candidate without promising unauthorised work', () => {
  const { w, a, b, c, q, ask, rival } = fixture();
  rival();
  expect(ask()).toMatchObject({ status: 'declined', supportOnly: true });
  expect(q.participants.find(m => m.personId === b.id)?.supports).toBe(a.id);
  expect(mandate(w, q)).toBe(c.id);
  expect(b.commitments).toHaveLength(0);
  expect(deserializeWorld(serializeWorld(w)).requests.at(-1)?.supportOnly).toBe(true);
});

it('a tie cannot create work, but the historical and removed arms retain the old promise', () => {
  const run = (version: number) => {
    const { q, ask, rival, w } = fixture(version);
    rival();
    q.participants[1].status = 'withdrawn';
    const answer = ask();
    expect(mandate(w, q)).toBe(0);
    return answer.status;
  };
  expect(run(383)).toBe('promised');
  const undo = parseIntervention('rich-no-build-promises').install!();
  try { expect(run(384)).toBe('promised'); } finally { undo(); }
  expect(run(384)).toBe('declined');
});

it('the deciding vote permits work, subsequent loss interrupts without blame or credit', () => {
  const { w, a, b, q, site, ask, rival } = fixture();
  const r = ask();
  expect(mandate(w, q)).toBe(a.id);
  expect(mayWorkProject(w, b, site.id)).toBe(true);
  expect(r.status).toBe('promised');
  rival();
  checkCommitments(w, b);
  expect(r.status).toBe('interrupted');
  expect(b.commitments[0]).toMatchObject({ status: 'interrupted', delivered: 0 });
  expect(b.commitments[0].reason).toContain('authorised');
  expect(a.socialMemory?.some(m => m.requestId === r.id && m.resolution)).toBeFalsy();
  const trust = a.relations[b.id].trust;
  expect(receiveOutcomeReport(w, b, a, r.id, 1)).toContain('vote');
  expect(a.relations[b.id].trust).toBe(trust);
  expect(() => deserializeWorld(serializeWorld(w))).not.toThrow();
});

it('a remembered shortage requires a known contribution even if the hidden site differs', () => {
  for (const carrying of [false, true]) {
    const { w, b, a, site, ask } = fixture();
    Object.assign(a.beliefs[site.id], { progress: .4, need: { stone: 4 } });
    b.beliefs[site.id] = { ...a.beliefs[site.id] };
    if (!carrying) delete b.inv.stone;
    const r = ask();
    expect(r.status).toBe(carrying ? 'promised' : 'declined');
    if (!carrying) continue;
    const ctx = generateOptions(w, b, true, true);
    expect(materialNeeds(ctx).find(n => n.siteId === site.id && n.item === 'stone')?.base).toBeGreaterThanOrEqual(50);
    expect(ctx.options.some(o => o.key === 'haul:' + site.id)).toBe(true);
  }
});

it('reserves a partial load for the named site even when another project wants it', () => {
  const { w, b, site, ask } = fixture();
  ask();
  const c = b.commitments[0];
  Object.assign(c, { kind: 'haul', item: 'stone', amount: 4 });
  b.inv.stone = 1;
  expect(siteCargo(w, b, site.id, 'stone', 1)).toBe(1);
  expect(siteCargo(w, b, site.id + 1, 'stone', 1)).toBe(0);
  const build = generateOptions(w, b, true, true).options.find(o => o.key === 'build:' + site.id);
  expect(build).toBeDefined();
  expect(build!.parts.map(([label]) => label)).not.toContain('I promised');
  c.status = 'interrupted';
  expect(siteCargo(w, b, site.id + 1, 'stone', 1)).toBe(1);
});

it('checks reservations again after the walk and delivers once to the promised destination', () => {
  const s = stage('stone-for-two-sites'), { w } = s;
  w.settings.dynamics = 'rich';
  w.settings.rulesVersion = 384;
  const p = addPerson(s, 'Ben', 39.5, 41.5, { age: 24, hunger: 95, thirst: 92, energy: 90, inv: { stone: 1 } });
  const a = addPerson(s, 'Ada', 35, 40, { age: 32 });
  const other = newSite(s, 'hut', 44, 40, p.hhId, p.id);
  const target = newSite(s, 'hut', 49, 40, a.hhId, a.id);
  done(s);
  w.tick = 1000;
  w.light = 1;
  learn(w, p, other, target);
  const offer = (id: number) => generateOptions(w, p, true, true).options.find(o => o.key === 'haul:' + id);
  const walk = (id: number) => {
    startActivity(w, p, offer(id)!.make!()!);
  };
  const arrive = () => {
    for (let i = 0; i < 500 && p.activity; i++) { w.tick++; stepActivity(w, p); }
    expect(p.activity).toBeNull();
    expect(conservationReport(w).ok).toBe(true);
  };
  walk(other.id);
  p.commitments.push({ id: w.nextId++, requestId: 0, kind: 'haul', to: a.id, item: 'stone',
    status: 'active', siteId: target.id, amount: 1, made: w.tick, deadline: w.tick + 1200 });
  arrive();
  expect(p.inv.stone).toBe(1);
  expect(offer(other.id)).toBeUndefined();
  walk(target.id);
  arrive();
  expect(target.delivered.stone).toBe(1);
  expect(p.commitments[0]).toMatchObject({ status: 'done', delivered: 1 });
});

it('disabling only the repair restores combined 383 including its random stream', () => {
  const settings = currentWorldSettings('normal', 'gen-7', { immigration: true });
  const old = createWorld({ ...settings, rulesVersion: 383 });
  const now = createWorld({ ...settings, rulesVersion: 384 });
  const undo = parseIntervention('rich-no-build-promises').install!();
  try {
    for (let i = 0; i < 2400; i++) { stepWorld(old); stepWorld(now); }
  } finally { undo(); }
  now.settings.rulesVersion = 383;
  expect(serializeWorld(now) === serializeWorld(old)).toBe(true);
}, 120000);
