# Hybrid architecture prototype — report for review

Status: experimental only. No production files were changed by this prototype, and nothing was committed, pushed, merged or deployed. The pre-existing v13 work was already present in commit `e482b38`; this prototype does not build on it.

## Proposed architecture

```
Native geometry + traditional knowledge + static locale pack
        ├── compact answer facts ──► one DeepSeek Flash call ──► concise Answer
        │                                                          (original language)
        └── full facts ──► deterministic NLG ──► Reading (original locale, or explicit English fallback)
```

- **DeepSeek:** one concise Answer call. It does not write the Reading, enumerate cards or make house/position claims when those facts are not supplied.
- **Deterministic NLG:** card cores, houses, geometry and template sections. It never receives a question classification, InterpretationPlan, semantic synthesis or answer instruction. No verdict is included in the Reading.
- **Daily Card:** remains local editorial content, zero provider tokens and zero cost.

## Reusable pre-migration code (`2c67886`)

| Component | Decision |
| --- | --- |
| `structured-facts.ts` | Reusable geometry: cards/positions, rows, columns, diagonals, triples, houses, significators. |
| `relation-graph.ts` | Reusable knowledge attachment for valid pairs/houses; no semantic classes/verdicts. |
| `knowledge/bank.ts`, `houses.ts`, `cards.ts` | Native knowledge sources; English source text and original-contextual provenance. |
| `contextual-narrative.ts` helpers | Reusable section/formatting mechanics (`section`, `capitalized`, `joinNatural`, card/house knowledge lookups, line/grid overview). |
| `buildAnswer`, `plan.synthesis`, `topicPositions`, plan-selected grid sections | **Not reused** — competing answer, semantic selection and plan dependency. |
| `engine.ts`, `question-router.ts`, `question-understanding.ts`, `results-narrative.ts`, `schema.ts` plan types | **Not restored** — semantic classification, evidence ranking, deterministic synthesis and rewrite plumbing. |

The old NLG was English-only, context/plan-dependent, and its GT branch covered only selected neighbours/houses rather than all 36 cards. The reusable part is the rendering mechanics and knowledge access, not the old semantic pipeline.

## Prototype implementation

- `locales/en.json`: stable-ID source pack: 36 cards, 630 pair notes, 36 house definitions, 6 spread labels/descriptions, section labels, localized role names and template set.
- `locales/{nl,de,da,fr,es}.json`: offline machine-generated translations with the same keys and placeholders. All are currently marked `reviewed: false`.
- `nlg.ts`: deterministic NLG with no model call and no question input.
  - Single: card core.
  - Lines: overview, all card cores, adjacent card-core combinations.
  - Petit Tableau: overview, all rows, all columns, all diagonals and card cores.
  - Grand Tableau: overview; both significators with position, house domain and nearest cards; all four rows containing every card with its house domain and core meaning; all nine columns with position/card content and a central pair combination. No extra GT diagonal geometry is invented.
- `answer.ts`: one compact DeepSeek Answer call. For GT, no house facts are supplied and the prompt forbids house ownership/occupancy claims. A compact house-map mode (`33:Key=>Cross` notation) was also prototyped for evaluation; see findings.
- `run-hybrid.ts`: generates representative samples, blind comparison material and cost measurements.
- `build-locales.ts`: one-time offline translation workflow.

## Multilingual locale packs

Translation was performed offline through DeepSeek in 95 calls, stored statically in the repository; runtime uses **zero translation calls**.

| Locale | Calls | Input tokens | Output tokens | One-time cost off-peak | Cost peak |
| --- | ---: | ---: | ---: | ---: | ---: |
| nl | 19 | 21,328 | 28,957 | ~$0.0206 | ~$0.0411 |
| de | 19 | 21,328 | 27,894 | ~$0.0197 | ~$0.0395 |
| da | 19 | 21,328 | 31,543 | ~$0.0210 | ~$0.0421 |
| fr | 19 | 21,328 | 27,654 | ~$0.0194 | ~$0.0387 |
| es | 19 | 21,328 | 26,416 | ~$0.0190 | ~$0.0380 |
| **Total** | **95** | **106,640** | **142,464** | **~$0.10** | **~$0.20** |

Storage: six packs total **597,454 bytes** (~583 KiB); about 92–105 KB per locale. The packs contain ~730 translated strings per locale (36 cards, 630 pairs, 36 houses, spread terms, templates).

**Review requirement:** these are unreviewed machine translations. Spot-checking found real grammatical issues (for example German “Dieses 3-Karten-Satz” and French “Ce Phrase”), so a human/linguistic review pass and a term glossary are required before treating any locale as production-ready. The 630 pair notes are stored/translated for Learn/reference; the prototype NLG deliberately does **not** inject them into the Reading because authored notes are domain-specific (e.g. `11.14` says “Conflict at work”) and would reintroduce topic bias. The Reading uses native card cores, house themes and geometry instead. This is a recommendation for review; the packs are ready for a later NLG variant that uses reviewed source-reviewed pair text.

## Cost results — actual provider usage

Hybrid prototype, 31 cases (all corpus spreads, multilingual, follow-up; Daily local), one compact Answer call per non-daily case, deterministic NLG local (zero provider tokens). Aggregate off-peak target `$1/10k` is met.

| Spread | Cases | Input | Cached | Uncached | Output | Off-peak /10k | Peak /10k |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Sentence-3 | 18 | 769 | 526 | 243 | 72 | **$0.8092** | $1.6184 |
| Sentence-5 | 6 | 780 | 533 | 247 | 68 | **$0.7965** | $1.5930 |
| Petit Tableau | 3 | 799 | 555 | 245 | 69 | **$0.7956** | $1.5913 |
| Grand Tableau | 2 | 943 | 576 | 367 | 71 | **$0.9930** | $1.9861 |
| Single card | 1 | 758 | 512 | 246 | 66 | **$0.7804** | $1.5607 |
| Daily card (local) | 1 | 0 | 0 | 0 | 0 | **$0** | **$0** |
| **Overall** | **31** | **760** | **516** | **244** | **68** | **$0.7903** | **$1.5805** |

Every off-peak spread is under `$1/10k`, including GT at `$0.9930`; peak costs are above target. Answer length averages 54 words; Reading lengths average 172 words overall (GT ~1,269 words) with no API cost. Cache figures are observed, not assumed.

### Comparison against the two baselines (same 30-case corpus)

| Architecture | Provider calls | Avg input | Cached | Output | Off-peak /10k | Peak /10k | Reading source |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| Original NLG (A) | 2 | 425 | 72 | 72 | $0.9629 | $1.9258 | Deterministic old NLG + DeepSeek rewrite |
| Candidate D | 1 | 1,109 | 913 | 111 | $0.9885 | $1.9770 | DeepSeek Answer + Reading |
| **Hybrid prototype** | **1 (+ local NLG)** | **759** | **512** | **68** | **$0.7961** | **$1.5921** | DeepSeek Answer + deterministic NLG |

The hybrid is ~17% cheaper than A and ~19% cheaper than D off-peak on the same corpus while keeping the Reading local.

### Compact house notation finding

A prototype `H33:Key=>Cross` house map was tested on three GT questions. It is compact and readable, but answers still produced inaccurate relational/adjacency claims and sometimes ignored the “no time” rule. A no-house Answer prompt avoids house hallucination but then must explicitly forbid all house/ownership/occupancy claims; the deterministic NLG carries accurate house detail. Recommended default for GT: **do not send house facts to the Answer call; forbid house claims; let the Reading supply full house relationships.** If house-specific answers are required, compact notation needs stricter wording/tests and will raise GT input cost/risk.

## Blind quality comparison

One independent blind LLM assessor scored 8 cases × 3 architectures (original NLG, candidate D, hybrid) with architecture labels and costs hidden. Raw scores: `evaluation/scores.json`; `evaluation/blind-comparison.md`.

| Metric (1–5, higher better except rank) | Original NLG | Candidate D | Hybrid |
| --- | ---: | ---: | ---: |
| Mean rank (1 best) | 3.00 | **1.25** | 1.75 |
| Directness | 3.00 | **5.00** | 4.75 |
| Traditional fidelity | 3.88 | **4.88** | **4.88** |
| Factual accuracy | 4.38 | **5.00** | **5.00** |
| Natural language | 2.88 | **5.00** | 4.38 |
| Coherence | 2.00 | **5.00** | 4.00 |
| Multilingual quality | 3.88 | **5.00** | 4.88 |
| Unsupported claims (5 = none) | 2.75 | **4.12** | 3.88 |

- Hybrid beats original NLG on every criterion and is close to D on directness/fidelity/accuracy. D still leads on natural language, coherence and unsupported claims.
- Hybrid’s main quality weakness is template repetition and keyword-list prose, especially in GT rows/columns and some machine-translated templates. One evaluator note also flagged a GT “early/later” phrase; the final prototype templates do not supply time semantics, but the Answer call still needs explicit no-time wording.
- The Japanese case: Answer is Japanese; Reading is English with `readingLocale=en` and `readingFallback=true`. This is transparent in prototype metadata, not a silent substitution.
- Manual review found that compact Answer facts still allow a model to make a few unsupported positional/adjacency claims despite “do not enumerate” instructions. The final recommendation is to make the Answer explicitly high-level and prohibit any position/house/adjacency claims not directly supplied; otherwise include a verified compact geometry map. This is a quality guardrail, not a new validator.

## GT diagonal research / limitation

The prototype adds **no** new Grand Tableau diagonal geometry. The current native method defines rows and columns for 4×9 and diagonals for 3×3; GT diagonal practice is not settled in the project's source set. The old project docs explicitly avoided declaring a 4×9 diagonal method. Any later diagonal addition needs a source review and method note first. The hybrid GT Reading currently covers all 36 cards through rows, columns, significators and house relationships.

## Complete sample outputs

Full complete Answers and Readings in seven languages and three GT fixtures are in `results/sample-readings.md`. Cost/sample records are in `results/hybrid-results.json`; the blind comparison is in `results/blind-comparison.md` and `evaluation/scores.json`. The Dutch GT fixture preserves the known positions from the report but the full 36-card real draw was not available in the conversation/repository; the unknown positions are filled deterministically and different cards. An exact replay still requires the complete 36-card layout.

## Recommendation before production implementation

1. Adopt `$1/10k` off-peak target; accept that peak pricing is about 2× and needs its own budget decision.
2. Build the hybrid in production only after a locale policy is agreed: six reviewed locale packs first; transparent English Reading fallback for unsupported languages (with UI label).
3. Keep Answer compact and high-level; do not let it generate card/house/adjacency specifics without supplied facts.
4. Use deterministic NLG on native card cores, house themes and geometry; exclude context-specific authored pair notes from generated Reading until reviewed/neutral pair texts exist.
5. Treat GT diagonals as unresolved method research.
6. Complete human review of machine translations and sample-readings before launch; estimated one-time translation cost is ~$0.10 off-peak / ~$0.20 peak, but review and maintenance of ~3,650 localized strings is the larger effort.

No production code, commit, push, merge or deployment was performed.
