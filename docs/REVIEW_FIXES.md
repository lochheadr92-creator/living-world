# Fixes from the adversarial review of 28 December 2026

Branch `claude/review-fixes`, works list batches R4 to R8. Not merged. The commits say which files each item touched.

## Rules changes (lab arm `rich-no-review-fixes[-part]`, src/sim/review_fixes.ts)

| Item | Part | Rules | What changed |
|---|---|---|---|
| R12 | escape | 374 | a flight goes only where somebody can walk; "Made it to safety." only on arrival |
| R13 | meal | 374 | a meal the guest knows to be laid is food within reach |
| R17 | mediator | 375 | a mediator needs a story of that quarrel; an absent party is not eased |
| R18 | unseen | 375 | a site is remembered as worked from what was seen, not what is true now |
| R19 | halltalk | 375 | hall talk does not reach people indoors |
| R20 | worse | 375 | water heard of as low and now dry is passed on again |
| R21 | witness | 375 | an inspector is told who saw the fault first |

R14 to R16 (card and log wording), R22 to R27 (autosave, measurement, state comparison), R28, R29 (packages, README, version) and
R30 (the game does not load saves below rules 250) need no rules number.

## Limits

- Mediators need a story of the quarrel, so grievances that did not come from an argument no longer draw one. Frequency not measured.
- Lab and observer figures from before R23 to R25 are not comparable with later ones. Figures from loaded worlds need rerunning.
- `Concern.first`, `Rumour.with` and `Belief.worked` are saved but not part of `hashWorld`.
- The refusal of old saves is at the game's load path. `deserializeWorld` still reads them.
- R31 (measure the 3D view on the phone) is not done.
