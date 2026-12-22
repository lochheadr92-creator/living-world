// Ordinary worlds only: how often somebody grown up in a parent's household thinks of a home of their own, says it, manages it or
// gives it up, and what stops them (docs/LEAVING_HOME_359.md). Reads between ticks; nothing here changes a world.
//   node node_modules/vite-node/dist/cli.mjs scripts/leaving_home_observe.ts -- --seed river --days 60 [--arm rich-no-leaving-home]
import { deserializeWorld, serializeWorld } from '../src/app/save';
import { DAY } from '../src/sim/constants';
import { knowsDeath } from '../src/sim/death_knowledge';
import { generateOptions, rankOptions } from '../src/sim/decision';
import { conservationReport } from '../src/sim/economy';
import { createWorld } from '../src/sim/factory';
import { LEAVING_PONDER, leavingWishes, parentsAtHome, parentsLeft, stayingReason } from '../src/sim/leaving_home';
import { ageYears, stageOf } from '../src/sim/people';
import { currentWorldSettings } from '../src/sim/profiles';
import { hashWorld, stepWorld } from '../src/sim/world';
import { parseIntervention } from './lab/lab';

const args = process.argv.slice(2).filter((a) => a !== '--');
const opt = (k: string, d: string): string => { const i = args.indexOf('--' + k); return i < 0 ? d : args[i + 1]; };
const seed = opt('seed', 'river'), days = Number(opt('days', '60')), arm = opt('arm', ''), every = DAY / 8;
if (arm) parseIntervention(arm).install!();
const w = createWorld(currentWorldSettings('normal', seed, { immigration: true }));
const add = (m: Record<string, number>, k: string): void => { m[k] = (m[k] ?? 0) + 1; };
const generic = (s: string): string => s.replace(/^[A-Z]\S*( [IVX]+)? (would|is old)/, 'X $2').replace(/ [A-Z][a-z]+ /g, ' X ');

const grown = new Set<number>(), wished = new Set<number>(), considered = new Set<number>(), told = new Set<number>(), settled = new Set<number>();
const wishes: Record<string, number> = {}, gates: Record<string, number> = {}, ended: Record<string, number> = {}, firstWish: Record<string, number> = {};
const phase = new Map<number, string>(), log: string[] = [], helpers = new Set<string>(), households: number[] = [], pop: number[] = [];
const note = (id: number, text: string): void => { log.push(`day ${(w.tick / DAY).toFixed(2)} ${(w.byId.get(id) as { name?: string } | undefined)?.name ?? id}: ${text}`); };
const apart: Record<string, number> = {}, moment: Record<string, number> = {};
let samples = 0, atHome = 0, wishing = 0, ready = 0, comesOfAge = 0;
const stage = new Map<number, string>();
while (w.tick < days * DAY) {
  stepWorld(w);
  for (const p of w.persons) {
    const r = p.leavingHome, was = phase.get(p.id), now = r ? r.phase + (r.site ? '+site' : '') : undefined;
    if (now !== was) {
      if (now) phase.set(p.id, now); else phase.delete(p.id);
      note(p.id, now ? `${now}: ${r!.outcome ?? r!.why}` : 'let the thought go');
      if (r) considered.add(p.id);
      if (r?.told) told.add(p.id);
      if (r?.phase === 'settled') settled.add(p.id);
      if (r?.phase === 'ended') add(ended, generic(r.outcome!));
    }
    const a = p.activity;
    if (a?.phase === 'work' && (a.kind === 'build' || a.kind === 'haul')) for (const q of w.persons) if (q !== p && q.leavingHome?.phase === 'looking' && q.leavingHome.site?.id === a.targetId) helpers.add(`${p.name} ${a.kind === 'build' ? 'built' : 'carried'} for ${q.name}`);
  }
  if (w.tick % DAY === 0) { households.push(w.households.length); pop.push(w.persons.length); }
  if (w.tick % every) continue;
  for (const p of w.persons) {
    const s = stageOf(w, p);
    if (stage.get(p.id) === 'youth' && s === 'adult') { comesOfAge++; note(p.id, `turned sixteen in a household of ${w.households.find((h) => h.id === p.hhId)?.members.length}; ${parentsAtHome(w, p).length ? 'a parent keeps it' : 'no parent keeps it'}`); }
    stage.set(p.id, s);
    samples++;
    for (const id of parentsLeft(w, p)) {
      const wh = p.whereabouts[id], days = (w.tick - (wh?.tick ?? 0)) / DAY;
      add(apart, knowsDeath(p, id) ? 'knows they died' : days < 0.5 ? 'seen or heard of within half a day' : days < 1.5 ? 'within a day and a half' : 'longer ago');
    }
    if (!parentsAtHome(w, p).length) continue;
    atHome++;
    if (!grown.has(p.id)) note(p.id, `is ${Math.floor(ageYears(w, p))} and lives in a parent's household`);
    grown.add(p.id);
    const ws = leavingWishes(w, p);
    if (!ws.length) { add(gates, 'nothing moves them'); continue; }
    wished.add(p.id);
    wishing++;
    firstWish[p.id] ??= w.tick;
    for (const x of ws) add(wishes, x.reason);
    const r = p.leavingHome;
    if (r && !['considering', 'agreed'].includes(r.phase)) { add(gates, `phase ${r.phase}`); continue; }
    if (r && w.tick - r.since < LEAVING_PONDER) { add(gates, 'has not thought it over for a day'); continue; }
    const why = stayingReason(w, p);
    if (!why) {
      ready++;
      // looking as an observer writes nothing: was the step on offer, and what outranked it?
      const ctx = generateOptions(w, p, true, true), best = rankOptions(ctx)[0], step = ctx.options.find((o) => o.kind === 'leave_home');
      add(moment, !step ? generic(ctx.blocked.find((b) => b.kind === 'leave_home')?.blocked ?? 'pressing need, or hungry or thirsty') : best?.kind === 'leave_home' ? 'on offer and first' : `on offer ${step.util.toFixed(0)}, behind ${best?.kind} ${best?.util.toFixed(0)}`);
    }
    add(gates, why ? generic(why) : 'free to say it; waiting for the moment');
  }
}
const visits = w.persons.reduce((n, p) => n + (p.leavingHome?.visits ?? 0), 0);
const saved = serializeWorld(w, 6), back = deserializeWorld(saved);
console.log(JSON.stringify({
  seed, days, arm: arm || 'control', rules: w.settings.rulesVersion, population: pop.at(-1), deaths: w.deceased.length, households: households.at(-1), comesOfAge,
  grownInParentsHome: grown.size, wished: wished.size, considered: considered.size, saidAloud: told.size, settled: settled.size, ended, visits, parentsLeftLastSeen: apart, helpers: [...helpers],
  samples: { every, people: samples, grownInParentsHome: atHome, wishing, ready }, wishes, gates, whenFreeToSayIt: moment,
  conservation: conservationReport(w).ok, reloads: serializeWorld(back, 6) === saved, hash: hashWorld(w), saveBytes: saved.length,
}, null, 1));
console.log(log.join('\n'));
