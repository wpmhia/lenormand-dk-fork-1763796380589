# English-only hybrid architecture prototype — report

Status: experimental prototype under `experiments/shadow/hybrid/`; no production code was changed, and nothing was deployed. The application interface is English-only; DeepSeek Answer and deterministic NLG Reading are English-only. The original question (any language) is preserved unchanged in result/history/Copy-for-AI data.

## Architecture

```
Native English traditional knowledge + deterministic geometry
  ├── compact answer facts → one concise DeepSeek Flash call → English Answer
  └── full facts → deterministic English NLG → English Reading
```

- No language detection, translation, locale packs, interface localization, language selector or additional model call.
- No semantic engine, InterpretationPlan, deterministic verdict, competing answer, rewrite or validator.
- Daily Card is local editorial content: zero provider calls and $0.
- NLG uses no question or semantic plan, so it cannot generate a competing answer.

## Reusable pre-migration code (`2c67886`)

- **Reuse:** `structured-facts.ts` (cards/positions/rows/columns/diagonals/houses/significators), `relation-graph.ts` knowledge attachment, `knowledge/bank.ts`/`houses.ts`/`cards.ts` English knowledge, and formatting/section helpers from `contextual-narrative.ts`.
- **Do not restore:** `engine.ts`, `question-router.ts`, `question-understanding.ts`, `results-narrative.ts`, schema plan types, `buildAnswer`, `plan.synthesis`, `topicPositions` and plan-derived evidence selection.
- Old NLG was English-only already, but plan-dependent and its GT coverage was partial/selected. The prototype reuses mechanics, not the old pipeline.

## Prototype NLG

- Single: card core.
- Lines: overview, card cores, adjacent card-core combinations.
- Petit Tableau: overview, all rows, all columns, all diagonals, card cores.
- Grand Tableau: overview; both significators with position, house domain and nearest cards; all four rows containing every card with its house domain and core; all nine columns with cards and a central pair combination. Every one of the 36 cards appears. No extra GT diagonal geometry is invented; the project only defines 3×3 diagonals and GT diagonal method research remains pending.
- No synthesis/answer section. The `630` context-specific authored pair notes are not injected into generated Reading; they cause topic/context mismatch (e.g. `11.14` says “Conflict at work”). They remain in the native knowledge bank for Learn/reference. Card cores and house themes supply the Reading.
- Deterministic NLG provider cost: **$0** (local CPU only).

## Answer call and token audit

One compact DeepSeek call supplies the original question, spread id, **unordered** card names and significator names only. Positions, adjacency, geometry, directions, timing and houses are omitted from the Answer call and explicitly forbidden in the prompt; the Answer stays focused on the question and overall card synthesis. System prompt includes the stable English card-core reference (~533 cached tokens average). Output is one concise English Answer, about 55 words average.

A compact `House 33:Key=>Cross` notation was tested earlier on three GT questions; it was compact but answers still produced unsupported adjacency/relational claims, so it is not included in the frozen design. The separate deterministic Reading supplies all positional and house detail.

## Cost results

Measured live using actual provider usage; cache observed, not assumed. 31 cases (30 corpus cases + follow-up; Daily local).

| Spread | Cases | Input | Cached | Uncached | Output | Off-peak /10k | Peak /10k |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Sentence-3 | 18 | 768 | 519 | 249 | 67 | **$0.7885** | $1.5770 |
| Sentence-5 | 6 | 775 | 576 | 199 | 67 | **$0.7193** | $1.4386 |
| Petit Tableau | 3 | 785 | 640 | 145 | 70 | **$0.6542** | $1.3084 |
| Grand Tableau | 2 | 854 | 640 | 214 | 70 | **$0.7564** | $1.5129 |
| Single card | 1 | 761 | 512 | 249 | 63 | **$0.7669** | $1.5337 |
| Daily card (local) | 1 | 0 | 0 | 0 | 0 | **$0** | **$0** |
| **Overall** | **31** | **751** | **533** | **219** | **65** | **$0.7339** | **$1.4678** |

Same 30-case corpus comparison:

| Architecture | Calls | Input | Cached | Output | Off-peak /10k | Peak /10k |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Original NLG (A) | 2 | 425 | 72 | 72 | $0.9629 | $1.9258 |
| Candidate D | 1 | 1,109 | 913 | 111 | $0.9885 | $1.9770 |
| **English hybrid prototype** | **1 + local NLG** | **750** | **529** | **65** | **$0.7373** | **$1.4745** |

All off-peak spreads are under `$1/10k`, including GT at `$0.7564`; the aggregate target is met. Peak pricing is about 2× and above target. This is the intended trade-off; no peak guarantee.

## Blind quality comparison

One independent blind LLM assessor scored 8 cases × 3 architectures (original NLG, candidate D, hybrid); scores are in `evaluation/scores.json`.

| Metric (1–5, higher better except rank) | Original NLG | Candidate D | Hybrid |
| --- | ---: | ---: | ---: |
| Mean rank (1 best) | 3.00 | **1.38** | 1.62 |
| Directness | 3.12 | **5.00** | **5.00** |
| Traditional fidelity | 3.25 | **4.88** | 4.38 |
| Factual accuracy | 4.38 | **5.00** | 4.88 |
| Natural language | 3.25 | 3.50 | **4.75** |
| Coherence | 2.38 | **5.00** | 3.38 |
| Language compliance | 3.88 | 3.50 | **5.00** |
| Unsupported claims (5 = none) | 2.50 | **4.50** | 3.88 |

Hybrid wins all three multilingual-question cases because its Answer and Reading are English-only; candidate D and original NLG archive content sometimes remained in Dutch/Spanish/Japanese. D still leads on coherence/traditional synthesis; hybrid’s weakness is mechanical template prose and repeated card descriptions in the long Grand Tableau, not factual errors. The full blind material is in `results/blind-comparison.md` and `evaluation/`.

## Complete sample outputs

`results/complete-examples.md` contains one complete English Answer+Reading for every supported spread (including the Dutch GT question). `results/sample-readings.md` contains:

- Complete English Answers and Readings for the same 3-card spread asked in English, Dutch, German, Danish, French, Spanish and Japanese (original question preserved; all output English).
- Three complete English GT samples (Dutch, German and Spanish questions), with full 36-card Reading coverage.

The Dutch GT regression fixture preserves the known positions from the report (Woman 5, Lily 13, Heart 17, Key 22, Clover 26, Cross 33, Anchor 35); because the complete 36-card real draw was not in the repository/conversation, the other positions are deterministically filled. An exact regression needs the full draw.

## Production simplification audit (for a later integration, not done here)

Current production is still the v13 single-call D pipeline. If the frozen hybrid is approved, the following become unnecessary or must change:

- `lib/interpretation/prompt.ts`: remove the v13 Grand Tableau “900-word Reading / 3,200 token” instructions, the `Reading:` model-output contract, and the per-spread model-output budget map; replace with the compact concise-Answer prompt. The full card/geometry/house facts remain available to local NLG, not to the Answer prompt.
- `lib/interpretation/service.ts` / `client.ts` / `types.ts` / API response: the model call returns only the concise Answer; the Reading is produced locally by deterministic NLG. The existing model `Reading` field/usage/cost-total semantics must be narrowed and the UI/history/share should still receive Answer+Reading.
- `lib/interpretation/reading.ts` and `lib/copy-for-ai.ts`: update source/technical text and `lenormand.context.v5` wording from “one model call generates the reading” to “model Answer + deterministic NLG Reading”.
- `app/how-readings-work`, `app/privacy`, `app/terms` and `docs/interpretation/*`: update provider-data wording to say the model receives compact cards/question/significators for Answer; the Reading uses native deterministic English NLG; no model receives the full card explanation request. Preserve original question in history/Copy for AI.
- `experiments/shadow/hybrid/locales/*`, `build-locales.ts`, `translation-costs.json`: **already removed from the prototype**. No localization assets or translation calls are proposed for production; the interface, Answer and Reading are English-only.
- Keep `lib/interpretation/knowledge/pairs/*` and `knowledge/bank.ts` for Learn/reference. Do not inject the 630 contextual pair notes into generated Reading.
- No new packages or dependencies were introduced. The prototype removes translation/language infrastructure; no remaining production dependency was identified as newly unused in this audit.
- Current production v13 GT deep prompt changes are obsolete under the frozen architecture; they are not part of this experiment report.

## Further simplification / open items

- Removed from the prototype: all locale packs, translation calls, language detection, language fields and fallback locale handling. This leaves no translation cost or locale storage.
- UI remains English-only and no i18n infrastructure was added; original questions remain preserved for history/Copy for AI.
- Remaining quality work before production: human review of the prototype samples, decide whether authored pair notes remain reference-only, and resolve GT diagonal method research if that geometry is ever added.
- 31/31 answers completed; no truncation; no NLG provider calls; tests not production-integrated.

No commit, push, merge or deployment was performed.
