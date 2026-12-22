# Mood boosters, satisfaction and emotional wellbeing

**Design proposal for review · 19 December 2026 · Living World rules 324 · main at 801afdce**

[Implementation prompt and handoff](HANDOFF_20261219_MOOD_BOOSTERS.md) · [Gathering knowledge](PLAN_GATHERING_KNOWLEDGE_324.md) · [Rules history](RULES_LOG.md)

Ryan and Claude's Brain sketch is in `projects/claude-living-world`, “Plan for review: mood boosters”. This document preserves the subsequent numerical brainstorm with Codex. No rules number claimed, no simulation changes, no measured booster outcomes. Ryan wants mood to affect choices and critical needs to come first. In-world objects are the working interpretation. Every new number below is a starting proposal.

## What the viewer should be able to follow

Nora finishes an axe. She feels proud. Elias takes it to cut wood. Nora can take satisfaction in seeing him use it only if she actually witnesses and recognises it. During a later conversation Elias might say “That axe you made has held up well.” He needs experience of its use and a reason to know the maker. Nora may become a little fonder of Elias and later choose company over another close alternative. Every link can fail. The inspector should say which actually happened.

Longer term, a household that makes bedding, maintains shelter and regularly sleeps there should experience a different life from one struggling to keep dry. Ordinary lives and persistent objects supply the evidence.

## What exists today

One day = 2,400 ticks, one hour = 100, one year = 12 days. Rich dynamics only. [Mood](../src/sim/mood.ts) starts with half of ([needs score](../src/sim/needs.ts) minus 70), adds active thoughts, rounds to tenths and clamps to −100…100. Needs score weights the six-need average 60% and the worst of hunger, thirst, energy, warmth and safety 40%. Thoughts decay linearly. +8 over 48h leaves +7 at 6h, +6 at 12h, +4 at 24h, +2 at 36h and zero at 48h. Mood refreshes on thought writes and every 30 ticks per person. Same kind replaces. At 15 entries the oldest is shifted out.

[Decision ranking](../src/sim/decision.ts) uses these multipliers on selected utility terms before other influences. Let m be mood divided by 100. Social including attendance uses 1 + 0.6m, effort uses 1 + 0.3m, rest/wander uses 1 − 0.5m. The quarrel factor is 1 − 0.7m. Scores are not action frequencies. Existing knowledge, feasibility and survival gates still apply.

| Mood | Social | Effort | Rest/wander | Quarrel factor |
|---:|---:|---:|---:|---:|
| −100 | 0.40 | 0.70 | 1.50 | 1.70 |
| −50 | 0.70 | 0.85 | 1.25 | 1.35 |
| −25 | 0.85 | 0.925 | 1.125 | 1.175 |
| 0 | 1 | 1 | 1 | 1 |
| +10 | 1.06 | 1.03 | 0.95 | 0.93 |
| +25 | 1.15 | 1.075 | 0.875 | 0.825 |
| +50 | 1.30 | 1.15 | 0.75 | 0.65 |
| +100 | 1.60 | 1.30 | 0.50 | 0.30 |

Existing anchors include an evening fire +1 alone or +2 in company for 12h, brewed drink +2/6h, giving a toy +2/12h, visiting a new mother +2/12h and being visited +4/12h, mediation +5/1d, public thanks +5/2d, shared meal +6/12h or +10 for a sociable person with four or more diners, gift +8/0.7d. Cold −10/12h, afraid −12/12h, hurt −12/1d, hunger −20/1d, thirst −24/1d. Loss of sibling −25/3d, parent −35/5d, partner or child −50/5d. Check existing owners before adding anything, especially [praise](../src/sim/praise.ts), meals, toys, stories, songs, birth visits and gifts.

## Proposed limits and causes

| New effects only | Concurrent ceiling |
|---|---:|
| Physical comfort | +8 |
| Home and belonging | +10 |
| Achievement and pride | +10 |
| Recognition | +8 |
| Relationships and affection | +12 |
| Recreation | +10 |
| Security and progress | +8 |

Cap combined new contributions at **+25** after decay and category caps. At full headroom that adds 15 percentage points to social weighting and 7.5 to effort, subtracts 12.5 from rest/wander and 17.5 from the quarrel factor. Preserve all existing contributions. Show effective amounts so the inspector reconciles. Count one cause once. Review overlapping existing rewards before activation.

At capacity expire spent entries first. Protect grief and serious consequences. For incoming minor boosts, replace only a weaker eligible positive boost by remaining value, break ties deterministically, otherwise decline. Never let a weaker repeat overwrite a stronger remaining benefit or indefinitely reset its clock. Keep 14 slots initially. Test full capacity and save continuation. Any general change to legacy eviction needs explicit scope.

## Pride and accomplishment

| Completed experience | Proposed mood / lifetime |
|---|---|
| Ordinary useful item / durable tool / first tool of this kind | +2/12h, +4/1d, +6/2d respectively, strongest applicable only |
| Repair / important household repair | +3/12h or +4/1d |
| Own home / another's home / public building | +8/3d, +4/1d, +5/2d |
| Difficult construction / first advanced object | +7/2d or +8/3d |
| See another using my work / see it benefit my household | +4/1d or +5/1d |
| Teach successfully / learn by doing / meaningful skill improvement | +5/1d, +4/1d, +3/1d |
| Harvest a crop I helped grow | +4/1d |
| Difficult personal goal / long journey / succeed after failure | +6/2d, +4/1d, +5/1d |

For shared work, zero contribution earns zero. Positive shares below 10%, 10–<25%, 25–<50% and ≥50% earn 25%, 50%, 75% and 100% where contributions can be established. Avoid final-hit credit. Repeated same-kind accomplishments within a rolling day earn 100%, 50%, 25%, then zero. First-ever requires durable evidence across lost, sold and broken objects and old saves. Unknown history cannot prove a first.

## Compliments and recognition

One genuine opportunity during an existing completed conversation. Both present, normal perception, relevant object being used or visible within roughly two tiles, a reason to appreciate it, personally known association, no emergency, avoidance or hostility. Holder, household owner, borrower, repairer and maker differ. [Tool records](../src/sim/types.ts) establish physical truth. A speaker needs independent local evidence. Seeing someone craft once does not identify every item they make. Limit wording to what they experienced.

| Reason | Recipient | Speaker for 6h | Recipient affinity toward speaker |
|---|---:|---:|---:|
| Nice possession | +2/8h | +1 | +0.5 |
| Clothing | +3/12h | +1 | +1 |
| Well-kept home | +4/1d | +1 | +1 |
| Tended plot | +3/12h | +1 | +1 |
| Workmanship | +5/1d | +1 | +1.5 |
| Recognised personal craftsmanship | +6/1.5d | +1 | +2 |
| Experienced fellow practitioner | +7/2d | +2 | +2 |
| Successful repair | +4/1d | +1 | +1.5 |
| Personally appreciated gift | +5/1d | +1 | +2 |
| Substantial achievement | +7/2d | +2 | +2 |

No direct trust points. Candidate objects include axes, picks, baskets, clothing, shoes, bedding, huts, hearths, toys, nets, plots, repaired tools, carts and workshops. Later consider carvings, pottery, furnishings, flowers, art and instruments if supported. “That suits you” needs sight. “That's held up since you fixed it” needs knowledge of the repair and later use.

One stateless deterministic draw per eligible conversation, never per tick or object. Base 8%. Add percentage points for sociable +6 or reserved −3, relevant interest +5, witnessed creation +8, personal benefit +8, established positive relationship +4, demonstrably exceptional qualities +6, significantly low mood −5. Clamp 0–30%. Define thresholds from existing evidence before enabling each modifier. No hidden quality or skill queries.

Recipient multiplier, strongest only, unfamiliar 0.85, acquaintance 1, friend 1.10, close friend or partner 1.20, known respected practitioner 1.25. Never double count expertise. Cap one compliment at +8. At most two given and two rewarded per person per day. Same speaker → recipient waits 2d, same pair and object 6d, reverse direction 1d. Second different speaker praising the same object within 1d gives half mood, later praise gives zero. Cap additional affinity at +2 per pair per 3d. Suppressed praise must not restart benefits or bypass caps through conversation rewards.

## Comfort and a lasting sense of home

| Actual experience | Mood / lifetime |
|---|---|
| Substantial sleep in serviceable bedding / especially comfortable, dry, warm sleep | +3/12h or +5/12h |
| Woke warm and dry in bad weather | +2/8h |
| First use of new clothes / repaired clothes | +4/1d or +2/12h |
| Changed wet clothes for dry / recovered from real cold | +3/8h or +3/6h |
| Used a well-maintained tool successfully | +1/4h |
| Especially enjoyable meal / comfortable evening | +3/8h or +2/6h |
| Paused for a valued view or object | +1/4h |

**Feeling settled** earns +2 each for regular sheltered household sleep, bedding actually used, good structural condition, experienced adequate home warmth, and consistent residence for at least three days. Multiply available points by 25%, 50%, 75%, 100% after one, two, three, four or more qualifying nights. One night away retains the last established amount, then retain 75%, 50%, 25%, zero on nights two through five. Fade lost bedding or condition when discovered, suspend unsafe contributions on discovery, clear on known destruction, rebuild familiarity after moving. No remote home polling. Avoid the existing child bedtime thought key `settled`. Specify condition thresholds, partial loss and return rules before implementation.

## Later candidates

These are alternatives for review. Check physical support and existing rewards before selecting any.

| Personal or family experience | Mood / lifetime |
|---|---|
| Good conversation / meaningful friend time / reunion after absence | +2/6h, +3/12h, +5/1d |
| Peaceful partner evening / meaningful child interaction | +4/12h, +4/1d |
| Visited when ill / unsolicited help / kept promise | +5/1d, +5/1d, +4/1d |
| Reconciliation / new close friendship | +6/1.5d, +6/2d |
| Partnership / wedding / new child | +10/3d, +12/3d, +10/3d |
| Child's achievement / community welcome / unexpected kindness in hardship | +6/2d, +5/2d, +6/1d |
| Gave something useful / saw a child enjoying my work | +3/12h, +5/1d |

Feeling supported, up to +6, looks back three days. Earn +2 each for positive close contact, experienced help or follow-through, and repeated positive contact with multiple people. Let past experiences lapse. Kinship alone earns nothing.

| Recreation | Mood / lifetime |
|---|---|
| Uninterrupted personal hour / preferred pastime / play together | +2/6h, +4/12h, +3/8h |
| Enjoyed story / told a well-received story / participated in music | +3/12h, +4/12h, +4/12h |
| Successful gathering / reunion there / celebration | +5/1d, +3/12h, +6/1d |
| Favourite place / interesting discovery | +2/8h, +4/1d |
| Personal creative project / favourite toy / quiet time after demands | +5/1d, +3/12h, +3/8h |

Duration-based experiences earn zero below 10 uninterrupted minutes, 25% at 10–<30, 50% at 30–<60 and 100% at 60+. Discrete experiences need completion. Measure displacement of leisure and sleep.

| Relief and progress | Mood / lifetime |
|---|---|
| Serious hunger or thirst relieved | +3/6h |
| Returned to safety / recovered from significant illness | +4/12h, +6/1.5d |
| Restored lost shelter / prepared supplies for hardship | +8/2d, +4/1d |
| Personally confirmed food after scarcity / recovered valued possession | +5/1d, +4/12h |
| Solved persistent problem / good harvest after poor one | +5/1d, +6/2d |

Avoid rewarding deprivation cycles. A −20 hunger experience must outweigh +3 relief over time. Do not erase the preceding hardship.

## Individual differences and valued possessions

Apply at most one relevant trait multiplier, 0.70 + 0.60 × trait (0…1), before caps. Generosity affects giving and helping, sociability shared enjoyment, caution security, diligence achievement, curiosity discovery. Reserved people may enjoy quiet recreation more (suggested maximum +20% using inverse sociability). Avoid rewarding the same trait twice through chance and value without review. Diligence 0.15, 0.50, 0.90 gives raw pride 3.16, 4, 4.96 for the same +4 tool.

Later, consider at most five personal object memories. Making +15, first of type +15, gift from close friend +15 or immediate family/partner +25, meaningful use +5, personal repair +5, important life event +15, regular use up to +15. Cap attachment at 100. Reward meaningful use at most once per day. Scores 0–19 give zero, 20–39 +1/6h, 40–59 +2/8h, 60–79 +3/12h, 80–100 +4/12h. Preserve physical identity across loans, transfers and repairs. A childhood toy could pass to another generation only if it survives and is transferred. Loss, inheritance, repair preference and grief links need separate decisions.

## Reading a life

Illustrations only. A struggling resident has needs −15, lingering hunger −16, cold −7, help +5 and warmth +3, totalling −30. A craftsperson has needs +4, settled +10, bedding +3, making +4, recognition +6 and shared meal +4, totalling +31. A sociable neighbour reaches +31 through needs +3, settled +8, friend +3, gathering +5, shared meal +10 and fire +2. Grief −42, hunger −6, settled +8, visit +5, sleep +3, compliment +2 and meal +4 still leave −26 before needs.

Show cause, names, remaining effective points and time in the existing inspector. Elias at +27 might see home +8, sleep +2.5, axe +3.5, Mara's praise +5, meal +4, needs +4. That means +16.2% social, +8.1% effort, −13.5% rest/wander and −18.9% quarrel factor relative to neutral. Avoid claiming an action was chosen because of mood without a comparison. Gestures should follow real encounters.

Proposed display labels using lower bounds to handle decimals: −100 devastated, −75 miserable, −55 distressed, −35 unhappy, −20 low, −5 neutral, +6 comfortable, +16 content, +31 happy, +46 delighted, +61 overjoyed, +81 elated. Review existing UI labels first. No new behavioural thresholds.

## Delivery sequence and open choices

1. Baseline three ordinary seeds, mood headroom, decision effects, thought pressure and free time. See the linked prompt.
2. Pride and witnessed use, then informed compliments when authorised. The original shortlist said +4 for useful work. The detailed table distinguishes ordinary +2 and durable +4. Trial durable tools only at +4. Defer first-ever +6 without reliable history. Include successful repair +3, ownership praise +2, maker praise +6 and speaker +1 only as their own evidence permits.
3. Comfortable sleep, completing one's home and feeling settled.
4. Useful giving, children enjoying a maker's work, recreation and relationships informed by actual opportunities.
5. Attachment and lasting personal meaning.

Keep existing weights initially. A separate future decision could address gathering thresholds, offering food or help. Do not compensate for rules 324 attendance changes. Before changing behaviour settle eligibility, interaction with existing thoughts, cap pressure, duration and approval for each increment. Retain null and adverse results.
