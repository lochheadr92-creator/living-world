// Check the exact six final saves, with no observer attached on continuation.
import {readFileSync} from 'node:fs';
import {deserializeWorld,serializeWorld} from '../src/app/save';
import {conservationReport} from '../src/sim/economy';
import {hashWorld,stepWorld} from '../src/sim/world';
import {DAY} from '../src/sim/constants';

const latest=process.argv.includes('--wellbeing');
for (const v of latest?[326]:[324,325]) for (const seed of ['meadow','river','forest']) {
  const root=(latest?'assessment_out/final/mood':'assessment_out/mood')+v+'-'+seed+'/';
  try {
    const w=deserializeWorld(readFileSync(root+'latest.save','utf8'));
    const d=w.tick/DAY;
    const expected=JSON.parse(readFileSync(root+d+'.json','utf8')).hash;
    const saved=hashWorld(w)===expected;
    const balance=conservationReport(w);
    const duplicate=deserializeWorld(serializeWorld(w));
    const people=w.persons.filter(p=>p.alive);
    const sensitivity=people.filter(p=>p.workmanship).map(p=>4*(.7+.6*p.traits.diligence));
    for(let i=0;i<90;i++){stepWorld(w);stepWorld(duplicate)}
    const replay=hashWorld(w)===hashWorld(duplicate);
    console.log(JSON.stringify({seed,v,d,saved,balance,replay,alive:people.length,
      diligenceRange:[Math.min(...sensitivity),Math.max(...sensitivity)]}));
    if(!saved || !balance.ok || !replay || d!==(latest?12:45))process.exitCode=1;
  } catch(e) {
    console.error(root,e);
    process.exitCode=1;
  }
}
