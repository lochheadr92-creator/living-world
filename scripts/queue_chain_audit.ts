import { writeFileSync } from 'node:fs';
import { DAY, START_FRAC, SUNSET } from '../src/sim/constants';
import { homeOf, householdOf } from '../src/sim/buildings';
import { createWorld } from '../src/sim/factory';
import { currentWorldSettings } from '../src/sim/profiles';
import { personalHandovers } from '../src/sim/handover_state';
import { setNightSleep } from '../src/sim/night_sleep';
import { conservationReport } from '../src/sim/economy';
import { stepWorld, hashWorld } from '../src/sim/world';
import { argsOf, worldFromArgs } from './world_args';

const { opt } = argsOf(process.argv);
const seed = opt('seed', 'meadow');
const founders = Number(opt('people', '12'));
const days = Number(opt('days', '20'));
const load = opt('load', '');
const output = opt('out', '');
if (!output || !Number.isSafeInteger(days) || days <= 0)
  throw Error('Pass --out FILE and a positive integer --days');
if (!load && (!Number.isInteger(founders) || founders < 2 || founders > 60))
  throw Error('Small viewer worlds support 2 to 60 founders');
const world = load ? worldFromArgs(opt).w : createWorld({
  ...currentWorldSettings('normal', seed, { harsh: false, immigration: false }), population: founders, rulesVersion: 284
});
if (world.settings.rulesVersion !== 284) throw Error('Expected rules 284');
const sleep = opt('sleep', 'on');
if (!['on', 'off'].includes(sleep)) throw Error('Expected --sleep on or off');
setNightSleep(sleep === 'on');
const start = world.tick;
const leads = new Map<number, string>();
const handovers = new Map<number, Set<string>>();
const handoverReasons = new Map<number, Set<string>>();
const kindnessEvents = new Map<number, string>();
const firstBites = new Map<string, number>();
const hours = Array.from({ length: 24 }, () => ({ samples: 0, sum: 0, below30: 0 }));
const farm = { harvests: 0, grain: 0, directPlotBites: 0, grainBites: 0, eggMilkBites: 0 };
const plotOnly = new Set<number>();
const dusk = { housed: 0, away: 0, awayAtMidnight: 0, blockedAtMidnight: 0 };
let outAtDusk = new Set<number>();
const clockTick = () => (world.tick + Math.round(START_FRAC * DAY)) % DAY;
const day = () => Math.floor((world.tick + Math.round(START_FRAC * DAY)) / DAY);
world.hooks = {
  onTransfer(e) {
    if (e.item !== 'grain' || !e.to.startsWith('person:')) return;
    const id = Number(e.to.slice(7));
    if (e.reason === 'harvest' && e.from.startsWith('plot:')) {
      farm.harvests++;
      farm.grain += e.n;
      const recipient = world.byId.get(id);
      if (recipient?.ent === 'person' && recipient.inv.grain === e.n) plotOnly.add(id);
    } else plotOnly.delete(id);
  },
  onFoodIntake(p, nutrition) {
    if (nutrition <= 0) return;
    const key = day() + '/' + p.id;
    if (!firstBites.has(key)) firstBites.set(key, clockTick() / DAY * 24);
    const a = p.activity;
    if (a?.kind !== 'eat' && a?.kind !== 'eat_store') return;
    if (a.data.food === 'grain') {
      farm.grainBites++;
      if (!a.data.table && plotOnly.has(p.id)) farm.directPlotBites++;
    }
    if (a.data.food === 'egg' || a.data.food === 'milk') farm.eggMilkBites++;
  }
};
while (world.tick < start + days * DAY) {
  stepWorld(world);
  for (let i = world.events.length - 1; i >= 0 && world.events[i].tick === world.tick - 1; i--) {
    const event = world.events[i];
    if (event.kind === 'social' && (/ went out after dark and brought .+ home\./.test(event.text)
      || / sat with .+, who has lost /.test(event.text))) kindnessEvents.set(event.id, event.text);
  }
  const tod = clockTick();
  if (tod === Math.round(SUNSET * DAY)) outAtDusk = new Set();
  for (const p of world.persons) {
    if ((p.inv.grain ?? 0) <= 0) plotOnly.delete(p.id);
    if (!load) {
      for (const c of p.customers ?? []) leads.set(c.requestId, c.supplied < 0 ? 'lapsed' : c.supplied === 0 ? 'openLastSeen' : c.units >= c.amount ? 'full' : 'partial');
      for (const h of personalHandovers(p)) {
        const stages = handovers.get(h.id) ?? new Set<string>();
        stages.add(h.state);
        if (h.reportAt !== undefined) stages.add('reported');
        handovers.set(h.id, stages);
        const reasons = handoverReasons.get(h.id) ?? new Set<string>();
        reasons.add(h.state + ': ' + h.reason);
        handoverReasons.set(h.id, reasons);
      }
    }
    if (!p.alive) continue;
    if (tod % (DAY / 24) === 0) {
      const bucket = hours[tod / (DAY / 24)];
      bucket.samples++;
      bucket.sum += p.needs.hunger;
      if (p.needs.hunger < 30) bucket.below30++;
    }
    if (tod === Math.round(SUNSET * DAY) || tod === 0 && outAtDusk.has(p.id)) {
      const home = homeOf(world, householdOf(world, p));
      if (!home) continue;
      const away = Math.hypot(home.x - p.x, home.y - p.y) > 8;
      if (tod !== 0) {
        dusk.housed++;
        if (away) { dusk.away++; outAtDusk.add(p.id); }
      } else if (away) {
        dusk.awayAtMidnight++;
        if (p.activity?.blocked) dusk.blockedAtMidnight++;
      }
    }
  }
}
const first = [...firstBites].filter(([key]) => {
  const d = Number(key.split('/')[0]);
  return d > Math.floor(start / DAY + START_FRAC) && d < day();
}).map(([,hour]) => hour);
writeFileSync(output, JSON.stringify({ settings:world.settings, load, sleep, start, end:world.tick,
  leads:[...leads], handovers:[...handovers].map(([id, stages])=>[id,[...stages]]), farm, dusk, hours,
  handoverReasons: [...handoverReasons].map(([id,reasons]) => [id,[...reasons]]),
  kindnessEvents: [...kindnessEvents],
  first, hash:hashWorld(world), conserved:conservationReport(world).ok },null,2));
