import { readFileSync, writeFileSync } from 'node:fs';
import { deserializeWorld, serializeWorld } from '../../src/app/save';
import { stepWorld, hashWorld } from '../../src/sim/world';
const out = process.env.REVIEW!;
const w = deserializeWorld(readFileSync(process.env.BASELINE!, 'utf8'));
for (let i = 1; i <= 1450; i++) {
  stepWorld(w);
  if (i === 200 || i === 1450) {
    const data = serializeWorld(w, 6);
    writeFileSync(out + '/' + (i === 200 ? 'day' : 'night') + '.json', data);
    const copy = deserializeWorld(data);
    for (let j = 0; j < 10; j++) stepWorld(copy);
    console.log(
      w.tick,
      w.persons.length,
      w.buildings.length,
      w.sources.filter((s) => s.type === 'tree').length,
      w.buildings.find((b) => b.type === 'fire')?.fuel,
      hashWorld(copy),
    );
  }
}
