# Rules 302: hide and seek is played, and games are spoken in order

Ryan, 1 December 2026, watching one inhabitant: people give wrong or repeated answers when they talk, and children playing hide and
seek do not run off and hide. Code: `src/sim/hide_seek.ts` (two switched parts), with `childhood.ts` (`childTurn`, `finishChildTime`,
`beginChildTime`), `play.ts` (`GAME_SCRIPT`), `social.ts` (`updateConversations`, `bubbleLater`, `flushDelayedBubbles`, `phaseNews`,
the kept-promise thank-you, the pantry ask), `dialogue.ts` (`smallTalk`, `PANTRY_ASK`), `activities.ts` (`stepTravel`) and the animation
choice in `src/render/animation.ts`. Lab arms: `rich-no-hide-seek`, `rich-no-hide-seek-hide`, `rich-no-hide-seek-lines`. Tests:
`tests/hide_seek.test.ts`, `tests/v302_continuation.test.ts`.

## Is speech saved or hashed?

`Person.speech` and `World.delayed` are **saved** (`serializeWorld` writes every `World` key but `byId`, `grid`, `pgrid` and `hooks`),
so the continuation pins, which digest the saved bytes, see them. Neither is in `hashWorld`. A line change is therefore a change of the
saved world, and the lines part is gated with the rules number like the game. Nothing reads speech to decide anything except two
existing guards (`!S.speech` before a place tip; `coming_of_age.ts`, `grief_sit.ts` skip a reply while the speaker is talking); the
new rules add one more reader: the small-talk reply reads the line it answers.

## Part `hide`: the game on foot

Before: every game was 120 ticks of two children standing in one conversation, a line every 20 ticks. Now, in hide and seek with a place
to hide:

1. The one asked (the one who said "I will hide") hides first. They must hold a **belief** of a building (any but a fire) that stands
   between a spot beside it and the one counting, the spot 3 to 10 tiles from the counting place and at least 2 from the hider, with a
   path (nearest first, four tries, no known recent danger within 12 tiles). The spot is read off the real ground: tiles touching the
   building's footprint with a blocked straight line to the counter (`clearLine` over `world.solid`).
2. The hider runs there (ordinary travel and pathing; `a.data.hideLeg` stops the "follow the person you are talking with" re-aim in
   `stepTravel`). The seeker stays, counts for as long as that run is expected to take (30 to 110 ticks), and says the count and
   "Ready or not, here I come."
3. The seeker runs to the far side of the buildings the seeker holds beliefs of near the counting place, nearest first, and finds the
   hider on a clear line within 7 tiles (and within what they can see just then), or within 2.2 tiles. With none left, or out of time
   (170 ticks), they give up and the hider comes out.
4. They swap once: the seeker of round one hides in round two. If the second hider knows of nowhere to hide, one round is the game.
5. The game is then settled by `finishChildTime` exactly as before: the same pay (relation, company, mood, once-a-day limit, pause).
   A game that is not played out (a need, a danger, the dark, sleep, getting 16 tiles apart, running out of 600 ticks) is interrupted and
   pays nothing, as any childhood time.

With no place known, either child indoors, or the part off, it is the old standing game. Saved: `ChildhoodSession.hide`
(`HideState`; refused on load unless valid and rules 302), and an optional `to` on a delayed bubble.

Animation: whoever is hiding shows the existing `game_hide` crouch (until found), the one counting `game_count`; before, the pose was
fixed by who asked, which with the hider-first order would have been the wrong child.

## Part `lines`

- Each standing game has five lines, each said once by the right child (`GAME_SCRIPT`); the asker counts first in hide and seek.
  Before 302, 48 of 56 meadow games had a child say a line two or three times.
- A thank-you queued for later (`bubbleLater`) now names whom it is for; it waits while its speaker talks with somebody else and is
  dropped after 150 ticks. The thank-you said at once for a kept promise is not said into a talk with somebody else. Before: a thank-you
  to Sofia was said by Orla into a talk with Ivo.
- No place tip or warning is spoken as the end of a game, a lesson or family time (the news still passes).
- A small-talk reply is never the line it answers.
- The neighbour food ask has four wordings (the first is the old one).

Rules 301 and earlier, authored worlds and a part switched off keep the old behaviour.

## Not built: chase

Chase has the same on-the-spot problem. It would reuse this machinery cheaply: `sendWalking`, the same `HideState`-style round record
and the same animation hook, with the runner picking a goal 8 to 12 tiles off by ordinary pathing and the chaser following the runner's
position, caught within 1.5 tiles, one swap. It needs no place to hide, only open ground the runner knows. Proposed, not built.

Measurements: `C:\dev\_claude_scratch\talk-20261201\RESULTS.md`.
