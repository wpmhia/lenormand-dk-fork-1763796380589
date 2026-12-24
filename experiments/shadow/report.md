# Shadow comparison A / B / C / D

Status: **experiment only**. All work is under `experiments/shadow/`. No production route, prompt, knowledge, schema, package script or deployment was changed.

Model: `deepseek-flash`. Pricing: peak input cache-hit `$0.006/M`, cache-miss `$0.30/M`, output `$1.20/M`; off-peak is 0.5× these rates. Target: `$0.0001` per complete reading (`$1` per 10,000), every provider call included.

## Architectures compared

- **A — current baseline:** DeepSeek question understanding → deterministic native reading (including 630 authored pair notes) → second DeepSeek call rewriting the short Answer.
- **B — two model calls:** DeepSeek question understanding → native facts/card cores → DeepSeek interpretation and answer.
- **C — one model call:** native facts/card cores → DeepSeek question understanding, interpretation and answer in one call.
- **D — minimal facts, one model call:** native supplies only the unchanged question, drawn cards and positions, concise card cores, spread method/geometry, exact houses and significators. DeepSeek does everything else in one call. No question classification, normalized question, contextual card meanings, polarity, conclusions or evidence labels.

D's final prompt is `lenormand.shadow-d.v4`. Full prompts and every user prompt are in `results-d/prompts.json`. Representative outputs: `results-d/representative-outputs.md`. The historical experiment runner was removed with the obsolete architectures and is recoverable from git history.

## Quality evaluation

### Method and limitation

The blind evaluation was completed with **two independent blind LLM assessors**, not a human panel. This is a screening result, not ground truth. Human-readable blind packets and raw scores remain available.

- A/B/C first: 90 primary texts (30 cases × 3) and 48 length texts, scored blind before D existed. See `evaluation/abc/quality-summary.md`.
- A/B/C/D next: 120 texts (30 cases × 4), existing blind IDs retained, one new anonymous text per case, reranked 1–4. See `evaluation/d/primary-with-d.md` and `d-summary.json`.
- Inter-rater mean absolute difference: `0.283` on the initial 720 ratings; `0.224` on the 960 combined ratings.
- Assessors did not see architecture labels, prompts, key, costs or token counts. Cost assessment below is separate.

### Combined quality results (averaged over both assessors)

| Measure | A | B | C | D |
| --- | ---: | ---: | ---: | ---: |
| Mean rank, 1 best / 4 worst | 3.783 | 2.150 | **2.033** | **2.033** |
| Rank-1 finishes (of 30) | 0 | 6 | 8 | 6 |
| Rank-4 finishes | 25 | 3 | 0 | 0 |
| Directness | 2.68 | 4.90 | 4.92 | **4.93** |
| Question fidelity | 3.37 | **4.97** | 4.95 | 4.93 |
| Traditional card fidelity | 4.72 | 4.87 | 4.85 | **4.97** |
| Spread fidelity | 4.92 | 4.53 | 4.50 | **5.00** |
| Coherence | 3.25 | 4.90 | 4.87 | **4.98** |
| Unsupported claims (5 = none) | 4.25 | 4.17 | 4.18 | **4.42** |
| Appropriate uncertainty | 2.40 | 4.55 | 4.62 | **4.78** |
| Language fidelity, English cases | 5.00 | 5.00 | 5.00 | **5.00** |
| Language fidelity, multilingual cases | 4.50 | 1.50 | 1.50 | **5.00** |

Pairwise within-case preference (wins/ties/losses): D vs A **29/1/0**; D vs B **12/5/13**; D vs C **12/4/14**; C vs B **14/3/13**.

D is the strongest architecture on traditional card fidelity, spread/house accuracy, coherence, unsupported claims, uncertainty and original-language output. D's mean rank ties C, but C is preferred head-to-head in slightly more cases. This is not a decisive overall quality win for D. C is often a little more direct or spare; D occasionally adds a mild unsupported inference (for example a work-related cause for distance or warm regard from Stars alone). D had the lowest unsupported-claim rate but did not eliminate that failure entirely.

### Where D improves most

| Group | A mean rank | B | C | D |
| --- | ---: | ---: | ---: | ---: |
| Exact four regressions | 3.375 | 2.250 | 3.000 | **1.375** |
| Multilingual | 4.000 | 2.167 | 2.833 | **1.000** |
| Grand Tableau | 3.000 | 3.000 | 3.000 | **1.000** |
| Petit Tableau | 3.000 | 3.000 | 2.500 | **1.500** |
| Sentence-3 | 3.917 | 2.028 | **1.917** | 2.139 |
| Same-cards pair control | 4.000 | **1.750** | 2.000 | 2.250 |

- All four exact regressions are answered directly at D's primary setting. In `reg-a`, D no longer imports a workplace conflict into the relational Whip–Fox question. In `reg-d`, it gives a reasoned mixed/tendency answer rather than repeating pair aphorisms.
- D outputs the Answer and Explanation in the original question language (Dutch, Spanish, Japanese cases). B/C were English-only by their tested prompt.
- D has the highest traditional card-fidelity and spread-fidelity scores; its spread-fidelity score is `5.00` overall. It still named one undrawn card (`Heart`) in a contrast statement (“not the Heart's affection”) in the single-card case. That is not an invented present card, but it shows the “only listed cards” instruction is not absolute.

### Grand Tableau and positional accuracy

Blind Grand Tableau spread-fidelity scores (two cases): **A 5.00, B 2.75, C 2.50, D 5.00**. Grand Tableau mean rank: **D 1.00**, A/B/C all 3.00.

In the final D outputs, every explicit position and house statement in both GT cases was checked against the draw: no wrong house or position claim was found. Examples:

- `reg-d`: Woman at 11 in Whip; Clouds in Woman's house; Ring in Coffin; Heart in Stars; Key in Stork; Man in Anchor; Mountain in Bear; Cross in Cross — all correct for that draw.
- Finance GT: Fish, Anchor, Key, Mice and Cross all correctly in their own houses; Man and Woman correct at 28/29.

This is a material gain over B/C, which both made wrong centre/line/house claims in the final A/B/C run. The native facts supplied for D include the exact house names/occupants and significator positions, rather than asking the model to derive the mapping from IDs.

### Completion and failure

- Primary A/B/C/D: 30/30 completed each; no failures in the primary blind set.
- D: **30/30 completed**, one provider call each, no truncation and no repair/validation call.
- In the earlier 80/140/220 length sweep, B and C each had one failure at 220 words. D was tested only at its spread-dependent production-like budget in this round.

## Cost evaluation

All costs use actual provider token/cache usage. Final run actual spend: D `$0.003057` including its warm-up. Including all D prompt preflights, D experiment spend was `$0.013258`; cumulative provider spend for the A/B/C/D programme is `$0.208524`.

### D vs A/B/C at the primary setting

| Architecture / setting | Calls | Input | Cached | Uncached | Output | Words | $/10k peak | $/10k off-peak | Off-peak target? |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| A production | 2 | 425 | 72 | 353 | 72 | 319 | $1.9258 | $0.9629 | average yes; sentence-5 no |
| B, 140 words | 2 | 1321 | 917 | 403 | 205 | 140 | $3.7196 | $1.8598 | no |
| C, 140 words | 1 | 1141 | 905 | 237 | 175 | 138 | $2.8631 | $1.4315 | no |
| **D, spread-dependent** | **1** | **1109** | **913** | **196** | **111** | **84** | **$1.9770** | **$0.9885** | **average yes** |

For A, output tokens cover only the short rewrite; its 319-word Explanation is local native prose. D's 84 words are the complete Answer + Explanation.

**D meets the `$1/10,000` target off-peak on average (`$0.9885`). It does not meet it at peak (`$1.9770`).** No architecture meets the target at peak based on these token counts; a ~100-token output alone costs more than `$0.0001` at peak.

### Cost by spread type

| Spread | A off-peak | B-140 off-peak | C-140 off-peak | D off-peak | D peak | D completed |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Sentence-3 | $0.9547 | $1.8387 | $1.4105 | **$0.9520** | $1.9039 | 18/18 |
| Sentence-5 | $1.0426 | $1.9682 | $1.4429 | **$1.0187** | $2.0374 | 5/5 |
| Petit Tableau | $0.9794 | $1.8422 | $1.5284 | **$1.1669** | $2.3338 | 3/3 |
| Grand Tableau | $0.8978 | $1.9222 | $1.5405 | **$1.2203** | $2.4406 | 2/2 |
| Single card | $0.8130 | $1.6904 | $1.3499 | **$0.7409** | $1.4818 | 1/1 |
| Daily card | $0.9435 | $1.7954 | $1.3259 | **$0.7439** | $1.4878 | 1/1 |

D is under the off-peak target for sentence-3, single and daily cards; just over for sentence-5 (1.9%); over for Petit Tableau (16.7%) and Grand Tableau (22.0%). Those larger spreads need more output and more dynamic input; shortening them further would reduce the explanation/evidence detail, so I did not sacrifice that merely to hit the number.

### Prompt and cache optimisation

Actual D development findings:

- A shorter static system prompt (3781 vs 4594 chars, same dynamic facts) reduced total input tokens from 1117 to 956 but reduced cached input from 905 to 653, increased uncached input from 213 to 303 and raised off-peak cost from `$1.0205` to `$1.1215` per 10k. Minimising total input alone was **not** cost-minimising.
- Prompt ordering kept the stable instructions/card cores/methods first and the per-reading question/cards/houses last. The final run cached `913/1109` input tokens overall (82.3%); Grand Tableau reached `1152/1333` and `1152/1328` (about 86.6%).
- Replacing redundant numeric card IDs with names in the dynamic card list, while keeping exact named house assignments, reduced uncached tokens and brought the average off-peak cost from `$1.0205` to `$0.9885` per 10k. ID-only preflight output had shown an invented undrawn card and wrong Grand Tableau house claims; named facts removed those observed errors.
- Final D prompt: stable system 4594 chars / 668 words; typical non-GT user prompt is a question, spread id, five card names and a length line. Grand Tableau replaces the card list with exact `position Card in House` facts plus significators.
- D output budgets: single/daily 55 words, 3-card 75, 5-card 90, Petit 100, Grand Tableau 110. Actual averages were 64/56/77/91/107/129 words respectively; GT overran its target most, which is visible in its higher cost.

## Potential production code reduction if D were approved

Do **not** treat this as implemented. Current code that exists specifically for question classification, semantic synthesis, pair/house prose and the two-call/rewrite pipeline totals **3,599 lines across 22 files** (line counts from current working tree):

- Native semantic/answer layer: `engine.ts` 263, `relation-graph.ts` 64, `contextual-narrative.ts` 327, `narrative.ts` 117, `ai-context.ts` 398, `question-router.ts` 107, `card-subjects.ts` 27, `knowledge/bank.ts` 66, five pair files 650, `knowledge/houses.ts` 53, `results-narrative.ts` 9.
- Two-call plumbing: `question-understanding.ts` 194, `question-understanding-service.ts` 734, `question-understanding-client.ts` 234, question-understanding API route 125, `results-narrative-service.ts` 169, narrative API route 62.

D would still need a single server call, route/client plumbing, structural output check and provider metrics; a conservative estimate is roughly 300–500 lines to add/adapt. That leaves a potential net reduction of roughly **3,100–3,300 lines**, before simplifying `structured-facts.ts` (285 lines) to the exact fact subset D needs and excluding test rewrites. The 630 authored pair entries and 36 authored house narratives would also leave the generation path. Native geometry, spread definitions, card cores/provenance and structural validation remain.

## Recommendation and experiment status

- **A should not remain the interpretation architecture**: cheap but weak on directness, coherence, uncertainty and question fidelity.
- **B's separate question-understanding call does not justify its cost premium over C** in this sample: about 30% more at the primary 140-word setting (21–43% across tested lengths). Its quality is essentially tied with C and below D on accuracy dimensions.
- **D is the leading candidate**: simplest one-call architecture, highest traditional/spread/language/uncertainty fidelity, best Grand Tableau and exact-regression results, 30/30 completion, average off-peak cost under target. C still wins slightly more head-to-head rank comparisons, so the quality edge is not decisive. D also still occasionally makes mild unsupported inferences; that remains a quality limitation.
- Do not merge, replace or deploy anything yet. The next decision is whether the offline evidence is sufficient for a production design proposal; the human blind packet remains available for an independent review.
