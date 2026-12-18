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
| `work-chop.mp3` | Wood_Impact_Wood_Sawdust_5 (Rocks and Stones, GDC 2018) and Woodshed rock and wood impacts (Rocks Momentum, GDC 2016): single hits arranged in chopping bursts with pauses | single hits |
| `work-hammer.mp3` | Door, Wood, Exterior POV, Hit, Pound (Household, GDC 2018) and the wood impacts above, raised in pitch: hits arranged as hammering bursts | single hits |
| `work-stone.mp3` | Work, Hammer, Wall, Concrete Block, Sledgehammers (Half & Half Sound FX Pack 2, GDC 2018) | 10-42 s |
| `work-smith.mp3` | MEDIEVAL, Smithy - 08 anvil hits arranged in runs, over Smithy - 24 bellows and fire (GDC 2017) | hits; bellows 20-52 s |
| `work-dig.mp3` | impact gritty dirt dig shovel 02 (GDC 2019): hits arranged as digging with pauses | single hits |
| `fire-crackle.mp3` | sm-fire-firewood-small-03 (GDC 2018) | 1.5-17.5 s |
| `fire-circle.mp3` | Mongolia, Exterior, Atmosphere, Camp, Fire, Chatting, Quiet (GDC 2016) | 8-40 s |
| `children-courtyard.mp3` | AMB_EXT_ApartmentCourtyard_ChildrenPlaying (GDC 2016), 150-5000 Hz, compressed | 64-102 s |
| `children-park.mp3` | EXT_AMBIENCE_Children Playing in Park_2 (GDC 2017), 150-5000 Hz, compressed | 55-93 s |
| `children-garden.mp3` | Park Residential, Birds, Children Playing, Wind (front three channels, GDC 2019), 150-5000 Hz, compressed | 96-134 s |

The crowd (walla) recordings used earlier were removed: they sounded like a pub or a city, not a small village. They are in git history (commit d1e9d987 and earlier) and the original WAVs are still in the source folder.

## Runtime behaviour

- Audio is created only after the listener enables sound and a user gesture has occurred, respecting browser autoplay restrictions.
- Samples are fetched from the app's `BASE_URL/audio/` path and decoded by Web Audio.
- All sample sources loop. The nature pair crossfades with simulated daylight (forest at night, meadow by day).
- The settlement layer is three quiet distant-voice recordings (murmur, hamlet, market) that drift in and out of each other. They play only for two or more awake people on screen and grow with their number.
- Farm animal beds belong to the animals on screen (world.animals, sheep counted with goats): chickens bring hens and a rooster, cows bring the cow and pasture beds, goats and sheep bring goat calls. They are daytime sounds, fade in heavy rain, and need a close enough zoom. Pigs have no recording yet.
- Work sounds follow people at visible work on screen, by trade: wood is chopping, building, carpentry and crafts are hammering, stone is sledgehammer work, the smith is anvil and bellows, farming is digging. A kiln or oven at work, or a lit fire in view, crackles. Two or more people within three tiles of a lit fire bring quiet talk round a camp fire, more so after dark. Two or more awake children outdoors bring children at play, drifting between three recordings.
- Animals, work, fires and children are close sounds: they need the camera in to about normal zoom and are silent when far out.
- Only the two nature beds load at start. Every other recording is fetched and decoded the first time it is about to be heard, so a session with no animals or children never loads their files.
- Zoom mix uses a smoothstep curve from zoom 0.65 to 2.4, clamped to the camera's supported range. At maximum zoom-out the nature layer is strongest; at close zoom the settlement layer is strongest.
- No procedural noise, oscillators, or narrow-band chirp synthesis remains in this soundscape. If an asset fails to load, that sample is silent rather than replaced by static.
- Hearth, water and work one-shots are intentionally not synthesised in this increment; they need suitable real recordings before being added.

The distant murmur is the exterior crowd recording filtered down to its low voice body with short echoes, so it reads as far-off mumbling rather than a pub or street. It plays only when two or more awake people are on screen. The sheet of 348 Sonniss GDC 2026 tracks has no farm animals, woodwork, cart or footstep recordings, so those are not in the game; church bells were removed.

## Sound mixer

Ryan asked on 18 and 19 December 2026 for a mixer so the watcher can set each kind of sound separately. The sliders button beside the speaker in the top bar opens it (`src/ui/mixer_panel.ts`). It has seven sliders, 0 to 100% in steps of 5:

| Slider | Recordings |
|---|---|
| All sound | everything, through the master gain |
| Nature | `nature-forest`, `nature-meadow` |
| Village voices | `village-murmur-distant`, `village-hamlet`, `village-market`, and the talk round a fire (`fire-circle`) |
| Children at play | `children-courtyard`, `children-park`, `children-garden` |
| Farm animals | `farm-hens`, `farm-rooster`, `farm-cow`, `farm-pasture`, `farm-goat` |
| Work | `work-chop`, `work-hammer`, `work-stone`, `work-smith`, `work-dig` |
| Fire | `fire-crackle` (fires, kilns and ovens) |

- Each slider is one gain node between its recordings and the master (`TRIM_KEYS` in `src/audio/mixer.ts`, `mixerGroup` in `src/audio/soundscape.ts`). Nature, distant voices and animals keep their existing buses in front of the slider. Work, fire, fireside talk and children used to share the farm bus; they now go straight to their own slider, so the animals slider does not move them.
- Slider position is squared to a gain, so halfway is about -12 dB. At 100% every gain is exactly 1, so with all sliders full every recording reaches the speakers through the same gain as before the mixer (`tests/soundscape_mixer.test.ts`).
- The automatic mix is unchanged. Zoom, rain, daylight and what is on screen still set each recording's own level. The sliders scale the result.
- A recording whose slider, or the master, is at 0 is not fetched until it is raised.
- The levels are kept in preferences (`Prefs.mixer`, `living-world:prefs:v1`), clamped to 0 to 1, and fall back to full one by one when a stored value is damaged or missing. An install from before the mixer starts at full.
- Dragging changes the sound at once and the level is saved on release. With the sound off the panel says so. Esc or a press outside closes it. "Reset all to full" puts every slider back.
- Presentation only. Nothing reads or writes the world, the seeded random draws or saves.

Browser check: `scripts/browser/sound_mixer_check.mjs` (start `npx vite` first). Evidence: `viewer_evidence/sound-mixer-20261219/`.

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
| `work-chop.mp3` | 398150 | `0D895246BC4EF959E7A87A52812A8C57862949E41E35040B16D417D879FF5AC3` |
| `work-hammer.mp3` | 374013 | `AFFF792C5454E3B4FA377F6D45A2EA818689AC60D3488B01EB0A10C2976C347A` |
| `work-stone.mp3` | 360847 | `81786004ED3DF7C7FB224D6F82334E2AB656633CB3251CB65DB1DAB22A6CCA92` |
| `work-smith.mp3` | 367743 | `3C7406E09FC4E081DD11BBE4B2C3D0F0806107B0D78923DA1CB0BC5DFDAF38CB` |
| `work-dig.mp3` | 348935 | `A765D93630A83D54D73024E04EFB385DD9E0C0E87CEB9A2EFBE66D71E3D7E6BA` |
| `fire-crackle.mp3` | 168690 | `8E32219E5DBA3C38CD2A71C67F5D8E0C98ED939213B1792DB300F9EB55E13B06` |
| `fire-circle.mp3` | 348935 | `7A8B829E19C208BDDD1BB89F29E892A3A231B9B176E6C6DCAEA42CD0D0650317` |
| `children-courtyard.mp3` | 420719 | `AFFA2902107E7BA545E79CE2F68B31636ECBEBB31919B07B00345C6C70FFCA63` |
| `children-park.mp3` | 420719 | `698F628CF7B97518ECE922994358674FAE4ABE676563E6F48698A83368E4D0BA` |
| `children-garden.mp3` | 420719 | `AD39A3B9A26E8CBBA8B623EEE119F36E3FF7094A96EB6BDCC104C77FDCDC49A5` |

These files were decoded for inspection after encoding; all are 42 seconds, 44.1 kHz stereo, with no decoded samples at or above full scale. Automated format and integrity checks do not replace listening tests on desktop and Android hardware.

## Follow-up work (not part of the current audio increment)

The zoom-responsive village soundscape is committed, but it should be treated as a first pass rather than finished audio polish. Revisit the mix in a later pass, including perceived loudness and balance across zoom levels, the transition between nature and village ambience, and listening checks on desktop and Android hardware. Hearth, water and work one-shots remain out of scope until suitable recordings are selected.

A separate future presentation/UI increment is proposed: add small ambient wildlife to the visible world, such as squirrels, birds and rabbits. These are intended as visual atmosphere only, not inhabitants or simulation actors: they should not be addressable by the simulation engine, affect world state, consume simulation resources or imply gameplay interactions. This is now implemented as visual-only ambient life; see docs/AMBIENT_LIFE.md.
