# Architecture decisions — Lenormand Intelligence

Status: current. Updated 2027-01-01 for evidence-grounded interpretation.

## Context

The application is English-only in interface and output. A user question may be written in any language and is preserved unchanged in history and Copy for AI.

- **Native facts:** cards, exact positions, spread method, rows/columns, named valid adjacencies, Grand Tableau houses/significators and source-compared card cores.
- **Answer:** one DeepSeek Flash call understands the original question and returns an English Answer only. It receives the drawn cards with positions, explicit named valid adjacencies, rows, houses, significators, card cores and contextual combination notes for every valid adjacency. Spatial adjacency, house occupation and thematic combination notes are kept distinct. No significator/centre-axis evidence filter is applied, and no outcome polarity is used to select evidence.
- **Reading:** one universal deterministic English NLG renderer generated locally from native facts, card meanings, house definitions, geometry and domain-neutral pair meanings. No model call, semantic engine or plan.
- **Local features:** Daily Card content, Learn/reference card meanings, card interactions and Copy for AI make no provider call.

## Current pipeline

```
Any-language question + exact drawn positions + named valid adjacencies + houses
  + significators + card cores + all valid combination notes
  → one DeepSeek Flash call → English Answer
Native facts + card knowledge → deterministic English NLG → English Reading
  → UI, local history, shared reading, Copy for AI
```

No language detection, translation, locale packs or interface localization exist. Provider failure, timeout, disabled configuration or incomplete Answer produces a retryable error. No fallback engine, repair call or second model call exists. There is no runtime semantic geometry validator; grounding is handled by authoritative evidence presentation, shared principles and regression evaluation.

## Version identifiers

- Prompt contract: `lenormand.hybrid.v2` (`lib/interpretation/prompt.ts`).
- Shared context contract: `lenormand.context.v7` (`lib/interpretation/context.ts`, used by Copy for AI).
- Update both identifiers whenever the interpretation contract changes.

## Key modules

- `app/api/readings/interpretation/route.ts`: request validation, rate limiting, provider failure mapping, no-store response.
- `lib/interpretation/config.ts`: model/base URL/timeout/pricing and `INTERPRETATION_KILL_SWITCH`.
- `lib/interpretation/service.ts`: exactly one `callDeepSeekChat` for the concise Answer, then local deterministic Reading generation.
- `lib/interpretation/context.ts`: compact evidence context shared by the Answer prompt and Copy for AI. Every valid adjacent pair receives its combination note; named adjacency and house lines are formatted explicitly.
- `lib/interpretation/principles.ts`: one shared interpretation standard for Answer, follow-ups and Copy for AI.
- `lib/interpretation/prompt.ts`: English Answer prompt with proportionate length targets and Answer-only parser.
- `lib/interpretation/nlg.ts`: universal deterministic English NLG renderer. Geometry facts determine groups, houses and significators; one combination interpretation function and one line interpretation function render every spread consistently.
- `lib/interpretation/client.ts`, `hooks/useReading.ts`: browser state for reading/follow-ups.
- `lib/interpretation/reading.ts`: technical details and saved-reading reconstruction.
- `lib/interpretation/structured-facts.ts`: geometry, positions, lines, significators and houses.
- `lib/copy-for-ai.ts`: local clipboard export (context version `lenormand.context.v7`).
- `lib/interpretation/knowledge/bank.ts`, `knowledge/houses.ts`, `knowledge/pairs/*`: shared card/pair/house reference used by contextual notes and Learn material. `relation-graph.ts` remains reference/study support.
- `experiments/semantic-regression/`: deterministic fixture, live framing runner and recorded audit report. `lib/__tests__/interpretation-semantic-regression.test.ts`: deterministic regression tests.

## Decisions

1. **English-only product.** Interface, Answer and Reading are English. Original questions are preserved unchanged; no language detection/translation is performed.
2. **One Answer call.** DeepSeek generates only the Answer from the complete supplied evidence. It does not write the Reading or enumerate every card.
3. **Local Reading.** Deterministic NLG generates the English Reading from full native facts and traditional knowledge. It never receives the question or generates a verdict/answer.
4. **Grand Tableau coverage and evidence symmetry.** The Reading covers all 36 cards through four rows, nine columns, both significators and card-house interactions. The Answer context supplies all valid adjacent relationships with the same note coverage, not only significator neighbourhoods or the centre axis. No unverified GT diagonal method is added.
5. **Knowledge separation.** Source-compared card cores, house definitions and application-authored domain-neutral pair notes are labelled as contextual evidence, not universal doctrine. House occupation and spatial adjacency remain distinct.
6. **Length proportionality.** Small spreads and simple questions keep concise targets; complex multi-part Grand Tableau questions receive more words and output tokens without requesting an exhaustive card list.
7. **No hidden fallback or runtime validator.** Provider failures return a retryable error. Grounding is tested by deterministic and live semantic regression evaluations; live evaluation results include failures and are not called independent validation. Emergency stop: `INTERPRETATION_KILL_SWITCH=true` (legacy aliases honoured).
