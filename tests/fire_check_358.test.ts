import { expect, it } from 'vitest';
import { parseIntervention } from '../scripts/lab/lab';
import { deserializeWorld, serializeWorld } from '../src/app/save';
import { CRITICAL, DAY, PERCEIVE_EVERY, REVIEW_EVERY } from '../src/sim/constants';
import { decide, generateOptions, rankOptions } from '../src/sim/decision';
import { conservationReport } from '../src/sim/economy';
import { updateEnvironment } from '../src/sim/environment';
import { fireCheckOn } from '../src/sim/fire_check';
import { perceive } from '../src/sim/perception';
import { makeWolf } from '../src/sim/wildlife';
import { stepWorld } from '../src/sim/world';
import { addPerson, building, done, give, learn, stage } from './helpers/kit';

// Staged winter night. Only setup supplies the old sight. The walk uses stepWorld's own perception.
function camp(fuel = 1400, version = 358, threat?: 'flee' | 'defend') {
  const s = stage('fire-check'), { w } = s;
  w.settings.dynamics = 'rich';
  w.settings.rulesVersion = version;
  const p = addPerson(s, 'Ada', 40.5, 40.5, {
    age: 26, hunger: 92, thirst: 95, energy: 80, traits: { caution: 0.1 },
  });
  const fire = building(s, 'fire', 59, 40);
  if (threat) {
    // Two companions at hand make flight unnecessary at four tiles. Defence is still available.
    if (threat === 'defend') {
      addPerson(s, 'Hale', 41.5, 41.5);
      addPerson(s, 'Reed', 39.5, 40.5);
    }
    const wolf = makeWolf(w, threat === 'defend' ? 44.5 : 42.5, 40.5);
    wolf.state = 'stalk';
    if (threat === 'defend') give(w, p, 'spear');
  }
  done(s);
  w.tick = 9 * DAY;
  fire.fuel = 900;
  learn(w, p, fire);
  w.tick += 1660;
  fire.fuel = fuel;
  Object.assign(w.weather, { kind: 'clear', rain: 0, cloud: 0, storm: 0, nextChange: w.tick + DAY });
  updateEnvironment(w);
  p.needs.warmth = 6;
  p.needs.safety = 90;
  if (threat) perceive(w, p);
  const key = `fire_check:${fire.id}`;
  const options = () => generateOptions(w, p, true, true).options;
  const checks = () => options().filter(o => o.key.startsWith('fire_check:'));
  return { s, w, p, fire, key, checks, options };
}

it('walks on a stale belief, sees real firelight and chooses ordinary warming next', () => {
  const { w, p, fire, key, checks } = camp();
  expect(w.households.find(h => h.id === p.hhId)?.homeId).toBeFalsy();
  const before = serializeWorld(w);
  expect(checks()).toMatchObject([{
    key, label: 'Go and see if the fire is still lit', need: 'warmth', kind: 'warm', tag: 'warmth', targetId: fire.id,
  }]);
  expect(serializeWorld(w)).toBe(before);
  const seen = p.beliefs[fire.id].seen;
  decide(w, p, 'free');
  expect(p.activity).toMatchObject({ phase: 'travel', data: { optKey: key } });
  expect(p.beliefs[fire.id].seen).toBe(seen);
  const start = p.x;
  for (let i = 0; i < 350 && p.activity?.data.optKey !== `warm:${fire.id}`; i++) stepWorld(w);
  expect(p.x).toBeGreaterThan(start + 9);
  expect(p.beliefs[fire.id]).toMatchObject({ src: 'seen', from: 0 });
  expect(w.tick - p.beliefs[fire.id].seen).toBeLessThanOrEqual(PERCEIVE_EVERY);
  expect(p.beliefs[fire.id].fuel).toBeGreaterThan(900);
  expect(p.lastDecision?.chosen?.label).toBe('Warm up at the fire');
  const warmth = p.needs.warmth;
  for (let i = 0; i < 90; i++) stepWorld(w);
  expect(p.activity).toMatchObject({ phase: 'work', targetId: fire.id, data: { optKey: `warm:${fire.id}` } });
  expect(p.needs.warmth).toBeGreaterThan(warmth);
  expect(conservationReport(w).ok).toBe(true);
});

it('reaches a dead fire, remembers it out and cannot immediately repeat the check', () => {
  const { w, p, fire, key, checks, options } = camp(0);
  const warmth = p.needs.warmth;
  decide(w, p, 'free');
  expect(p.activity?.data.optKey).toBe(key);
  for (let i = 0; i < 350 && p.activity?.data.optKey === key; i++) stepWorld(w);
  expect(Math.hypot(p.x - fire.x - 0.5, p.y - fire.y - 0.5)).toBeLessThan(2);
  expect(p.beliefs[fire.id]).toMatchObject({ src: 'seen', fuel: 0 });
  expect(w.tick - p.beliefs[fire.id].seen).toBeLessThanOrEqual(PERCEIVE_EVERY);
  expect(p.lastResult).toMatchObject({ outcome: 'partial', detail: 'the fire went out' });
  expect(p.cooldowns['opt:' + key]).toBeGreaterThanOrEqual(w.tick + REVIEW_EVERY);
  expect(options().some(o => o.need === 'warmth')).toBe(false);
  stepWorld(w);
  expect(p.activity?.data.optKey).not.toBe(key);
  expect(p.needs.warmth).toBeLessThan(warmth);
  expect(fire.fuel).toBe(0);
  expect(conservationReport(w).ok).toBe(true);
  // Even with no newer observations, the actual activity cooldown is respected.
  w.tick = p.cooldowns['opt:' + key] - 1;
  expect(checks()).toHaveLength(0);
  w.tick++;
  expect(checks()).toHaveLength(1);
});

it.each(['hut', 'fire'] as const)('never competes with a usable %s', type => {
  const { s, w, p, options, checks } = camp();
  const other = building(s, type, 45, 40, p.hhId);
  if (type === 'fire') other.fuel = 500;
  learn(w, p, other);
  expect(options().some(o => o.need === 'warmth' && o.targetId === other.id && o.make && o.util > 0)).toBe(true);
  expect(checks()).toHaveLength(0);
});

it('chooses by sight date, then distance, then id regardless of the order of beliefs', () => {
  const { s, w, p, fire, checks } = camp();
  const far = building(s, 'fire', 67, 40);
  const near = building(s, 'fire', 40, 59);
  learn(w, p, near, far);
  const t = w.tick - 500;
  for (const b of [near, far]) Object.assign(p.beliefs[b.id], { seen: t, fuel: 100 });
  p.beliefs[far.id].seen++;
  expect(checks().map(o => o.targetId)).toEqual([far.id]);
  p.beliefs[far.id].seen--;
  expect(checks().map(o => o.targetId)).toEqual([near.id]);
  p.beliefs[fire.id].seen = t;
  p.beliefs[fire.id].fuel = 100;
  p.bykind.building!.reverse();
  expect(checks().map(o => o.targetId)).toEqual([fire.id]);
});

it('uses only remembered fuel, preserves the 60 cutoff and requires critical warmth', () => {
  const { w, p, fire, checks } = camp();
  const b = p.beliefs[fire.id];
  b.fuel = 60 + (w.tick - b.seen) * 0.85;
  const first = checks();
  expect(first).toHaveLength(1);
  fire.fuel = 0;
  expect(checks()[0].util).toBe(first[0].util);
  b.fuel++;
  expect(checks()).toHaveLength(0);
  b.fuel--;
  p.needs.warmth = CRITICAL.warmth;
  expect(checks()).toHaveLength(0);
  p.needs.warmth -= 0.01;
  expect(checks()).toHaveLength(1);
});

it('is absent at 357, in authored worlds and with the removal arm installed', () => {
  expect(camp(1400, 357).checks()).toHaveLength(0);
  const { w, checks } = camp();
  w.settings.dynamics = 'authored';
  expect(checks()).toHaveLength(0);
  w.settings.dynamics = 'rich';
  const restore = parseIntervention('rich-no-fire-check').install!();
  try {
    expect(fireCheckOn()).toBe(false);
    expect(checks()).toHaveLength(0);
  } finally { restore(); }
  expect(checks()).toHaveLength(1);
});

it('gives way to flight from a nearby wolf', () => {
  const { w, p, checks } = camp(1400, 358, 'flee');
  expect(checks()).toHaveLength(1);
  expect(rankOptions(generateOptions(w, p, true))[0].kind).toBe('flee');
  decide(w, p, 'free');
  expect(p.activity?.kind).toBe('flee');
});

it('keeps the existing ranking when help can be asked for during a threat', () => {
  const { w, p, checks } = camp(1400, 358, 'defend');
  const ctx = generateOptions(w, p, true);
  expect(ctx.options.some(o => o.kind === 'flee')).toBe(false);
  expect(ctx.options.some(o => o.kind === 'defend')).toBe(true);
  expect(checks()).toHaveLength(0);
  const restore = parseIntervention('rich-no-fire-check').install!();
  try {
    const base = rankOptions(generateOptions(w, p, true, true));
    expect(base[0].kind).toBe('socialize');
    expect(rankOptions(ctx).map(o => o.key)).toEqual(base.map(o => o.key));
  } finally { restore(); }
});

it('does not displace a defence when the two companions are asleep and cannot help', () => {
  const { w, p, checks } = camp(1400, 358, 'defend');
  for (const other of w.persons) if (other !== p) other.pose = 'sleep';
  perceive(w, p);
  const ctx = generateOptions(w, p, true);
  expect(ctx.options.some(o => o.kind === 'flee')).toBe(false);
  expect(checks()).toHaveLength(0);
  expect(rankOptions(ctx)[0].kind).toBe('defend');
});

it.each([4, 5] as const)('continues the same trip after a format %i save', format => {
  const { w, p, key } = camp();
  decide(w, p, 'free');
  for (let i = 0; i < 30; i++) stepWorld(w);
  expect(p.activity?.data.optKey).toBe(key);
  const bytes = serializeWorld(w, format);
  const copy = deserializeWorld(bytes);
  expect(serializeWorld(copy, format)).toBe(bytes);
  for (let i = 0; i < 240; i++) { stepWorld(w); stepWorld(copy); }
  expect(serializeWorld(copy, format)).toBe(serializeWorld(w, format));
  expect(conservationReport(copy).ok).toBe(true);
});
