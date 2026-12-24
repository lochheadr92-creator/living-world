# Rules 366: a lasting name

Work list item 12 (G204, G205, G206).

## Before
A story about a person faded to nothing in 12 days. The person card showed what somebody had heard, never what others held of them.

## Now
- Each hearer keeps, per person, the kinds of deed they have held about them and a small score (`lasting_name.ts`).
- The score is added into `reputationOf`, which asks, answers and company already read. It never passes +-0.25 on a -1..1 scale.
- A deed that already moved the hearer's regard adds no score (the rules 13 single counting), only the kind of name.
- A hearer keeps at most 24 people. The one heard of least is dropped.
- A mend that holds is now a story: the owner saw good work and can tell it.
- The person card has "How others see them": how many living people hold each kind of name.

## Off switch
Lab arm `rich-no-lasting-name`. No effect below rules 366.

## Limits
- No story for building a home, making tools or trading. Only mending was added for good work.
- A name never wears away once kept, apart from the 24 person limit and opposite deeds cancelling the score.
