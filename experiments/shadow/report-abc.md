# Shadow experiment: current engine vs two model-interpretation architectures

Status: **experiment only**. No production code, route, UI, prompt, knowledge bank or deployment was changed. No winner is declared; blind human ratings have not been filled in.

Model: `deepseek-flash`. Pricing used: peak input cache-hit `$0.006/M`, cache-miss `$0.30/M`, output `$1.20/M`; off-peak is 0.5× those rates. Target: `$0.0001` per complete reading (`$1` per 10,000), including every provider call.

## What was run

- 30 fixed cases in [`corpus.json`](corpus.json): the four exact regression spreads, all supported spread types, pair-context controls (Whip–Fox in relationship vs work), multilingual Dutch/Spanish/Japanese, opposing questions, reversed sequence, same cards/different questions, unseen name, ambiguous/unrelated questions and a fixed-spread follow-up.
- 210 attempted readings per final run: A once, B and C at requested totals of 80, 140 and 220 words each.
- 330 measured provider calls: A 60, B 180, C 90. No repair or validator calls. Parsing only checks the two labelled parts exist and that provider output was not truncated.
- B and C receive only the supplied question/follow-up, spread method, card IDs in position order, and source-compared card cores. No pair narratives, house prose, subject replacement table, topic-card selection, polarity, scoring or question-meta are sent. Only the question text and drawn cards leave the app.
- A is the existing production path: DeepSeek question understanding, deterministic native reading (including the 630 authored pair notes), and the existing short-Answer rewrite.
- Prompt-cache warming was done once per system prompt and is excluded from per-reading metrics but included in actual spend.

Three prompt iterations were run. The first was a preflight; the second clarified position/houses after the preflight; the third removed redundant card names and sent card IDs only. The final measured run is prompt `lenormand.shadow-interpretation.v3`. The two archived preflight directories are kept for audit, and their provider spend is included in total experiment cost below.

## Quality comparison

**Human evaluation is pending.** The blinded material is ready:

- [`results/blind/primary.md`](results/blind/primary.md): 90 outputs, 3 per case, A vs B-140 vs C-140, shuffled, no architecture labels.
- [`results/blind/primary-ratings.csv`](results/blind/primary-ratings.csv): blank ratings for directness, question fidelity, traditional card fidelity, spread fidelity, coherence, unsupported claims, appropriate uncertainty and within-case rank.
- [`results/blind/length.md`](results/blind/length.md): 48 outputs for the 80/140/220 trade-off on eight cases, shuffled.
- [`results/blind/length-ratings.csv`](results/blind/length-ratings.csv): matching blank ratings.
- [`results/blind/blind-key.json`](results/blind/blind-key.json): do not open until scoring is complete.
- [`results/representative-outputs.md`](results/representative-outputs.md): unblinded representative verbatim outputs for A/B/C, including the exact regressions, Whip–Fox controls, multilingual, follow-up, Petit Tableau and Grand Tableau.
- [`results/prompts.json`](results/prompts.json): all actual system prompts, versions and every call's user prompt.

### What can already be observed without treating it as a human score

These are author observations for screening, not blind ratings:

- All primary outputs (A, B-140, C-140) completed. At 220 words there were 2 failures in 60 attempts (B and C each one): output lacked the `Explanation:` part and was incomplete. Every 80- and 140-word output completed.
- On the four exact regressions, A's deterministic synthesis does not answer the user directly in the expected way: it injects workplace conflict for the relational Whip–Fox question, and for the divorce-choice, another-woman and post-divorce happiness questions it summarises card evidence without a clear direct answer. At 140 words, B and C gave direct answers to all four.
- B and C no longer inject “work” for the relational Whip–Fox case but do use workplace context for the same cards with a job question. That specific wording defect is not simply reproduced from the pair bank.
- Unsupported causal or private-motive claims still appear. For example, for “Why does my partner feel distant?” both model outputs lead with work/obligations as the likely cause without that being established by the question or spread. On the unseen-name case both state positive feelings quite assertively.
- Grand Tableau positional fidelity is not reliable enough to accept on structural tests. In the final run B put Fish at position 4 in the finance spread and both B/C made incorrect centre/position/house statements in at least one Grand Tableau case. This needs direct spread-fidelity scoring; it is one reason not to treat a valid two-label response as a good reading.
- Identical cards under opposing formulations (“stay married?” vs “get divorced?”) produce opposing tendencies in B/C. That may or may not be appropriate question sensitivity; it should be scored explicitly under card fidelity vs question fidelity.

## Measured cost and quality–cost trade-off

Full tables, including per spread type: [`results/cost-tables.md`](results/cost-tables.md). Raw calls and readings: [`results/run.json`](results/run.json). Costs below are for completed readings; failed attempts are excluded from averages but their spend is counted in total experiment spend.

| Architecture / target | Completed | Calls/read | Cached input share | Output tokens | Words | $/reading peak | $/reading off-peak | $/10k peak | $/10k off-peak | Meets $1/10k? |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| A current baseline | 30/30 | 2 | 17% | 72 | 319 | $0.00019258 | $0.00009629 | $1.9258 | $0.9629 | off-peak average only |
| B, 80 words | 30/30 | 2 | 70% | 141 | 87 | $0.00029432 | $0.00014716 | $2.9432 | $1.4716 | no |
| C, 80 words | 30/30 | 1 | 79% | 108 | 83 | $0.00020567 | $0.00010283 | $2.0567 | $1.0283 | no (2.8% over) |
| B, 140 words | 30/30 | 2 | 69% | 205 | 140 | $0.00037196 | $0.00018598 | $3.7196 | $1.8598 | no |
| C, 140 words | 30/30 | 1 | 79% | 175 | 138 | $0.00028631 | $0.00014315 | $2.8631 | $1.4315 | no |
| B, 220 words | 29/30 | 2 | 70% | 298 | 218 | $0.00048407 | $0.00024204 | $4.8407 | $2.4204 | no |
| C, 220 words | 29/30 | 1 | 79% | 269 | 209 | $0.00039911 | $0.00019956 | $3.9911 | $1.9956 | no |

`Words` is the complete visible Answer + Explanation. For A, model output tokens cover only the short rewrite; the 319-word explanation is local native text and incurs no provider output cost, which is why A is cheap despite a long reading.

### Cost interpretation

- **No architecture meets the target at peak pricing.** Even a 100-token completion costs `$0.00012` at `$1.20/M` before any input. Input caching cannot recover that; A also fails at peak.
- **At off-peak, C at 80 words is closest** at `$1.0283` per 10,000, but still 2.8% over on average and over target on sentence-5, Petit Tableau, Grand Tableau and sentence-3 cases. Only single/daily cases are below `$1/10k`. A is `$0.9629/10k` off-peak on average but exceeds target for sentence-5 and has the known interpretation defects.
- **The separate understanding call adds cost.** B uses two calls and costs 21–43% more than C at the same length (for example B-140 `$1.8598/10k` vs C-140 `$1.4315/10k` off-peak). Whether B's extra call improves question fidelity enough to justify that premium is exactly what human scoring must determine.
- **Length savings are real:** moving C from 140 to 80 words reduces off-peak cost from `$1.4315` to `$1.0283` per 10k, while moving to 220 raises it to `$1.9956` and introduced a completion failure in this sample. Shortening quality is unproven; the blinded length package is provided for that judgment.
- Actual spend for the final run: **$0.063389** for 333 calls (including 3 warm-ups); the measured 330 calls used 234,309 input tokens (166,392 cached, 67,917 uncached) and 37,987 output tokens. Across all three iterations (preflight, clarification, compact IDs) actual provider spend was **$0.195266**.

The cost target cannot be met robustly by any candidate at 140 words at current prices. At 80 words it is close only off-peak and only for one-call C; peak pricing is out of reach without a much shorter output or a different price/model arrangement. No 140-word architecture is within budget. Quality ratings must be reviewed before choosing a shorter length or accepting a higher budget.

## Files and reproduction boundary

- Experiment runner: removed with the obsolete architectures; the original runner is recoverable from git history. Results and reports remain.
- Fixed input: [`corpus.json`](corpus.json).
- Final artifacts: [`results/`](results/).
- Archived preflight runs: [`results-pilot-v1/`](results-pilot-v1/) and [`results-pilot-v2/`](results-pilot-v2/).
- Not run/integrated: no production path, route, prompt, schema, package script or deployment was changed. No tests were added to production tests.
