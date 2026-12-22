// Run a world and serve read only snapshots of it on this machine, for a viewer such as Unreal (see scripts/snapshot_feed/server.ts).
//
//   npx vite-node scripts/snapshot_feed.ts -- --seed meadow --profile large
//   npx vite-node scripts/snapshot_feed.ts -- --save "C:\path\to\world.json" --speed 4 --paused
//
//   --seed S       world seed (default meadow)
//   --profile P    normal | large | huge | town (default large)
//   --save FILE    start from a saved world's JSON instead of a fresh one (the text serializeWorld writes)
//   --port N       default 5281; 0 picks a free port
//   --speed X      ticks a second are 10 times X (default 1)
//   --paused       start paused; nothing moves until the speed or pause is changed by the process that runs the feed
import { readFileSync } from 'node:fs';
import { Game } from '../src/app/game';
import { deserializeWorld } from '../src/app/save';
import { currentWorldSettings } from '../src/sim/profiles';
import type { ProfileName } from '../src/sim/profiles';
import { startFeed } from './snapshot_feed/server';

const args = process.argv.slice(2).filter((a) => a !== '--');
const opt = (name: string, fallback: string): string => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 && args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : fallback;
};
const profile = opt('profile', 'large') as ProfileName;
if (!['normal', 'large', 'huge', 'town'].includes(profile)) throw new Error(`unknown profile ${profile}`);
const speed = Number(opt('speed', '1'));
const port = Number(opt('port', '5281'));
if (!Number.isFinite(speed) || speed < 0 || !Number.isInteger(port) || port < 0 || port > 65535) throw new Error('bad --speed or --port');

const game = new Game(currentWorldSettings(profile, opt('seed', 'meadow')));
const savePath = opt('save', '');
if (savePath) {
  const world = deserializeWorld(readFileSync(savePath, 'utf8'));
  game.restoreWorld(world, world.settings);
}
const feed = await startFeed({ game, port, speed, paused: args.includes('--paused') });
console.log(`snapshot feed on ${feed.url}  (GET /health /map /structures /frame /stream)  world ${game.world.W}x${game.world.H}, tick ${game.world.tick}`);
process.on('SIGINT', () => { void feed.stop().then(() => process.exit(0)); });
