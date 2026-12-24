// One TypeScript script and everything it imports, as one plain JavaScript file for node.
//
// Through esbuild's own interface, never by running node_modules/esbuild/bin/esbuild with node: esbuild's installer replaces that file
// with its native program on Linux and macOS, and node cannot run one. That kept GitHub's checks red from 19 December 2026.
import { existsSync } from 'node:fs';

/** Returns '' when `outfile` was built, or what went wrong. */
export async function bundleForNode(script, outfile) {
  try {
    const { buildSync } = await import('esbuild');
    buildSync({ entryPoints: [script], outfile, bundle: true, platform: 'node', format: 'esm', target: 'node22', logLevel: 'silent' });
    return existsSync(outfile) ? '' : 'no file was written';
  } catch (err) {
    return err instanceof Error ? err.message : String(err);
  }
}
