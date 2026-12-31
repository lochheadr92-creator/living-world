# Historical diagnostics from rules 323 and 358

These files preserve the investigations behind the [cart baseline](../../CART_BASELINE_RESULTS_323.md), [gathering comparison](../../GATHERING_KNOWLEDGE_324_RESULTS.md), and the rules 361 and 362 entries in the [rules log](../../RULES_LOG.md). The scripts retain the imports and assumptions of their original checkouts. Current-rules compatibility has not been tested.

## Finding the evidence

Paths below start at the local Living World project folder, one level above worktrees. Raw runs, logs and saved worlds stay local.

| Investigation | Base commit | Observer or source | Local evidence |
|---|---|---|---|
| Cart lifecycle, rules 323 | 509cc98348c8d3a2c54164f7f05abd83b6b4f87c | [Method](../../CART_BASELINE_METHOD_323.md) and [observer](../../../scripts/cart_lifecycle_baseline.ts) | labs/research-20261231/cart-baseline-323/out_323 |
| Gathering attendance, rules 323 arm only | 509cc98348c8d3a2c54164f7f05abd83b6b4f87c | scripts/gathering_presence_observe.ts as recorded at 75cddc6b | labs/research-20261231/cart-baseline-323/out_gather_323 |
| Cedar access and River food, rules 358 | 9dee14f6d017b7c6eeb7e4ed1fe54a7522606a78 | [12 collapse scripts](collapse-diag/scripts/) | labs/plan-20261222/collapse and labs/plan-20261222/reports/collapse.md |
| Travel, workshop stock and carts, rules 358 | 9dee14f6d017b7c6eeb7e4ed1fe54a7522606a78 | [12 trip scripts](trips-diag/scripts/) | labs/plan-20261222/trips and labs/plan-20261222/reports/trips-and-carts.md |

The rules 323 runs cover forest, meadow and river for 45 days. Each pair of observers recorded the same final world hash at tick 108000. The six process logs sit beside the two output directories.

## Restoring a historical investigation

Use a separate checkout of the listed base. Copy the archived scripts into its scripts directory, preserving their names. For rules 323 use the observers from the local archive. The later gathering observer requires a module absent at 323. Some readers use old absolute paths. In a working copy of the reader, map the former lw_labs root to the current project labs folder. Write any new outputs separately. The optional full-water mode in collapse_probe.ts changes the run.

The local folder labs/research-20261231 holds manifest.json and originals.zip. The manifest records the original paths, commits, byte counts and SHA-256 digests. The ZIP preserves original line endings, four reports, the staged historical mapping input and the complete research files from the retired checkouts. Git may normalise source line endings. The map input came from d816e0476d5980f0b0cef60a3040c7a9d7c6bbc5 at scripts/lib/domains.ts for an analysis of 801afdce. Its original runner remains at scratch/map-20261219/run_all.ps1.

The original ZIP SHA-256 is 0b5768a3578b0025e3d8076482c76fb8d2187ddda09ea35c840d5e39848fadab.
