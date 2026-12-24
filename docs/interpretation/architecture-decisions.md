# Architecture decisions — Lenormand Intelligence

Status: current. Updated 2026-12-24 for the English-only hybrid architecture.

## Context

The application is English-only in interface and output. A user question may be written in any language and is preserved unchanged in history and Copy for AI.

- **Native facts:** cards, exact positions, spread method, grid lines, Grand Tableau houses/significators and source-compared card cores.
- **Answer:** one concise DeepSeek Flash call understands the original question and returns an English Answer only. It receives unordered card names, significators present and traditional card cores; it is explicitly forbidden from making positional, directional, temporal, adjacency or house claims.
- **Reading:** deterministic English NLG generated locally from native facts, card meanings, house definitions, geometry and a conservatively filtered subset of concise domain-neutral pair titles. No model call, semantic engine or plan.
- **Local features:** Daily Card content, Learn/reference card meanings, card interactions and Copy for AI make no provider call.

## Current pipeline

```
Any-language question + unordered card names + significators + traditional card cores
  → one concise DeepSeek Flash call → English Answer
Native facts + card knowledge → deterministic English NLG → English Reading
  → UI, local history, shared reading, Copy for AI
```

No language detection, translation, locale packs or interface localization exist. Provider failure, timeout, disabled configuration or incomplete Answer produces a retryable error. No fallback engine, repair call or second model call exists.

## Key modules

- `app/api/readings/interpretation/route.ts`: request validation, rate limiting, provider failure mapping, no-store response.
- `lib/interpretation/config.ts`: model/base URL/timeout/pricing and `INTERPRETATION_KILL_SWITCH`.
- `lib/interpretation/service.ts`: exactly one `callDeepSeekChat` for the concise Answer, then local deterministic Reading generation.
- `lib/interpretation/prompt.ts`: compact English Answer prompt and Answer-only parser.
- `lib/interpretation/nlg.ts`: deterministic English NLG Reading for single, line, Petit Tableau and Grand Tableau; uses safe domain-neutral pair titles and falls back to card cores where a note is contextual.
- `lib/interpretation/client.ts`, `hooks/useReading.ts`: browser state for reading/follow-ups.
- `lib/interpretation/reading.ts`: technical details and saved-reading reconstruction.
- `lib/interpretation/structured-facts.ts`: geometry, positions, lines, significators and houses.
- `lib/copy-for-ai.ts`: local clipboard export (context version `lenormand.context.v6`).
- `lib/interpretation/relation-graph.ts`, `knowledge/bank.ts`, `knowledge/houses.ts`, `knowledge/pairs/*`: retained for Learn/reference material only.

## Decisions

1. **English-only product.** Interface, Answer and Reading are English. Original questions are preserved unchanged; no language detection/translation is performed.
2. **One Answer call.** DeepSeek generates only the concise Answer from overall card themes. It does not write the Reading or enumerate positions/houses.
3. **Local Reading.** Deterministic NLG generates the English Reading from full native facts and traditional knowledge. It never receives the question or generates a verdict/answer.
4. **Grand Tableau coverage.** The Reading covers all 36 cards through four rows, nine columns, both significators and card-house interactions. No unverified GT diagonal method is added; GT diagonals require source research first.
5. **Knowledge separation.** Source-compared card cores and house definitions drive generated Reading. Authored contextual pair notes remain for Learn/reference; production reuses only concise titles that pass a conservative domain guard, and never injects domain-specific notes as universal meanings.
6. **No hidden fallback.** Provider failures return a retryable error. Emergency stop: `INTERPRETATION_KILL_SWITCH=true` (legacy aliases honoured).
