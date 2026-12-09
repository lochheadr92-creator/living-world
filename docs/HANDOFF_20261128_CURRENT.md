# Living World handover for the next twenty work items

28 November 2026, Brisbane. The owner requested a current handover and an ordered proposal from Claude and GPT. Implementation priorities still belong to the owner.

## Starting point

The active checkout is `C:\dev\Claude Experiment\living-world-integrate`. Before this document was added, the working tree was clean. Local `main` and the local tracking ref `origin/main` both pointed to `d39710964113e92d1bd56f0bc60400523d0863f6`. No remote fetch was performed. [rulesversion.ts](../src/sim/rulesversion.ts) sets the current rules to 284. [support_floor.ts](../src/sim/support_floor.ts) sets the support floor to 250. The 19 November handoff, the root handoff and the dependency-chain register provide historical evidence with their own dates.

Living World is an autonomous game. A worthwhile increment gives an inhabitant a new action and connects it to an existing system through something the viewer can follow. People act on what they see, remember or are told. Travel, work and materials have real costs. A refusal or interruption can matter as much as success. Preserve seeded replay, save continuity, resource ownership and truthful inspector explanations. [Product vision](../PRODUCT_VISION.md) · [Workflow](../WORKFLOW.md)

## What landed since the earlier handover

- Rules 260–264 added social scenes involving families, neighbours, care, growing up and standing together. Rules 265 kept certain trips under way. Rules 266–277 integrated livestock and farm products, gathering and batch-work changes, founder placement and earned occupations. These systems are starting points for new work. Their presence alone does not establish how often a viewer sees a complete chain. [Rules log](RULES_LOG.md) · [Social scenes](SOCIAL_SCENES.md) · [Livestock farms](LIVESTOCK_FARMS.md)
- Rules 278–281 cover fetching someone home after dark, a birth-related save repair, bedtime for young children, and meals, news and evenings at the hall. Rules 282 delivered five review repairs. Night sleep landed as 283; older measurements calling it 282 refer to its development number. Quiet company landed as 284. The viewer left rail and small test worlds via `?people=N` also landed. [Rules log](RULES_LOG.md) · [Hall](HALL.md) · [Night sleep](NIGHT_SLEEP.md) · [Quiet company](QUIET_COMPANY.md)
- The latest three commits archived historical measurements and run outputs. Use tag `pre-evidence-prune-20261128` for removed evidence and `C:\dev\lw_labs` for newer runs. The dated Brain checkpoint records 4,449/4,449 tests on the final cleanup. This handover inspected source, Git and recorded results; it did not rerun tests, labs or a viewer playtest. [Evidence archive](EVIDENCE_ARCHIVE.md)

## What the measurements support

The night-sleep comparison found waking rest at home fell from 11.7% to 4.2%, while free time moved from 10.5% to 10.9%. Most of the previously idle time cannot be budgeted a second time as new leisure. In the eight-day saves comparison, stories and fireside sittings rose, casual chats fell, and people were a little hungrier. Quiet company then moved the descriptive free-time share for ages 12+ from 10.9% to 11.2%, within noise. Removing its quiet component reduced family time and visits in three of three saves. Fresh worlds ended larger, but the short saves lab found no population change. Long-run population benefit, large-town cost and viewer comprehension remain open. [Night sleep](NIGHT_SLEEP.md) · [Quiet company](QUIET_COMPANY.md) · [Free time](FREE_TIME.md)

The fetching-home study found four searches at home while the children were near the settlement centre. The owner deferred the proposed second search repair. The 28 November project checkpoint also records that the owner dropped the water reserve/warning pair after a six-world water probe and parked below-floor save refusal. Treat these decisions as boundaries for this recommendation exercise. [Social scenes](SOCIAL_SCENES.md) · [Local project checkpoint](<C:/dev/brain/projects/claude-living-world.md>) · [Owner decision log and open loops](<C:/dev/brain/loops.md>)

## Existing mechanics the debate must distinguish from proposals

| Candidate area | Starting point in current source | Question for the reviewers |
|---|---|---|
| Intergenerational responsibility | [Succession](../src/sim/succession.ts) carries household-serving unfinished plans across death. [Work handover](../src/sim/work_handover.ts) has offer, return and report between living people. Acceptance can fail. Recovery does not automatically reclaim the work. [Apprenticeship](../src/sim/apprentice.ts) connects practice with a mentor to learning a trade. | Which recurring responsibility could change hands while both people live, and what later choice would demonstrate that it really transferred? |
| Craft and repair | [Customers](../src/sim/customers.ts) links heard demand with later supply and returns. [Repair duties](REPAIR_DUTY.md) already cover roof work. [Estate custody](ESTATE_CUSTODY.md) covers physical property after death. | What can a customer entrust, decline or reclaim today? Verify the proposed object's representation and ownership before promising a visible repair history. |
| Shared places | [Oven loads](../src/sim/oven_load.ts) already consume inputs in batches. [Hall](HALL.md) already provides shared meals, news and evenings. [Traditions](../src/sim/traditions.ts) and [leisure](../src/sim/leisure.ts) already give some gatherings and destinations history. | What choice between inhabitants makes sharing a place matter on a later day? Identify the resource, ownership or relationship consequence. |
| Household life and care | Childcare requests and returns, feeding, grief, coming of age, bedtime and quiet companionship already have owners. [Care handback](../src/sim/care_handback.ts) · [Social scenes](SOCIAL_SCENES.md) · [Quiet company](QUIET_COMPANY.md) | Which household situation still ends without a meaningful next action? Distinguish adding that action from making an existing one easier to see. |

## What to return

Recommend twenty ordered, bounded pieces of work. For each, say what would change relative to this baseline and what a watcher could see to judge it. Put real prerequisites first. A repair or measurement may earn a place if a specific unresolved question changes what should be built next. Treat the earlier Mending Bench, Handing Over and Common Oven as competing proposals. A staged scene, spontaneous uptake in an ordinary world, and a lasting aggregate benefit each require different evidence. No new rules range or implementation commitment is made by this handover.
