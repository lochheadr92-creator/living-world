# Food from a neighbour's home

At rules 288 a household can ask a neighbour for one portion when its remembered reserves and the asker's carried food add up to less than half a day's food per household member. Someone in a household without a home can ask. An active meal hosted or accepted by a member suppresses the option. Having a hall, being invited to one, or previously missing a meal is unnecessary.

An asker waits a day before asking another pantry after making the request. The asker approaches someone they see near a home they recognise as belonging to that household. The answer is given in person at the door. The neighbour keeps half a day's food per member in the home store. Existing willingness decides between a gift, a loan and refusal. A transfer can still fail if the asker cannot carry the food. The store debits exactly what the asker receives.

A borrower remembers one outstanding food loan. Starting the next day, a spare carried portion of any food can repay that lender in person. Giving the portion clears the obligation. Returning food and returning a kindness have separate records. The lab removal arm is `rich-no-neighbour-food`.

The staged simulation and Chromium feed showed Lena lending Bo a portion of bread and Bo bringing a portion back the next day. The test covers an asker with no home or hall, a gift, a loan through save/load, repayment, refusal near the donor reserve, distance to the store, and household meal eligibility. The staged setup provides later surplus and selects the offered actions.

In the first three-day run of each day-48 settlement the initial implementation generated 683 pantry asks, of which 669 were declined. Aspen had one gift, gen-4 had two gifts and five loans, and River had no transfers. All three conserved resources. This prompted a one-day interval between a person's pantry requests.
