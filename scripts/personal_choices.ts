// One arm per process. Never overwrite an existing trajectory.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { serializeWorld } from '../src/app/save';
import { DAY } from '../src/sim/constants';
import { createWorld } from '../src/sim/factory';
import { currentWorldSettings } from '../src/sim/profiles';
import { conservationReport } from '../src/sim/economy';
import { stepWorld } from '../src/sim/world';
import { parseIntervention } from './lab/lab';
import { traceChoices } from './lab/choice_trace';

const [arm,out] = process.argv.slice(-2);
if (!['on','off'].includes(arm)) throw Error('Expected on or off and output directory');
const seed = 'personal-choice-01';
const write = (file:string, data:string) => writeFileSync(join(out,arm+'-'+file),data,{flag:'wx'});
write('seed.txt',seed);
const restore = arm === 'off' ? parseIntervention('rich-no-378').install!() : undefined;
const w = createWorld(currentWorldSettings('large',seed,{immigration:true, harsh:false}));
const initial = createHash('sha256').update(serializeWorld(w,6)).digest('hex');
const capture = (file:string) => write(file,serializeWorld(w,6));
const trace = traceChoices(w,capture);
console.log(arm,initial,w.persons.length);
while (w.tick < 30 * DAY) {
  stepWorld(w);
  trace.sample();
  if (!(w.tick % DAY)) {
    console.log(arm,w.tick / DAY,w.persons.filter(p=>p.alive).length);
    if (!(w.tick % (10 * DAY))) capture(w.tick / DAY + '.save.json');
  }
}
const {examples,...summary} = trace.result();
write('moments.json',JSON.stringify(examples,null,2));
write('report.json',JSON.stringify({seed,initial,tick:w.tick,balanced:conservationReport(w).ok,...summary},null,2));
restore?.();
