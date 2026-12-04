// One matched pair per invocation. Bundle before a parallel run to freeze the measured source.
import { createHash } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { observeExperiment } from '../src/app/experiment_report';
import { DAY } from '../src/sim/constants';
import { createExperiment, type ExperimentConfig } from '../src/sim/experiment';
import { createWorld } from '../src/sim/factory';
import { currentWorldSettings } from '../src/sim/profiles';
import { RECIPE_BY_ID } from '../src/sim/recipes';
import { stepWorld } from '../src/sim/world';
import { experimentRevision } from './experiment_revision';
import { traceYardFibre } from './observers/yard_fibre';

const [seed, landscapeName, output, tickLimit] = process.argv.slice(2).filter(arg => arg !== '--');
if (!seed || !output || !['ordinary','open-plains','woodlands'].includes(landscapeName))
  throw new Error('Supply a seed, ordinary|open-plains|woodlands, and a fresh output file.');
const landscape = landscapeName as ExperimentConfig['initial']['landscape'];
const ticks = tickLimit === undefined ? 6 * DAY : Number(tickLimit);
if (!Number.isSafeInteger(ticks) || ticks < 1 || ticks > 6 * DAY) throw new Error('Invalid observation duration.');
const revision = process.env.LW_EXPERIMENT_REVISION ?? experimentRevision();
const digest = (value: unknown) => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const sum = (values: Record<string, number>) => Object.values(values).reduce((a,b) => a+b, 0);
function run(infrastructure: 'storehouse-only' | 'village') {
  const experiment = createExperiment({ initial: { landscape, infrastructure, stockpileUnits: 36, stockpileItem: 'workshop' },
    observation: { durationDays: 6, individuals: false } });
  const world = createWorld({ ...currentWorldSettings('normal',seed), population: 20, immigration: true, experiment });
  const pile = world.piles.find(p => p.note === 'Founding stockpile')!;
  const storehouses = world.buildings.filter(b => b.type === 'storehouse').map(b => [b.x,b.y,b.condition,b.hhId,b.store.items]);
  const opening = structuredClone({ terrain: digest(Array.from(world.terrain)), sources: digest(world.sources), rng: digest(world.rng),
    founders: digest(world.persons.map(p => [p.id,p.x,p.y,p.hhId,p.skills,p.traits,p.needs,p.inv])),
    storehouses, pile: {x:pile.x,y:pile.y,items:pile.items}, ledger:world.ledger.initial });
  const openingYards = world.buildings.filter(b=>b.type==='timber_yard').length;
  const outputs: Record<string,Record<string,number>> = { handcraft:{}, yard:{}, otherFacility:{} };
  const starts: {tick:number; recipe:string; held:Record<string,number | undefined>}[] = [];
  let firstWork: number | null = null, travelToYard = 0, interrupted = 0, selections = 0;
  const targetsYard = (kind:string, id:number) => kind === 'operate' && world.buildings.some(b => b.id===id && b.type==='timber_yard');
  world.hooks = {
    onProduction(event,subject,n=1,_reason,facility) {
      if (event === 'batchStarted' && facility?.type==='timber_yard')
        starts.push({tick:world.tick,recipe:subject,held:{...facility.ops!.job!.held}});
      if (event === 'batchWork' && RECIPE_BY_ID[subject]?.at==='timber_yard') firstWork ??= world.tick;
      if (event === 'output') {
        const counts = !facility ? outputs.handcraft : facility.type==='timber_yard' ? outputs.yard : outputs.otherFacility;
        counts[subject] = (counts[subject] ?? 0) + n;
      }
    },
    onActivityStart(_p,a) { if (targetsYard(a.kind,a.targetId)) selections++; },
    onActivityEnd(_p,a,outcome) { if (outcome==='interrupted' && targetsYard(a.kind,a.targetId)) interrupted++; },
  };
  const fibre = traceYardFibre(world);
  const observer = observeExperiment(world,revision);
  for (let i=0;i<ticks;i++) {
    stepWorld(world);
    observer.sample();
    fibre.sample();
    for (const p of world.persons) if (p.alive && p.activity?.phase==='travel' && targetsYard(p.activity.kind,p.activity.targetId)) travelToYard++;
  }
  const report = observer.report('requested tick budget reached');
  observer.stop();
  const yard = (counts:Record<string,number>) => sum(Object.fromEntries(Object.entries(counts).filter(([recipe])=>RECIPE_BY_ID[recipe]?.at==='timber_yard')));
  if (!report.resources.conservation.ok || Object.values(outputs).reduce((n,c)=>n+sum(c),0)!==sum(report.production.output)
      || starts.length!==yard(report.production.batchStarted) || report.durationTicks!==ticks)
    throw new Error('Measurement or conservation mismatch.');
  return {infrastructure,opening,openingYards,firstWork,starts,outputs,fibre:fibre.finish(),travelToYard,interrupted,selections,
    yardWork:yard(report.production.batchWork),yardCompleted:yard(report.production.batchCompleted),
    yardAbandoned:yard(report.production.batchAbandoned),endingYards:world.buildings.filter(b=>b.type==='timber_yard').length,report};
}
const control = run('storehouse-only'), yard = run('village');
const differences = (Object.keys(control.opening) as (keyof typeof control.opening)[])
  .filter(key=>digest(control.opening[key])!==digest(yard.opening[key]));
if (differences.length || control.openingYards !== 0 || yard.openingYards !== 1)
  throw new Error('Opening pair mismatch for '+seed+'/'+landscape+': '+differences.join(','));
writeFileSync(output,JSON.stringify({seed,landscape,ticks,revision,differences,control,yard},null,2)+'\n',{flag:'wx'});
