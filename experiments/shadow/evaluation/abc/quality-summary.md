# Blind quality evaluation — A / B / C

Completed **before** candidate D was introduced. Quality only; costs are not included here and were not shown to the assessors.

## Method

- Two independent blind LLM assessors scored 90 primary texts (30 cases × 3 architectures at their primary setting: A production, B-140 and C-140).
- The same two assessors scored 48 length texts (8 cases × B/C at 80/140/220 words). The 140-word texts reused the primary blind IDs and dimension scores.
- Texts were shuffled per case; architecture labels, prompts, costs and token counts were withheld. The key was not available in the evaluation directory.
- Inter-rater mean absolute difference on the 1–5 primary dimensions: **0.283** across 720 ratings.
- This is an **LLM-assessor screen, not a human panel**. Scores are useful for relative comparison and failure discovery, not ground truth.

Raw scores: `primary-scores-e1.csv`, `primary-scores-e2.csv`, `length-scores-e1.csv`, `length-scores-e2.csv`. Summary: `primary-summary.json`.

## Primary results (averaged over both assessors)

| Measure | A current | B (2 calls) | C (1 call) |
| --- | ---: | ---: | ---: |
| Mean rank (1 best, 3 worst) | 2.867 | 1.833 | **1.733** |
| Directness | 2.67 | 4.90 | **4.92** |
| Question fidelity | 3.35 | **4.97** | 4.95 |
| Traditional card fidelity | 4.70 | **4.88** | 4.87 |
| Spread fidelity | **4.85** | 4.60 | 4.57 |
| Coherence | 3.23 | **4.90** | 4.87 |
| Unsupported claims (5 = none) | 4.25 | 4.20 | **4.22** |
| Appropriate uncertainty | 2.38 | 4.55 | **4.63** |
| Language fidelity, English cases | 5.00 | 5.00 | 5.00 |
| Language fidelity, multilingual cases | 4.50 | 1.50 | 1.50 |

Rank-1 counts across the two assessors: A 1 and 2 of 30; B 13 and 14; C 16 and 14. B and C are effectively tied on overall rank; C has a small edge in directness, uncertainty and rank. A is clearly weakest on directness, coherence and uncertainty, while retaining the strongest geometric accuracy because its native geometry is deterministic.

Important spread findings:

- **Grand Tableau:** both B and C lose spread fidelity (B 2.75, C 2.50, A 5.00 on the two GT cases). Both make incorrect house/position or centre claims in at least one GT case.
- **Petit Tableau:** B and C both drop to 2.67 spread fidelity across the three 3×3 cases; they invent lines/centres or misidentify cards.
- **Linear spreads:** B and C are accurate on positions (about 4.9–5.0).
- **Multilingual:** B and C answer in English only because their tested prompts required English; A answers the short rewrite in the original language but its explanation remains English.

## Length trade-off (B/C, 8 cases)

| Variant | Mean rank (1 best, 6 worst) | Directness | Spread fidelity | Unsupported claims |
| --- | ---: | ---: | ---: | ---: |
| B/80 | 4.375 | 4.94 | 3.63 | 3.75 |
| B/140 | 2.875 | 4.88 | 3.94 | 3.81 |
| B/220 | 4.313 | 4.50 | 3.38 | 3.56 |
| C/80 | 3.313 | 4.94 | 4.19 | 3.88 |
| C/140 | **2.750** | 4.94 | 3.88 | 4.19 |
| C/220 | 3.375 | 4.94 | 4.31 | 3.69 |

`C/140` is preferred overall; `C/80` is somewhat weaker but still direct. Longer 220-word texts do not improve quality and increase unsupported claims and positional errors. The 80-word outputs are therefore a plausible cost-constrained setting, but not free quality-wise.

## Main conclusion for A/B/C

- A is the most geometrically literal route but fails the core task: it is weak on directness (2.67), coherence (3.23) and appropriate uncertainty (2.38), and its answer still repeats self-authored pair conclusions.
- B and C are close. B's costly extra question-understanding call does not produce a clear quality advantage over C. C is cheaper and at least as well ranked, but both share positional weaknesses on grids.
- The positional failures justify checking whether native facts need to be supplied more explicitly, rather than adding another semantic engine.
