// Paired, deterministic smoke experiment for the profile-sensitive inhabitant. No provider or network is used.
// Both arms begin from one serialized world, use the same person, budget and window, and must replay exactly.
//
//   npx vite-node scripts/inhabit_mind.ts -- --seed meadow --person Pavel --from-day 1 --days 0.25 --out inhabit_out/mind
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { deserializeWorld, serializeWorld } from '../src/app/save';
import { renderExperience, usageAndCost } from '../src/agent/experience_report';
import type { UsageAndCost } from '../src/agent/experience_report';
import { DEFAULT_BUDGET } from '../src/agent/model';
import { mindProfile } from '../src/agent/profile';
import type { MindPreset } from '../src/agent/profile';
import { runLive, runReplay } from '../src/agent/run';
import { mindModel } from '../src/agent/stubs';
import type { Transcript } from '../src/agent/transcript';
import { DAY } from '../src/sim/constants';
import { createWorld } from '../src/sim/factory';
import { ageYears } from '../src/sim/people';
import { freshRunSettings, parseRunRules } from '../src/sim/profiles';
import { hashWorld, stepWorld } from '../src/sim/world';
import { sourcesFingerprint } from './inhabit/sources';

const args = process.argv.slice(2).filter((a) => a !== '--');
const opt = (name: string, dflt: string): string => {
  const i = args.indexOf('--' + name);
  return i >= 0 && i + 1 < args.length ? args[i + 1] : dflt;
};
const flag = (name: string): boolean => args.includes('--' + name);

function choices(t: Transcript) {
  return t.calls.filter((c) => c.choice.kind !== 'defer').map((c) => {
    const ask = t.asks[c.ask];
    const outcome = t.outcomes.find((o) => o.call === c.seq);
    const pickedKey = c.choice.kind === 'pick' ? c.choice.key : null;
    return {
      seq: c.seq,
      tick: c.tick,
      key: pickedKey ?? c.choice.kind,
      label: c.result?.label ?? (pickedKey === null ? null : ask.observation.options.find((o) => o.key === pickedKey)?.label ?? null),
      status: c.result?.status ?? null,
      reason: c.result?.reason ?? null,
      why: ask.proposal?.why ?? null,
      outcome: outcome?.outcome ?? null,
      outcomeDetail: outcome?.detail ?? null,
    };
  });
}

async function main(): Promise<void> {
  const out = opt('out', 'inhabit_out/mind');
  const seed = opt('seed', 'meadow');
  const from = Math.round(Number(opt('from-day', '1')) * DAY);
  const until = from + Math.round(Number(opt('days', '0.25')) * DAY);
  if (!Number.isSafeInteger(from) || from < 0 || !Number.isSafeInteger(until) || until <= from) throw new Error('from-day and days must define a positive, safe whole-tick window');
  const settings = freshRunSettings(parseRunRules('rich'), 'normal', seed);
  const initial = createWorld(settings);
  while (initial.tick < from) stepWorld(initial);
  const requested = opt('person', '');
  const person = requested
    ? initial.persons.find((p) => p.alive && p.name === requested)
    : initial.persons.find((p) => p.alive && ageYears(initial, p) >= 20);
  if (!person) throw new Error(`no living person ${requested ? `called ${requested}` : 'aged at least 20'} in ${seed} at tick ${from}`);
  const start = serializeWorld(initial);
  const startHash = hashWorld(initial);
  const sources = sourcesFingerprint();
  const arms = {} as Record<MindPreset, {
    startHash: string;
    endHash: string;
    replayHash: string;
    replayExact: boolean;
    calls: number;
    rejected: number;
    usage: UsageAndCost;
    choices: ReturnType<typeof choices>;
  }>;

  for (const preset of ['neighbourly', 'self-reliant'] as const) {
    const dir = join(out, preset);
    mkdirSync(dir, { recursive: true });
    const transcriptPath = join(dir, 'transcript.json');
    if (existsSync(transcriptPath) && !flag('overwrite')) throw new Error(`${transcriptPath} exists; choose another --out or pass --overwrite`);
    const live = await runLive(deserializeWorld(start), person.id, mindModel(), {
      until,
      memory: true,
      profile: mindProfile(person.name, preset),
      budget: { ...DEFAULT_BUDGET },
      sources,
    });
    writeFileSync(transcriptPath, JSON.stringify(live.transcript, null, 2));
    writeFileSync(join(dir, 'experience.txt'), renderExperience(live.transcript));
    const replay = runReplay(deserializeWorld(start), live.transcript, { sources });
    const replayHash = hashWorld(replay.world);
    const endHash = hashWorld(live.world);
    if (replayHash !== endHash) throw new Error(`${preset}: replay hash ${replayHash} does not match live ${endHash}`);
    arms[preset] = {
      startHash: live.transcript.header.startHash,
      endHash,
      replayHash,
      replayExact: true,
      calls: live.transcript.end?.calls ?? 0,
      rejected: live.transcript.end?.rejected ?? 0,
      usage: usageAndCost(live.transcript),
      choices: choices(live.transcript),
    };
    writeFileSync(join(dir, 'replay.txt'), `exact replay: OK\nlive ${endHash}\nreplay ${replayHash}\n`);
  }

  const neighbourlyKeys = arms.neighbourly.choices.map((c) => `${c.tick}:${c.key}`);
  const selfReliantKeys = arms['self-reliant'].choices.map((c) => `${c.tick}:${c.key}`);
  const choicesDiverged = JSON.stringify(neighbourlyKeys) !== JSON.stringify(selfReliantKeys);
  const comparison = {
    version: 1,
    experiment: 'deterministic profile-sensitive inhabitant smoke test',
    liveProviderCalled: false,
    seed,
    person: { id: person.id, name: person.name },
    startTick: from,
    endTick: until,
    sharedStartHashBeforeProfile: startHash,
    budget: { ...DEFAULT_BUDGET },
    choicesDiverged,
    endWorldsDiverged: arms.neighbourly.endHash !== arms['self-reliant'].endHash,
    arms,
  };
  mkdirSync(out, { recursive: true });
  writeFileSync(join(out, 'comparison.json'), JSON.stringify(comparison, null, 2));
  const lines = [
    `Paired deterministic mind run: ${person.name} (#${person.id}), ${seed}, ticks ${from}–${until}`,
    'Model: stub:mind; no live provider or API cost.',
    `Shared start before profile: ${startHash}`,
    `Choices diverged: ${choicesDiverged ? 'yes' : 'no'}; end worlds diverged: ${comparison.endWorldsDiverged ? 'yes' : 'no'}.`,
    '',
  ];
  for (const preset of ['neighbourly', 'self-reliant'] as const) {
    const arm = arms[preset];
    lines.push(`${preset}: ${arm.calls} calls, ${arm.rejected} rejected; exact replay ${arm.replayExact ? 'OK' : 'FAILED'}; end ${arm.endHash}`);
    for (const c of arm.choices) lines.push(`  t${c.tick} ${c.key} -> ${c.status ?? 'no result'}${c.outcome ? ` -> ${c.outcome}` : ''}${c.outcomeDetail ? ` (${c.outcomeDetail})` : ''}`);
  }
  lines.push('', 'This short scripted comparison demonstrates the mechanism, not a behavioural benefit or live-model quality.');
  writeFileSync(join(out, 'comparison.txt'), lines.join('\n') + '\n');
  console.log(lines.join('\n'));
}

main().catch((e) => {
  console.error(e instanceof Error ? e.stack ?? e.message : String(e));
  process.exitCode = 1;
});
