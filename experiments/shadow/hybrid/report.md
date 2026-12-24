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

One compact DeepSeek call supplies: original question, spread id, card names in position order, significance positions, and optionally compact house mapping in evaluation mode. Default GT sends **no house facts** and explicitly forbids house claims. It omits verbose card/geometry/house definitions from the Answer call because deterministic NLG owns them. System prompt includes the stable card-core reference (~491 cached tokens average). Output is only one concise Answer, about 55 words average.

A compact `House 33:Key=>Cross` notation was tested on three GT questions: it was compact but answers still produced unsupported adjacency/relational claims, so it is not recommended as the default without further evaluation. The default high-level Answer avoids house-specific claims; NLG provides accurate house details. Manual and blind review found the finance GT Answer still used “early/later” phrasing despite the “position is not time” rule; the production prompt must explicitly forbid timeline/directional wording in Answer.

## Cost results

Measured live using actual provider usage; cache observed, not assumed. 31 cases (30 corpus cases + follow-up; Daily local).

| Spread | Cases | Input | Cached | Uncached | Output | Off-peak /10k | Peak /10k |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Sentence-3 | 18 | 764 | 512 | 252 | 65 | **$0.7846** | $1.5692 |
| Sentence-5 | 6 | 775 | 469 | 306 | 67 | **$0.8741** | $1.7482 |
| Petit Tableau | 3 | 794 | 555 | 240 | 69 | **$0.7901** | $1.5803 |
| Grand Tableau | 2 | 938 | 576 | 362 | 67 | **$0.9585** | $1.9171 |
| Single card | 1 | 753 | 512 | 241 | 65 | **$0.7669** | $1.5337 |
| Daily card (local) | 1 | 0 | 0 | 0 | 0 | **$0** | **$0** |
| **Overall** | **31** | **755** | **495** | **260** | **64** | **$0.7878** | **$1.5756** |

Same 30-case corpus comparison:

| Architecture | Calls | Input | Cached | Output | Off-peak /10k | Peak /10k |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Original NLG (A) | 2 | 425 | 72 | 72 | $0.9629 | $1.9258 |
| Candidate D | 1 | 1,109 | 913 | 111 | $0.9885 | $1.9770 |
| **English hybrid prototype** | **1 + local NLG** | **754** | **491** | **64** | **$0.7936** | **$1.5871** |

All off-peak spreads are under `$1/10k`, including GT at `$0.9585`; the aggregate target is met. Peak pricing is about 2× and above target. This is the intended trade-off; no peak guarantee.

## Blind quality comparison

One independent blind LLM assessor scored 8 cases × 3 architectures (original NLG, candidate D, hybrid); scores are in `evaluation/scores.json`.

| Metric (1–5, higher better except rank) | Original NLG | Candidate D | Hybrid |
| --- | ---: | ---: | ---: |
| Mean rank (1 best) | 3.00 | **1.38** | 1.62 |
| Directness | 2.50 | **5.00** | **5.00** |
| Traditional fidelity | 3.62 | **5.00** | 4.12 |
| Factual accuracy | 4.62 | **5.00** | **5.00** |
| Natural language | 3.00 | 3.50 | **3.75** |
| Coherence | 2.62 | **5.00** | 3.38 |
| Language compliance | 3.50 | 3.50 | **5.00** |
| Unsupported claims (5 = none) | 2.88 | **4.50** | 3.88 |

Hybrid wins all three multilingual-question cases because its Answer and Reading are English-only; candidate D and original NLG archive content sometimes remained in Dutch/Spanish/Japanese. D still leads on coherence/traditional synthesis; hybrid’s weakness is mechanical keyword/template prose and repeated card lists, not factual errors. The full blind material is in `results/blind-comparison.md` and `evaluation/`.

## Complete sample outputs

`results/sample-readings.md` contains:

- Complete English Answers and Readings for the same 3-card spread asked in English, Dutch, German, Danish, French, Spanish and Japanese (original question preserved; all output English).
- Three complete English GT samples (Dutch, German and Spanish questions), with full 36-card Reading coverage.

The Dutch GT regression fixture preserves the known positions from the report (Woman 5, Lily 13, Heart 17, Key 22, Clover 26, Cross 33, Anchor 35); because the complete 36-card real draw was not in the repository/conversation, the other positions are deterministically filled. An exact regression needs the full draw.

## Further simplification / open items

- Removed from the prototype: all locale packs, translation calls, language detection, language fields and fallback locale handling. This leaves no translation cost or locale storage.
- UI remains English-only and no i18n infrastructure was added; original questions remain preserved for history/Copy for AI.
- Remaining quality work before production: make Answer prompt explicitly forbid timeline/directional/adjacency claims, decide whether GT compact house map is needed, review whether authored pair notes should remain reference-only, and resolve GT diagonal method research.
- 31/31 answers completed; no truncation; no NLG provider calls; tests not production-integrated.

No commit, push, merge or deployment was performed.
