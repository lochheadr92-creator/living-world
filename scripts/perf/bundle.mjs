// Freeze a source tree as one Node bundle (and one for a browser) that the other scripts here compare. docs/SIMULATION_PERFORMANCE_OPTIMISATION.md
// Usage: node scripts/perf/bundle.mjs <source root> <new file without extension>    writes <file>.cjs, <file>.web.js, prints their digest
import { buildSync } from 'esbuild';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const [root, out] = process.argv.slice(2);
if (!root || !out) throw new Error('bundle.mjs <source root> <new file without extension>');
if (existsSync(out + '.cjs')) throw new Error(out + '.cjs exists: a frozen bundle is never replaced');
const sim = `export {serializeWorld,deserializeWorld} from './src/app/save';
export {stepWorld,hashWorld} from './src/sim/world';
export {createWorld} from './src/sim/factory';
export {currentWorldSettings} from './src/sim/profiles';
export {conservationReport} from './src/sim/economy';
export {setExternalController} from './src/sim/external';`;
const common = { bundle: true, target: 'es2022', logLevel: 'error', nodePaths: [resolve('node_modules')] };
buildSync({ ...common, stdin: { contents: sim + "\nexport {parseIntervention} from './scripts/lab/lab';", resolveDir: resolve(root), loader: 'ts' }, platform: 'node', format: 'cjs', outfile: out + '.cjs', define: { 'import.meta.url': '__filename' } });
buildSync({ ...common, stdin: { contents: sim, resolveDir: resolve(root), loader: 'ts' }, platform: 'browser', format: 'iife', globalName: 'Sim', outfile: out + '.web.js' });
for (const f of ['.cjs', '.web.js']) console.log(out + f, createHash('sha256').update(readFileSync(out + f)).digest('hex'));
