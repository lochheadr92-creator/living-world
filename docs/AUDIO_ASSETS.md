# Audio assets and zoom-responsive soundscape

## Purpose

The village soundscape uses licensed field recordings rather than synthesised filtered noise. The two audio groups respond continuously to camera zoom:

- **Zoomed out:** nature is prominent; settlement voices recede.
- **Zoomed in:** indistinct village conversation becomes prominent; a quieter natural bed remains.
- **Intermediate zoom:** both groups are audible and crossfade smoothly.

The mix is presentation-only. It reads world daylight, rain and camera zoom; it does not write to simulation state, consume seeded random draws, or affect save/replay behaviour.

## Included game assets

The four original files are 42-second seamless-loop excerpts, MP3, stereo, 44.1 kHz, 112 kbit/s. Each excerpt is loudness-normalised to approximately -23 LUFS with a -2 dBTP ceiling and uses a three-second equal-power tail-to-head crossfade to reduce loop-boundary discontinuity.

| Game file | Source recording | Source excerpt |
|---|---|---:|
| `nature-forest.mp3` | AMBSubn — Ambience, Forest Crickets, Birds, Connecticut 02 | 0–45 s |
| `nature-meadow.mp3` | AMBSwmp — Meadow Pipits calling, insects humming, wind through grass | 18–63 s |
| `village-walla-exterior.mp3` | CRWDWalla — Dense immersive group of adults, exterior, Spanish walla | 8–53 s |
| `village-walla-terrace.mp3` | CRWDWalla — Dinner party crowd in terrace, Spanish/Catalan/Menorcan walla | 12–57 s |
| `village-rural-distant.mp3` | Church Bells, Far Distance, Rural Soundscape Distant, Hills Ridge, Spring 02 | 20-65 s |

The terrace source is a 7.1.2 recording and was downmixed to stereo for browser playback. The walla recordings are background group ambience, not scripted or intelligible villager dialogue.

## Runtime behaviour

- Audio is created only after the listener enables sound and a user gesture has occurred, respecting browser autoplay restrictions.
- Samples are fetched from the app's `BASE_URL/audio/` path and decoded by Web Audio.
- All sample sources loop. The nature pair crossfades with simulated daylight (forest at night, meadow by day).
- The two crowd recordings each swell and fade on their own slow cycle (97 and 131 s) on the audio-context clock, so voices rise and fall like separate conversations. Small groups lean on the terrace recording, big groups on the dense exterior crowd (see `wallaMix`). Chatter plays only for two or more awake people on screen, grows with their number, and stays well below the nature bed. The distant rural recording rides with the nature layer by day (see `ruralGain`).
- Zoom mix uses a smoothstep curve from zoom 0.65 to 2.4, clamped to the camera's supported range. At maximum zoom-out the nature layer is strongest; at close zoom the settlement layer is strongest.
- No procedural noise, oscillators, or narrow-band chirp synthesis remains in this soundscape. If an asset fails to load, that sample is silent rather than replaced by static.
- Hearth, water and work one-shots are intentionally not synthesised in this increment; they need suitable real recordings before being added.

The distant rural recording (far hills, birds, a faint bell now and then) was added later to give the settlement a small-village feel. It is a quiet bed that comes and goes by day (about every 2.5 minutes) and is silent at night, so a bell is not heard on every loop. It needs a listening check; if it sounds wrong, remove it from `SAMPLE_URLS` and `ruralGain` in `src/audio/soundscape.ts`.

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
| `village-walla-exterior.mp3` | 588843 | `02BFA727103A7CB281FA05B12860DF74202481A5C3A208AB4FBA5C4A59286597` |
| `village-walla-terrace.mp3` | 588843 | `FD5C41E0AD68B3663D08C442CBB9F2EDAAD2C9836E27A36B33EA7E542FA3AFAB` |
| `village-rural-distant.mp3` | 588843 | `2B6A3CBE47A9234F0A27F5DE4D7D0449F4E9880699DBAC4B747AA0E2F7F82F6E` |

These files were decoded for inspection after encoding; all are 42 seconds, 44.1 kHz stereo, with no decoded samples at or above full scale. Automated format and integrity checks do not replace listening tests on desktop and Android hardware.

## Follow-up work (not part of the current audio increment)

The zoom-responsive village soundscape is committed, but it should be treated as a first pass rather than finished audio polish. Revisit the mix in a later pass, including perceived loudness and balance across zoom levels, the transition between nature and village ambience, and listening checks on desktop and Android hardware. Hearth, water and work one-shots remain out of scope until suitable recordings are selected.

A separate future presentation/UI increment is proposed: add small ambient wildlife to the visible world, such as squirrels, birds and rabbits. These are intended as visual atmosphere only, not inhabitants or simulation actors: they should not be addressable by the simulation engine, affect world state, consume simulation resources or imply gameplay interactions. This is now implemented as visual-only ambient life; see docs/AMBIENT_LIFE.md.
