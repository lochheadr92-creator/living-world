// Scenery Phase 1 (docs/SCENERY.md): the share of homes that would show each yard prop, read off ordinary worlds. It steps a world with
// the current rules and nothing else, and at each checkpoint day writes one row per home: the household's living members, the adults'
// mean traits, the best farm skill, whether an elder lives there, and the layout yard_props.ts would draw. The Character thresholds in
// src/render/yard_props.ts were chosen from these rows so each tell shows on roughly 15 to 35 percent of homes.
// Usage: npx vite-node scripts/scenery_yard_shares.ts -- <seed> <profile> <out.json> [days, comma separated]
import { writeFileSync } from 'node:fs';
import { createWorld } from '../src/sim/factory';
import { currentWorldSettings, type ProfileName } from '../src/sim/profiles';
import { DAY } from '../src/sim/constants';
import { stepWorld } from '../src/sim/world';
import { stageOf } from '../src/sim/people';
import { homeFacts, isYardHome, yardLayout } from '../src/render/yard_props';

const [seed = 'scenery-a', profile = 'large', out = 'yard_shares.json', dayList = '10,30'] = process.argv.slice(2).filter((a) => a !== '--');
const days = dayList.split(',').map(Number);
const w = createWorld(currentWorldSettings(profile as ProfileName, seed, { immigration: false }));
const rows: unknown[] = [];
for (const day of days) {
  while (w.tick < day * DAY) stepWorld(w);
  for (const b of w.buildings) {
    if (!isYardHome(b.type)) continue;
    const f = homeFacts(w, b);
    rows.push({
      seed, day, id: b.id, type: b.type,
      living: f.living, adults: f.adults,
      traits: f.traits, farm: f.farm, elder: f.elder, child: f.child,
      stages: f.memberIds.map((id) => { const p = w.persons.find((q) => q.id === id); return p ? stageOf(w, p) : '?'; }),
      layout: yardLayout(w, b).map((p) => `${p.tier}:${p.kind}${p.variant ? '/' + p.variant : ''}@${p.slot}`),
    });
  }
  console.log(`${seed} day ${day}: ${rows.length} rows so far`);
}
writeFileSync(out, JSON.stringify(rows, null, 1));
