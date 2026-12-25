# Rules 366: a lasting name

Work list item 12 (G204, G205, G206).

## Before
A story about a person faded to nothing in 12 days. The person card showed what somebody had heard, never what others held of them.

## Now
- Each hearer keeps, per person, the kinds of deed they have held about them and a small score (`lasting_name.ts`).
- What lasts is what the hearer saw, or heard of more than once. One second-hand story fades whole in 12 days, as before 366. A
  second deed of the same kind, heard of while the first is still told, makes both last. Only the second adds to the score.
- The dates of deeds from the last 12 days are kept, so a story told again is known for the same story and counts once.
- Amends clear the name they were for, in the eyes of the person they were made to: a thief after harm, unreliable after a broken
  promise, quarrelsome after any other quarrel. An accepted apology, a gift that ends the soreness, or owning up to a theft and
  giving some back all count. Other names stay.
- The score is added into `reputationOf`, which asks, answers and company already read. It never passes +-0.25 on a -1..1 scale.
- A deed that already moved the hearer's regard adds no score (the rules 13 single counting), only the kind of name.
- A hearer keeps at most 24 people. The one heard of least is dropped.
- A mend that holds is now a story: the owner saw good work and can tell it.
- The person card has "How others see them": how many living people hold each kind of name,
  as something that lasts or as a story less than 12 days old.

## Off switch
Lab arm `rich-no-lasting-name`. No effect below rules 366.

## Limits
- No story for building a home, making tools or trading. Only mending was added for good work.
- A name that lasts never wears away by itself, apart from the 24 person limit and opposite deeds cancelling the score.
- Amends reach only the person they were made to. Others who saw the deed keep their view.
- After amends, a story less than 12 days old still weighs on that person's ordinary opinion until it fades, as before 366.

Repaired 24 December 2026, before landing: one second-hand story used to stay on the card for good, the same story told again
counted twice, and nothing cleared it.
