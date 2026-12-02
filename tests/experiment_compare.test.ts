import { afterAll, beforeAll, expect, it } from 'vitest';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';

const root = mkdtempSync(join(tmpdir(), 'lw-experiment-comparison-'));
let entry = ['node_modules/vite-node/dist/cli.mjs', 'scripts/experiment_compare.ts', '--'];

beforeAll(() => {
  // Match the lab runner. Bundle once where available, otherwise use the project's TS entrypoint.
  const esbuild = 'node_modules/esbuild/bin/esbuild';
  if (existsSync(esbuild)) {
    const bundle = join(root, 'runner.mjs');
    const build = spawnSync(process.execPath, [esbuild, 'scripts/experiment_compare.ts', '--bundle',
      '--platform=node', '--format=esm', '--outfile=' + bundle], { encoding: 'utf8' });
    expect(build.status, build.stderr).toBe(0);
    entry = [bundle];
  }
});
afterAll(() => rmSync(root, { recursive: true, force: true }));

function run(...args: string[]) {
  return spawnSync(process.execPath, [...entry, '--seeds', 'comparison-check', '--ticks', '6', ...args], { encoding: 'utf8' });
}

it('rejects an invalid later pair before creating any output', () => {
  const input = join(root, 'specialists.json'), out = join(root, 'invalid-output');
  writeFileSync(input, JSON.stringify({ initial: { expertise: 'specialist', specialistCount: 18 } }));
  const r = run('--config', input, '--populations', '20,10', '--out', out);
  expect(r.status).toBe(1);
  expect(r.stderr).toMatch(/specialist/i);
  expect(existsSync(out)).toBe(false);
});

it('writes raw matched endpoints and differences, retaining an existing evidence file on retry', () => {
  const input = join(root, 'custom.json'), out = join(root, 'results');
  writeFileSync(input, JSON.stringify({ initial: { population: 10 }, runtime: { hungerDecay: 0 }, observation: { individuals: false } }));
  const args = ['--config', input, '--out', out];
  const first = run(...args);
  expect(first.status, first.stderr).toBe(0);
  const path = join(out, readdirSync(out)[0]), before = readFileSync(path, 'utf8');
  const rows = JSON.parse(before).arms;
  expect(rows.map((r: { arm: string }) => r.arm)).toEqual(['ordinary', 'custom']);
  expect(rows[1].report.effectiveConfiguration.runtime.hungerDecay).toBe(0);
  expect(rows[1].report.durationTicks).toBe(6);
  expect(rows[1].report.individuals).toBeUndefined();
  expect(rows[1].pairedDifference.productUnitsOutput).toBe(rows[1].metrics.productUnitsOutput - rows[0].metrics.productUnitsOutput);
  expect(run(...args).status).toBe(1);
  expect(readFileSync(path, 'utf8')).toBe(before);
});
