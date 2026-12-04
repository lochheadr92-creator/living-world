# Where the timber yard’s fibre went

3 December 2026. The six-day follow-up to the [founding timber yard comparison](TIMBER_YARD_COMPARISON.md) traced material use and individual products. The same six seeds ran on Ordinary, Open plains and Woodlands, with and without a founding timber yard, 20 founders, arrivals on and ordinary need rates.

## Loose fibre at day six

The yard worlds produced 258 fibre. They began with zero, and the ledger recorded no other source of fibre. Of the 258, 149 were consumed and 109 remained physically present. No fibre spoiled. The storehouse-only controls produced no fibre, garments or nets during the window.

| Destination | Fibre units | What was recorded |
| --- | ---: | --- |
| Finished garments | 84 | Consumed weaving 28 garments |
| Finished nets | 12 | Consumed making four nets |
| Sheep tethers | 33 | Consumed by the livestock mechanic |
| Paddock construction | 20 | Consumed as construction material |
| Timber yard shelves | 48 | Still in building inventory at cutoff |
| Personal packs | 49 | Carried by living people |
| Construction sites | 9 | Delivered and awaiting application |
| Paid workshop batch | 3 | Reserved in an unfinished job |

The shelf counts at the ends of days one through six were 38, 74, 70, 59, 62 and 48. Across those six days, transfer events recorded 164 units withdrawn, 53 deposited and 29 delivered. Transfers count movements and can count the same fibre more than once. Pooled fibre has no per-unit identity. Its origin is established here because the opening stock was zero and the yards accounted for all creation. The 48 on shelves at cutoff are 18.6% of all fibre made. They could still be used later.

## Finished products

| Landscape | Fibre made | Fibre on shelves at cutoff | Garments worn / made | Nets deployed / made |
| --- | ---: | ---: | ---: | ---: |
| Ordinary | 63 | 6 | 5 / 8 | 2 / 2 |
| Open plains | 90 | 21 | 9 / 9 | 0 / 1 |
| Woodlands | 105 | 21 | 10 / 11 | 0 / 1 |

Each product was identified by its tool ID at the yard’s output event. A garment counted as worn only when equipped by a living holder. A net counted as deployed only when its tool ID matched the gear record on a physical pile. Pickup and observed use were measured at the end of each simulation tick.

Of the 28 garments, people picked up 26 and wore 24. Two were carried without observed wear and two remained on the yard rack. Equipped garments registered positive insulation for all 127,110 observed garment-ticks. That measures actual use of the clothing mechanic. It does not quantify prevented illness, death or time spent seeking warmth.

Two nets stayed on the rack. The other two were collected and deployed. On Ordinary cedar, net 2021 caught six fish. Three spoiled as food left outside, one spoiled as a neglected catch, and two were still in the net at cutoff. On Ordinary willow, net 3191 caught two fish, both of which spoiled outdoors. Across all four nets, eight fish were caught and zero transferred to a person. Collection counted every transfer from the deployed pile to a person, including ordinary pickup and food actions. The fate of the two fish still in the cedar net is unknown after day six.

## Verification and evidence

All 36 original world reports reproduced field for field after excluding the source revision and the newly added fibre observation section.

An initial catch check accounted only for named gear expiry and exposed a discrepancy in two worlds. The final observer also records ordinary outdoor spoilage and flood loss against the physical net ID. Every net’s catches now reconcile to collection, recorded loss and remaining fish. Each world’s fibre independently reconciles to consumption, spoilage and physical stocks. TypeScript and 55 clothing, passive-gear, observer and golden tests passed. A staged gear test additionally verified that one fish caught emits one observation even when gear upkeep runs twice.

The measured source was Living World Integrate at `79d4c90f` with the local yard experiment and trace changes. Frozen runner SHA-256 `566d8bd94cf75f329c6b782016d6ad01619139c7f045776fb28018991576dfcc`. Run the same [comparison script](../scripts/timber_yard_comparison.ts) with a seed, landscape and fresh output filename. Each arm’s `fibre` section contains its daily stock snapshots, transfers, consumption by reason and product IDs. [Fibre observer](../scripts/observers/yard_fibre.ts) · [Verified JSON and frozen bundle](<C:/dev/lw_labs/fibre_20261203/final>)
