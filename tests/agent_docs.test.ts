// AGENTS.md is read at the start of every agent session. On 20 November 2026 it was 187 KB of per-version checkpoints and CLAUDE.md
// was a second, drifting copy. The checkpoints live in docs/RULES_LOG.md; these checks keep the two instruction files from growing back.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const text = (file: string): string => readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
const AGENTS_BUDGET_BYTES = 32_000;

describe('agent instruction files', () => {
  it('AGENTS.md stays inside its size budget', () => {
    expect(Buffer.byteLength(text('AGENTS.md'), 'utf8')).toBeLessThan(AGENTS_BUDGET_BYTES);
  });

  it('AGENTS.md holds no per-version checkpoint paragraph (those go in docs/RULES_LOG.md)', () => {
    expect(text('AGENTS.md')).not.toMatch(/^\*\*[^*\n]*\bcheckpoint\b[^*\n]*\(\d+ \w+ 20\d\d\)/im);
  });

  it('CLAUDE.md is a pointer to AGENTS.md and nothing else', () => {
    const claude = text('CLAUDE.md');
    expect(claude).toContain('@AGENTS.md');
    expect(Buffer.byteLength(claude, 'utf8')).toBeLessThan(600);
  });

  it('AGENTS.md gives the work list first, in batches, as the list itself does', () => {
    const start = text('AGENTS.md').split('\n## Start here: the work list\n')[1]?.split('\n## ')[0] ?? '';
    expect(start).toContain('knowledge/living-world/2026-12-23-full-works-list');
    expect(start).toContain('first batch');
    expect(start).not.toMatch(/one at a time/i);
  });

  it('AGENTS.md says where working folders go and when they are removed', () => {
    const rule = text('AGENTS.md').split('\n## Where working folders go, and when they are removed\n')[1]?.split('\n## ')[0] ?? '';
    expect(rule).toContain('C:\\dev\\Claude Experiment\\');
    expect(rule).toContain('git worktree remove');
    expect(rule).toMatch(/never `--force`/);
  });

  it('HANDOFF.md opens by pointing to the present state, not with an old stop note', () => {
    const top = text('HANDOFF.md').split('\n# History')[0];
    expect(top.length).toBeLessThan(1500);
    expect(top).toContain('AGENTS.md');
    expect(top).not.toMatch(/uncommitted\. It was|PID/);
  });

  it('the instruction files speak of Ryan, never of an owner apart from him', () => {
    for (const file of ['AGENTS.md', 'WORKFLOW.md', 'PRODUCT_VISION.md', 'docs/DEVELOPMENT_POLICY.md'])
      expect(text(file).match(/^.*\b(?:the|an?|one|explicit) owner\b.*$|^.*\bOwner (?:decision|workflow)\b.*$|^.*\bowner (?:decision|instruction|policy)\b.*$/gm) ?? [], file).toEqual([]);
  });

  it('the rules log exists and takes new entries under its first heading', () => {
    expect(text('docs/RULES_LOG.md')).toContain('\n## Checkpoints (newest first)\n');
  });
});
