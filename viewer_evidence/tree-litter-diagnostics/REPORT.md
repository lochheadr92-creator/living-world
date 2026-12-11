# Tree litter rendering investigation

Date: 2026-12-11

## Finding

The dominant per-tree cost is submitting the cached leaf-litter sprite to Canvas with `drawImage`. Sprite generation is not repeated per tree: the diagnostic run used 36 cached litter variants. Seasonal appearance lookup and sprite lookup are smaller costs.

Warm-cache component isolation (Headless Chrome 158, 1440x900, DPR 1; 10 timed samples after 4 warmups; CPU submission, not GPU completion):

| Source count | Visible trees | Trees with litter | Appearance lookup | Sprite lookup | One drawImage | Production drawTreeLitter |
|---:|---:|---:|---:|---:|---:|---:|
| 1,000 | 1,000 | 1,000 | 0.0 ms | 0.1 ms | 0.5 ms | 0.7 ms |
| 10,000 | 9,065 | 9,065 | 0.2 ms | 1.2 ms | 3.3 ms | 6.5 ms |
| 50,000 | 12,727 | 12,727 | 0.3 ms | 1.7 ms | 5.1 ms | 8.0 ms |

The production litter method includes the seasonal cache lookup, coordinate/scale work, alpha adjustment, sprite lookup and image submission. The separate drawImage-only measurement shows why the per-tree submission is the largest component.

## Renderer change

The renderer previously added a second sortable drawable for each litter-bearing tree. Litter is now drawn immediately before its own tree inside the existing source drawable. This preserves the old depth position and occlusion relationship while halving the source/litter drawable count in a forest-only scene.

A paired comparison verified identical draw order for every item. The latest medians were noisy and showed no consistent frame-time improvement: at 10,000 sources both paths measured 71.5 ms; at 50,000 sources the old path measured 102.3 ms and the inline path 102.5 ms. The change therefore earns its keep as a reduction in list size and per-frame sorting work, not as a demonstrated frame-time win.

## Why spatial chunking was not added

Litter must remain interleaved with the tree and other depth-sorted objects. A global or broad spatial chunk pass would let foreground litter be incorrectly covered by distant objects, or allow litter to cover objects that should be in front. Correct chunking would need depth/occlusion-aware grouping and invalidation, adding complexity without evidence that it would materially improve the measured renderer.

## Limits

These are synthetic one-species forests and headless Canvas CPU-submission timings. They are not GPU completion measurements or normal gameplay frame-time claims. Browser p95 spikes were substantial, so medians and isolated component timings are more useful than treating individual tail samples as stable.

## Verification

- `npm run typecheck`: passed.
- Targeted renderer/seasonal/cache tests: 42 passed across 6 files.
- `npm run test:quick`: 459 files, 4,052 tests passed.
- `git diff --check`: passed; only line-ending conversion warnings.
