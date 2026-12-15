# Audio assets and zoom-responsive soundscape

## Purpose

The village soundscape uses licensed field recordings rather than synthesised filtered noise. The two audio groups respond continuously to camera zoom:

- **Zoomed out:** nature is prominent; settlement voices recede.
- **Zoomed in:** indistinct village conversation becomes prominent; a quieter natural bed remains.
- **Intermediate zoom:** both groups are audible and crossfade smoothly.

The mix is presentation-only. It reads world daylight, rain and camera zoom; it does not write to simulation state, consume seeded random draws, or affect save/replay behaviour.

## Included game assets

The original files are 42-second seamless-loop excerpts, MP3, stereo, 44.1 kHz, 112 kbit/s. Each excerpt is loudness-normalised to approximately -23 LUFS with a -2 dBTP ceiling and uses a three-second equal-power tail-to-head crossfade to reduce loop-boundary discontinuity.

| Game file | Source recording | Source excerpt |
|---|---|---:|
| `nature-forest.mp3` | AMBSubn — Ambience, Forest Crickets, Birds, Connecticut 02 | 0–45 s |
| `nature-meadow.mp3` | AMBSwmp — Meadow Pipits calling, insects humming, wind through grass | 18–63 s |
| `village-murmur-distant.mp3` | CRWDWalla - Dense Immersive Group of Adults, Exterior, Spanish, filtered to a far-off indistinct murmur (160-780 Hz, with short echoes) | 8-53 s |
| `farm-cow.mp3` | Cow moo, variety of versions, barn ambience 01 (Animal Farm, GDC 2016) | 2-40 s |
| `farm-hens.mp3` | Village quiet chicken hen symphony early the morning 140306 01 (Faunethic Philippines, GDC 2017) | 20-58 s |
| `farm-rooster.mp3` | Amb_Countryside_Day_Rooster_Birds (Countryside - Nature & Field, GDC 2018) | 20-58 s |
| `farm-pasture.mp3` | Amb_Countryside_Evening_Birds_Cow_Rooster_Tractor_Far_LP01 (GDC 2018) | 10-48 s |
| `farm-goat.mp3` | goat_call_03 (Animal Sounds, GDC 2018), four calls at different pitch over silence | whole file |
| `village-hamlet.mp3` | Village quiet children voices hen chicken and light traffic away 120202 01 (Faunethic Indonesia, GDC 2017), filtered 140-2400 Hz with short echoes | 30-68 s |
| `village-market.mp3` | CHIL Market Village calm with voices light activity with sand ground footsteps (GDC 2018), filtered 160-1100 Hz with short echoes | 10-48 s |

The crowd (walla) recordings used earlier were removed: they sounded like a pub or a city, not a small village. They are in git history (commit d1e9d987 and earlier) and the original WAVs are still in the source folder.

## Runtime behaviour

- Audio is created only after the listener enables sound and a user gesture has occurred, respecting browser autoplay restrictions.
- Samples are fetched from the app's `BASE_URL/audio/` path and decoded by Web Audio.
- All sample sources loop. The nature pair crossfades with simulated daylight (forest at night, meadow by day).
- The settlement layer is three quiet distant-voice recordings (murmur, hamlet, market) that drift in and out of each other. They play only for two or more awake people on screen and grow with their number.
- Farm animal beds belong to the animals on screen (world.animals, sheep counted with goats): chickens bring hens and a rooster, cows bring the cow and pasture beds, goats and sheep bring goat calls. They are daytime sounds, fade in heavy rain, and need a close enough zoom. Pigs have no recording yet.
- Zoom mix uses a smoothstep curve from zoom 0.65 to 2.4, clamped to the camera's supported range. At maximum zoom-out the nature layer is strongest; at close zoom the settlement layer is strongest.
- No procedural noise, oscillators, or narrow-band chirp synthesis remains in this soundscape. If an asset fails to load, that sample is silent rather than replaced by static.
- Hearth, water and work one-shots are intentionally not synthesised in this increment; they need suitable real recordings before being added.

The distant murmur is the exterior crowd recording filtered down to its low voice body with short echoes, so it reads as far-off mumbling rather than a pub or street. It plays only when two or more awake people are on screen. The sheet of 348 Sonniss GDC 2026 tracks has no farm animals, woodwork, cart or footstep recordings, so those are not in the game; church bells were removed.

## Source and licence

Source bundle: [Sonniss GDC 2026 Game Audio Bundle](https://gdc.sonniss.com/)
Official licence: [Sonniss GDC Bundle Licence](https://sonniss.com/gdc-bundle-license/)
Track list: [GDC bundle track list](https://docs.google.com/spreadsheets/d/1MkoGwA6FfgNXhye9wLnY0gNLvjEp4H2iYXM1YxMI6Qs/edit?usp=sharing)

The Sonniss GDC Bundle licence v2.0 (effective 27 August 2026) grants worldwide, non-exclusive, royalty-free use in personal and commercial projects, including games and interactive projects, without attribution. It prohibits redistributing or supplying the sound files as standalone sound effects, selling them as-is, and using them for AI/ML training. The official licence page is authoritative if terms change.

Original archive parts and WAV source files are retained outside the repository in:

`%USERPROFILE%\Downloads\Living-World-Audio-Sources\Sonniss-GDC-2026\`

Only the processed game assets are in the repository. Do not package the original WAVs or archive ZIPs for distribution.

## Asset integrity

| Game file | Bytes | SHA-256 |
|---|---:|---|
| `nature-forest.mp3` | 588843 | `741552EAAD63BC6CCFD951F45C5938619B43CA585BC2DC92F90C78EB601F62CF` |
| `nature-meadow.mp3` | 588843 | `E50F22F440BCF71AA1E07876A1EEEB5302BBEAC1A920BF777C85DAB199E93A0B` |
| `village-murmur-distant.mp3` | 504729 | `57B0A7CDF4D23A078A5CA06882E661EC88A3B5CE5D0653ADA141715513B9B38B` |
| `farm-cow.mp3` | 420719 | `9DD9190E175C7B1350FF7E2F2F69E4FB05465165B4A136EC1334D46FBD473111` |
| `farm-hens.mp3` | 420719 | `FAB1C1E6B57B7D06A56A9602AB2154DB3110055972D7C2A82688B0EC2DEB6874` |
| `farm-rooster.mp3` | 420719 | `F59677526CDD8C30246C7AE049DF2189310F6EE5384BD140E3A1D3A81247A493` |
| `farm-pasture.mp3` | 420719 | `E50B07CB2DF68A9C4307A253205B9FE60888891A37A7717B3173878D88AD3032` |
| `farm-goat.mp3` | 458649 | `11D2A8D2370EE7A24C78264ED3110CE8BE3C42C5FFC52E6CCB7F2F55D3036D87` |
| `village-hamlet.mp3` | 422914 | `B491AE6EB1D1202C912D7B131A4F61AC0D71BB4CB0EF1B1E4A0647BC09735258` |
| `village-market.mp3` | 422914 | `2DF6C9D80152C0DD4C7D85047FC34F95387F9B716F044D46F130E0B06160C3AE` |

These files were decoded for inspection after encoding; all are 42 seconds, 44.1 kHz stereo, with no decoded samples at or above full scale. Automated format and integrity checks do not replace listening tests on desktop and Android hardware.

## Follow-up work (not part of the current audio increment)

The zoom-responsive village soundscape is committed, but it should be treated as a first pass rather than finished audio polish. Revisit the mix in a later pass, including perceived loudness and balance across zoom levels, the transition between nature and village ambience, and listening checks on desktop and Android hardware. Hearth, water and work one-shots remain out of scope until suitable recordings are selected.

A separate future presentation/UI increment is proposed: add small ambient wildlife to the visible world, such as squirrels, birds and rabbits. These are intended as visual atmosphere only, not inhabitants or simulation actors: they should not be addressable by the simulation engine, affect world state, consume simulation resources or imply gameplay interactions. This is now implemented as visual-only ambient life; see docs/AMBIENT_LIFE.md.
