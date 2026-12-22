# Planning fuel from outside · rules 355

## A discrepancy at the door

VERIFIED in the observation of 350. A hearth action failed because
the room was warm enough at meadow control tick 15649, river control
22775 and forest control 18140. Those endings alone do not show that
the journey was avoidable.

VERIFIED in [the staged reproduction](../tests/roof_forecast_355.test.ts).
With an empty store, a log in hand, warmth 50 and outside temperature
5, the resident chose to feed the hearth at tick 860. On entering at
861 the existing physical check refused the job. Nothing had changed
about the roof. Indoors the person used the roof in deciding whether
to tend the fire. Outside the same person ignored it. Removal reproduces
the discrepancy.

## Repair

A personally seen household roof can rule out the need to make a fire
if the roof, present weather and the resident’s own clothes are enough.
Use the existing one-day building memory horizon, existing equilibrium
calculation and existing 55 cue. Assume zero fire and hearth heat.
No new values or saved fields. An unseen change to the roof or fuel
cannot change the rating. Arrival and work still check physical reality.

This affects planning to obtain fuel as well as feeding. It leaves
sheltering available. A staged cold resident went from 34 to 52.2
in 60 ticks inside without burning a log. In a separate cold room at
minus 11, one log provided 380 ticks of fuel after 24 work ticks. On
the next tick one burned and heat began to rise. The initial test
mistakenly expected the entire charge one tick into combustion.
Both boundaries and reload are now covered. The 111 checks in
`t355c` passed including both continuation references.

The observer labels a journey using the same unheated estimate at
setup on each version. A warmer arrival or a failed job cannot say
what the same person would have chosen on a different path.
UNKNOWN frequency of avoided journeys, wider safety and benefit.

[Approved sequence](LIFE_PHASES.md) · `rich-no-355` · [continuation](../tests/v355_continuation.test.ts)
