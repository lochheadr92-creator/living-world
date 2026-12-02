# Rules 306: nobody is asked to be with a woman whose child has already come

`src/sim/birth_ask_late.ts`, one switched part (`child`), used by `src/sim/social.ts` (`phaseAsk`, the `request` case). Lab arms
`rich-no-birth-ask-late` and `rich-no-birth-ask-late-child`. Tests: `tests/birth_help.test.ts` (the "rules 306" block, staged).
Pin: `tests/v306_continuation.*`.

## Why

Ryan, 3 December 2026: "build rule side fix", the second half of finding F1 of the adversarial review of that day
(`C:\dev\Claude Experiment\reports\Adversarial review 2026-12-03.md`). The first half, a load-side repair with no rules version,
landed on `main` as `79d4c90f`: a save that holds a `birthAsked` record with no child expected now loads. This is the rule that
stops the game making the record, and the ask that goes with it.

## What stood before (rules 261 to 305)

A woman a day from her time (`birth_help.ts motherAsking`), or a housemate who sees her lying in (`motherSeenLyingIn`), is offered
"Ask <neighbour> to be with <her> when the child comes" (`options_social.ts optBirthHelp`). The walk to the neighbour, the greeting
and the opening of the talk take many ticks. The child can come inside them: `lifecycle.ts giveBirth` sets `pregnantUntil` to 0 and
`birth_help.ts birthScene` clears the record and cancels the asks still open. The talk goes on, and in its ask phase (`social.ts
phaseAsk`, the `request` case) it still:

- makes a real request of kind `attend_birth` for her,
- calls `noteBirthAsked`, which sets `Person.birthAsked` to the tick on a woman with no child expected, where it stays until her
  next birth, and
- says "Will you be with me when my child comes?" (or the housemate's wording) and writes the ask in the asker's log.

Nothing settles that request after the birth. The neighbour answers it in the next phase and can promise to attend a birth that is
over (a work commitment, milestone `attended`). What such a promise does afterwards was not traced.

The record is what stopped a save loading (finding F1). Seen in an ordinary Normal meadow world at rules 305: Yusuf was born at tick
72,917 and Pia's ask to Sofia was spoken at tick 72,936. The load-side repair fixed the loading. The request and the promise are the
same fault and the load-side repair does not touch them.

## The rule (rules 306 and later, rich worlds)

Part `child`: when the ask is about to be spoken and the woman it is for (`ConvData.destId`) is alive with no child expected
(`pregnantUntil` 0), it is not spoken. No request is made, `noteBirthAsked` is not called, and no line is said or logged. The talk
goes on as an ordinary talk (greeting, news) and is written down as "nothing was needed", with the reason "her child had already
come" (the existing `moot` ending in `finishConversation`). An ask spoken before the birth is as before: the birth settles it
(`birthScene`).

Nothing is saved and nothing is drawn. Below 306, in authored worlds and with the part off, the ask is made as before.

Not done, and why:

- Clearing a stale record. At 306 the only writer of the record, `noteBirthAsked`, sits behind the check, so a 306 world has none to
  clear. A world at 305 or lower keeps running at its own version (a save naming a rules version runs under it), and the load-side
  repair, which stays, covers those.
- `validateBirthHelp` is not tightened for 306. A 306 world cannot hold the record, but one looser check for every version is simpler
  than a second rule.
- A woman who died on the way, or one who is not found. Not seen in any run. She is not "late" here and the ask goes as before.
- Stopping the walk when the child comes. The asker still walks to the neighbour and talks. Changing that is a choice of its own.

## Measured (3 December 2026)

The fresh world of the review (ordinary Normal meadow, arrivals on, `freshRunSettings('rich', 'normal', 'meadow', { immigration: true })`),
made twice in one process, once at rules 305 and once at rules 306, and stepped side by side to tick 73,600. Script and log:
`C:\dev\Claude Experiment\reports\adversarial-review-20261203\fix-f1-rule-side\birth_ask_late_repro.ts` and `native_repro_306.log`
(TheWeapon, node 24). Compared every tick by a short signature (requests, requests of kind `attend_birth`, next id, persons,
conversations, birth ask records) and every 250 ticks by the full world hash with the version number set equal for the look.

- The two worlds are the same in every one of those looks up to tick 72,936.
- Pia's ask to Sofia, spoken at tick 72,936, nineteen ticks after Yusuf was born: at 305 a pending request (id 31607) and a birth ask
  record of 72,936 on a woman with no child expected, and "Asked Sofia to be with me when the child comes." in her log. At 306 none of
  the three: the four earlier `attend_birth` requests are the same in both worlds, there is no fifth, and her log has no ask.
- Living women holding a birth ask record with no child expected, counted at every tick: the 305 world, 664 ticks (72,937 to 73,600),
  one woman; the 306 world, none in 73,600 ticks.
- Both worlds saved and loaded at ticks 72,916, 72,937 and 73,600 (the load-side repair is in both; at 305 it is what lets the record
  load). The 306 world was in balance at all three. 52 people alive in both at 73,600.

One world and one ask: an observation, not a rate. The worlds differ from the ask on (the 305 request is answered and acts), so
nothing is said here about what follows.

## Tests

`tests/birth_help.test.ts`, the "rules 306" block (nine staged tests, with the real ask option and the real conversation engine): her
own ask with the child coming on the way, at 306 and at 305; a housemate's ask, at 306 and at 305; the world saving, loading in both
formats and continuing 600 ticks identically; an ask made while she still carries, identical at 305 and 306; the check itself (a
woman still expecting, none expected, unknown, a building, dead, the part off, rules 305, an authored world); the lab arms; the part
off at 306 being the world of 305.
