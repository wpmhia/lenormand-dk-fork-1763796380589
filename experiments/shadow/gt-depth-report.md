# Grand Tableau structural correction and depth validation

Status: changes are in the working tree for review; not deployed. The production architecture remains one DeepSeek Flash call per question-based reading, with the existing structural Answer/Reading parser and no semantic validator, fallback engine or extra model call.

## Findings

1. **House inversion was a presentation/usability problem, not a missing concept.** The previous facts line used `33 Cross in Key`, which is correct but easy to invert. The prompt now uses explicit labels:
   `House 33 (definition: Key) — occupant: Cross`
   and states that "definition" names the house-defining card while "occupant" names the card placed there. It also forbids inferring house occupancy from card numbers, positions or other sentences.
2. **Condition/outcome was not separated.** The prompt now explicitly tells the model to evaluate a proposed action, condition or boundary separately from the desired outcome for questions like “Will more relational calm make Mahican fall in love again?” Neither is treated as established.
3. **Mixed evidence was under-specified.** The prompt now requires supporting, challenging and contradictory evidence to be weighed together. If material evidence conflicts, the Answer must be mixed/conditional and name the tension; a categorical yes/no is allowed only when evidence clearly dominates. Counter-evidence may not be omitted to force a positive or negative conclusion.
4. **Grand Tableau depth was inadequate.** The old budget was 110 words / 340 output tokens, barely above the 100-word Petit Tableau budget. The new budget is 900 words / 3,200 max output tokens. The Reading must be comprehensive and cover the structure, both significators, all four rows, all nine columns, relevant diagonals, meaningful card-house interactions, supporting/challenging evidence and an integrated synthesis; every one of the 36 cards must be named and integrated. The Answer remains concise.
5. **The old `Explanation` output label encouraged brevity.** The model output contract is now `Answer:` followed by `Reading:`, matching the UI and the requirement for a complete Reading. The parser accepts only those two complete labelled parts.

No semantic web, deterministic house checker, fallback or extra call was added.

## Live depth/token validation

Cases (all synthetic/test material, never user data): the Dutch real-world known-position fixture (Woman 5, Lily 13, Heart 17, Key 22, Clover 26, Cross 33, Anchor 35; remaining positions filled with a deterministic shuffle of the remaining deck because the complete real draw was not supplied), German and Spanish translations of that fixture, and the two existing corpus Grand Tableaus. The fixture is not a claim to reproduce the unknown 29 positions of the real draw; it preserves every asserted fact and relationship.

Final warm-cache v13 run (`gt-depth-validation-warm.json`):

| Case | Words | Output tokens | Cards named | Finish |
| --- | ---: | ---: | ---: | --- |
| Dutch real-world fixture | 750 | 1,311 | 36/36 | stop |
| German variant | 983 | 1,667 | 36/36 | stop |
| Spanish variant | 937 | 1,530 | 36/36 | stop |
| Existing reg-d | 914 | 1,184 | 36/36 | stop |
| Existing finance GT | 665 | 841 | 36/36 | stop |
| **Average** | **850** | **1,307** | **36/36** | **no truncation** |

The previous 1,800-token cap was too tight for a comprehensive multilingual Reading: earlier v9/v11/v12 runs produced up to 2,311 output tokens. With the 3,200 cap, all five final cases finished with `finish_reason=stop`. The 900-word target is a soft depth guide; actual output ranged 665–983 words, depending on the spread content.

## Actual additional cost (Grand Tableau only)

Baseline v7 GT from the production validation: average 147 output tokens, `$1.1492`/10k off-peak and `$2.2985`/10k peak. Final v13 warm GT: average 1,307 output tokens, `$8.1212`/10k off-peak and `$16.2425`/10k peak.

| Measure | v7 baseline | v13 final | Additional |
| --- | ---: | ---: | ---: |
| Output tokens / GT | 147 | 1,307 | **+1,160** |
| Output-token cost / GT, off-peak | $0.0000882 | $0.0007842 | **+$0.0006960 (+$6.96/10k GT)** |
| Output-token cost / GT, peak | $0.0001764 | $0.0015684 | **+$0.0013920 (+$13.92/10k GT)** |
| Total GT cost / 10k, off-peak | $1.1492 | $8.1212 | **+$6.9720** |
| Total GT cost / 10k, peak | $2.2985 | $16.2425 | **+$13.9440** |

The cold/partially warm v13 run measured `$10.9709`/10k off-peak (average 1,543 output tokens); cache state affects the input part, while the output-token increase is the dominant new cost. If GT is 1% of all readings, the additional blended cost is about `$0.07`/10k; at 6.7% (2/30 corpus) it is about `$0.47`/10k. The higher GT cost is deliberate and isolated; it is not spread across short readings.

## Regression coverage added

`lib/__tests__/interpretation-prompt.test.ts` now covers the real-world known positions, explicit house direction, the condition/outcome rule, mixed-evidence rule, all-36-card requirement, all rows/columns, and the `Answer:`/`Reading:` contract. Existing service tests cover serialization, cold/warm accounting, concurrency, failures and no repair/fallback calls. The `gt-depth-cases.json` fixture and measurement script document the live token/cost method.

## Residual risk

The model remains stochastic. The final v13 sample had 5/5 complete responses, 36/36 card-name coverage and correctly directed house statements in the checked cases, but a model can still occasionally misstate a relationship or omit nuance. The full real 36-card draw was not available; once supplied it should be added as an exact human-reviewed regression fixture. No deterministic semantic validator or additional model call was introduced.
