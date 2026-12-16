# Ambient life: frame cost, captures and the simulation check, 16 December 2026

Made with `node scripts/browser/ambient_life_check.mjs http://127.0.0.1:5273/ viewer_evidence/ambient-life-20261216 <label> [mode]`. Each folder holds the JPEG captures and `results.json` (every sample, the conditions of each moment, what was drawn in each capture).

## Runs

| Folder | Build | Notes |
|---|---|---|
| `before` | `c0562c0e` as found (ambient life of 16 December, 04:34 to 05:05), before any edit | the baseline |
| `after` | the upgrade before the last placement change (ground birds and rabbits near buildings) | water rings were not yet switched by the toggle |
| `after-weather` | same build, weather moments only | broken cloud was not found in its search window, rain was |
| `final` | the code as left in the working tree | all numbers below are from here unless marked "before" |

Only `before`, `final` and this report are committed. `after` and `after-weather` were superseded by `final` and stay out of the repository.

## Environment

TheWeapon: Intel Core Ultra 9 285K (24 threads), NVIDIA RTX 5080, Windows 11, Node 24.19.0. Headless Chrome 159 started by `scripts/browser/cdp.mjs` (new headless mode, 1440 x 900, device pixel ratio 1), the page from the Vite dev server on 127.0.0.1:5273. Ordinary world (80 x 80, `normal` profile, immigration off), seed `ambient-check`. At the midday moment (tick 7680) the camp has 28 people, 2 huts, 10 lean-tos, a fire, a well and a chicken cage, and it keeps growing through the later moments (9 huts, 3 cellars and a timber yard by tick 21377). The page UI is hidden for captures. The camera is over the camp unless the view is named.

Frame cost is the renderer's own `lastFrameMs`: CPU submission time for one frame, not GPU completion. Each figure is the mean of two medians of 2-second windows (first 3 frames dropped), with the ambient presentation switched on and off in the page by turns (on, off, on, off). A window holds 260 to 360 frames at close and shore zoom, 120 to 150 at normal zoom and only 26 to 28 at far zoom, so the far figures are the least steady. In `before`, "off" removes the wildlife, the old camp fireflies, ground detail and rock moss. In `final` it removes the wildlife, fireflies, ground detail, rock moss, mist, cloud shadows and water rings. Tree canopies and leaf particles are not switched in either build. "Paused" is the cost of drawing one fixed state. "Playing" is speed 1, which adds the wildlife clock and particles.

## Frame cost (ms)

| Moment | View (zoom) | before on | before off | final on | final off |
|---|---|---:|---:|---:|---:|
| midday, clear, paused | close (2.3) | 4.35 | 4.60 | 4.45 | 4.70 |
| | normal (1.3) | 10.90 | 10.80 | 11.00 | 10.90 |
| | far (0.55) | 62.50 | 62.20 | 62.05 | 62.65 |
| midday, playing | close | 4.45 | 4.35 | 4.45 | 4.35 |
| | normal | 11.00 | 10.85 | 11.05 | 11.00 |
| | far | 62.65 | 62.25 | 63.10 | 62.80 |
| night, cloudy, paused | close | 4.40 | 4.40 | 4.50 | 4.55 |
| | normal | 11.00 | 10.95 | 11.20 | 11.00 |
| | far | 61.25 | 60.95 | 61.95 | 61.40 |
| night, playing | close | 4.95 | 4.80 | 5.00 | 4.85 |
| | normal | 11.80 | 11.60 | 11.85 | 11.65 |
| | far | 62.95 | 61.75 | 62.55 | 62.05 |

Weather moments, `final` only (the build before had no rings, mist or cloud shadows to switch), paused:

| Moment | close | normal | far | shore (1.9) |
|---|---|---|---|---|
| broken cloud by day (cloud 0.55, tick 11987) | 4.40 / 4.40 | 10.90 / 10.75 | 62.65 / 61.75 | 4.10 / 3.85 |
| rain (0.7, tick 14327) | 4.40 / 4.75 | 11.25 / 11.05 | 64.40 / 64.45 | 4.35 / 4.25 |
| misty winter dawn (temp -0.9, tick 21377) | 4.40 / 4.40 | 11.20 / 11.10 | 61.75 / 61.55 | 4.30 / 4.20 |

(on / off)

What this shows, and what it does not:
- In `final`, turning the ambient presentation on moves the frame by -0.35 to +0.25 ms at close, normal and shore zoom, and by -0.6 to +0.9 ms at far zoom. Two windows of the same setting differ by up to 0.4 ms at the nearer zooms and up to 2.0 ms at far zoom (2.3 ms in `before`). Every on/off difference sits inside that noise, and some pairs come out cheaper with it on.
- At far zoom no creatures are drawn, and the frame costs 61 to 64.5 ms in this headless browser with the toggle on or off, before and after. What makes that frame slow was not profiled. It predates this work.
- With everything on, `final` costs 0 to 0.2 ms more than `before` at close and normal zoom. The ambient-off frames moved by 0 to 0.15 ms between the two runs as well, so part of that is drift between runs.
- Not measured: a real windowed Chrome with GPU canvas, any Android device, GPU time.

## Pan, memory and how much is held

A 10-second pan across the map at zoom 1.6, ambient on, paused:

| | median | p95 | max | creatures held, peak / after | JS heap before / after pan |
|---|---:|---:|---:|---|---|
| before | 3.2 ms | 7.4 ms | 15.7 ms | 129 / 89 | 56.5 / 60.5 MB |
| final | 3.3 ms | 7.4 ms | 16.6 ms | 176 / 116 | 47.4 / 59.3 MB |

More creatures are held per block now (fireflies and bees belong to the block whether or not they are out). Blocks still drop when they leave the view. The heap readings are single snapshots taken without forcing garbage collection, so they swing with its timing (the uncommitted `after` run went 71.5 to 51.5 MB over the same pan). They show no consistent growth across the three runs, but this is not a leak test.

## Simulation check

A world stepped one tick at a time and drawn after every tick (the whole renderer, ambient life included, camera over the camp at zoom 1.9) against the same world stepped with no renderer:

| Seed | Ticks | Hash drawn / plain | Save | After save, load and more ticks | Save |
|---|---|---|---|---|---|
| `ambient-isolation` | 600, then 300 | b35da1c6 / b35da1c6 | identical (1,853,563 chars) | 0e2579c3 / 0e2579c3 | identical |
| `ambient-isolation-b` | 400, then 200 | 583090bb / 583090bb | identical (1,739,248 chars) | e6c97e24 / e6c97e24 | identical |

The `before` build gave the same four hashes, so nothing in this upgrade moved the simulation. Up to 74 creatures were drawn in one frame during the check (birds, rabbits, squirrels, frogs, dragonflies, midges, bees). Revisit: the same seed at the same tick gives the same arrangement (89 creatures), another seed a different one.

## Captures (`final`)

| Capture | Shows |
|---|---|
| `midday-camp-close`, `midday-camp-normal`, `midday-camp-far` | birds by the lean-tos and in the trees, rabbits on quieter grass, no creatures at far zoom |
| `midday-wood`, `midday-home` | birds sitting on canopies and roofs (hidden behind them in `before`), squirrels, mushrooms, fallen branches |
| `midday-shore` | frogs at the water's edge, calm-water rings |
| `dusk-*`, `night-*` | fireflies near the water and the wood, drawn after the night tint, with hut windows and the fire as before |
| `dawn-*` | before sunrise (light 0.31): a thin mist on the water, the last fireflies by the water, birds back out (this was not a misty morning, see the next row) |
| `misty-dawn-*` | a calm winter dawn with mist lying on the lake |
| `cloudy-day-*` | cloud shadows drifting over the land and the roofs. The moment is early morning, so the last of the dawn mist shows too |
| `rain-*` | raindrop rings across the lake |

A contact sheet of six crops (before and after the perch fix, a bold ground bird, fireflies, rain rings, mist) went to Ryan in the chat on 16 December 2026. It is not in the repo.
