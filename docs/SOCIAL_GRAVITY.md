# Social gravity (rules 314)

A person can be drawn toward someone they already know: to work beside them, to sit down at a household meal or a fire meal that has already started, and to look for them again for a few days after a real help. The crew's own nudge, the evening fire's count of people already sitting, quiet company's easing of the want of company, a gift's lasting affinity, and an elder's continuing company are unchanged and are not added to twice.

Rich worlds at rules 314 and later only. Rules 313 and earlier, an authored world, and the lab arm `rich-no-social-gravity` add nothing and write no note.

## What was already there

- `crewNudge` in `crews.ts` is +4 when a crew-mate's live activity is the same gather, build, operate, attend or hunt. Social gravity is not added on that option.
- An evening at the fire (`evening_fire.ts`) is already worth more for each person seen sitting there (`FIRE_DRAW_EACH` is 3, up to 4). The new dusk pull is not added when that part is already on the option.
- Quiet company (`quiet_company.ts`) eases `needs.social` by 1/150 a tick within 3 tiles. That number is unchanged. Before 314 it changed no relation.
- `onGift` already raises affinity, trust and debt for every gift. Debt already raises willingness. A gift does not also leave a warmth note unless it is food or water and the receiver is sick, hurt, or exhausted (energy under 40).
- `companyReason` (`companionship.ts`) is the elder's reason to make time for continuing company. When that reason is on the chat, the warmth note does not add a second one.

## The three additions

Co-working. A gather, craft or build whose believed place is within 6 tiles of someone they can see is worth 3 more, once, when that someone is a household member (`hhId` shared and not 0), their teacher or pupil, a friend (affinity at least 20, not avoided, and not known to be dead), or someone the warmth note still names. The place is the belief, and the person is where they were seen.

The table. While hunger is still at least 14, a seen household member, or anyone at a meal whose place is `the fire`, who is visibly hosting or attending a meal that is gathering or being eaten, offers a walk-up worth 11 (`need: 'social'`). Choosing it seats them with the heard record a meal already requires, and eats only food already on the table. An invitation from the same household, or to the fire, is 0.08 easier to accept while hunger is still at least 70, so it does not stack on the 0.18 already given once hunger is under 70.

Warmth. `Relation.favorWarmth` is `{ until, strength }`, strength always 4, kept for 3 days. It is written both ways when food or water is given to someone on a hard day, when a tool is lent, or when quiet company finds two people and at least one has had a hard day. A note that still has more than two days to run is not rewritten, so sitting together every tick does not pin it. Seeking them is `max(1, round(4 * fraction left))` on a chat, and only when continuing company was not already the reason. The same person also counts for the co-working pull. The field is hashed only while it is present, and a save that carries it below 314, or with a strength other than 4, or a time outside the three days, is refused.

## What was checked

Staged only, in `tests/social_gravity.test.ts`. A rules 313 world of the recorded setup hashes `10779ee3` before it is stepped and `026b8c68` after 30 steps, keeps its ledger, and grows no warmth note. At 314 the co-working pull, the walk-up, the invitation ease, and the warmth note do what is described above, a critical hunger with food in hand is not spent on the walk-up, and the ledger stays balanced. How often any of this happens in an ordinary unstaged world was not measured.
