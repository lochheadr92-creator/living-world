import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';

/** The checked-out revision plus a digest of dirty source files used by experimental reports. */

export function experimentRevision(): string {
  try {
    const head = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
    const changes = execFileSync('git', ['-c', 'core.safecrlf=false', 'diff', '--name-only', '-z', 'HEAD', '--', 'src', 'scripts/experiment*', 'vite.config.ts'], { encoding: 'utf8' });
    const additions = execFileSync('git', ['ls-files', '-o', '--exclude-standard', '-z', '--', 'src', 'scripts/experiment*', 'vite.config.ts'], { encoding: 'utf8' });
    const files = [...new Set((changes + additions).split('\0').filter(Boolean))].sort();
    if (!files.length)
      return head;
    const digest = createHash('sha256');
    for (const file of files) {
      digest.update(file).update('\0').update(existsSync(file) ? createHash('sha256').update(readFileSync(file)).digest('hex') : 'deleted');
    }
    return head + '+source.' + digest.digest('hex').slice(0, 16);
  }
  catch {
    return 'revision unavailable';
  }
}
