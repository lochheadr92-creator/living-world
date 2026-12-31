// hashWorld of each save given, read only: npx vite-node scripts/save_hashes.ts -- a.json b.json
import { readFileSync } from 'node:fs';
import { deserializeWorld } from '../src/app/save';
import { hashWorld } from '../src/sim/world';
for (const f of process.argv.slice(2).filter((a) => a.endsWith('.json'))) { const w = deserializeWorld(readFileSync(f, 'utf8')); console.log(f.split(/[\\/]/).pop(), hashWorld(w), 'carts', w.carts.length); }
