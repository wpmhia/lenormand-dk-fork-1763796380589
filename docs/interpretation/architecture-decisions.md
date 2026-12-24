# Architecture decisions — Lenormand Intelligence

Status: current. Updated 2026-12-24 for the single-call candidate D architecture.

## Context

The application separates native facts and card knowledge from interpretation:

- **Native facts:** the browser draws/shuffles cards and supplies the original question, card IDs in position order, spread method, exact grid lines, Grand Tableau houses and significators, and source-compared card cores.
- **Interpretation:** for question-based readings, one DeepSeek Flash call understands the question, reads the supplied spread and writes the complete Answer and Reading in the original question language.
- **Local reference features:** Classic analysis, Daily Card content, Learn modules and Copy for AI make no provider call.
- **Persistence and sharing:** reading text is kept in local history and share payloads; no account data is required.

## Current pipeline

```
Any-language question + exact native spread facts + traditional card cores
  → one server-side DeepSeek Flash call
  → { Answer, Reading } in the question language
  → UI, local history, shared reading, Copy for AI
```

Daily-card readings and local classic card meanings use no provider call. Provider failure, timeout, disabled configuration or incomplete output produces a retryable error. There is no fallback interpretation engine, repair call or separate question-understanding call.

## Key modules

- `app/api/readings/interpretation/route.ts`: request validation, rate limiting, provider failure mapping, no-store response.
- `lib/interpretation/config.ts`: model/base URL/timeout/pricing and `INTERPRETATION_KILL_SWITCH`.
- `lib/interpretation/service.ts`: exactly one `callDeepSeekChat` per successful reading.
- `lib/interpretation/prompt.ts`: stable system instructions, all 36 card cores, exact per-spread facts, structured Answer/Reading parsing.
- `lib/interpretation/client.ts`, `hooks/useReading.ts`: browser state for a reading and follow-ups.
- `lib/interpretation/reading.ts`: technical details and static saved-reading reconstruction.
- `lib/interpretation/structured-facts.ts`: grid geometry, positions, lines, significators, houses.
- `lib/copy-for-ai.ts`: local self-contained clipboard export (context version `lenormand.context.v5`).
- `lib/interpretation/relation-graph.ts`, `knowledge/bank.ts`, `knowledge/houses.ts`, `knowledge/pairs/*`: retained for Learn/reference material only.

## Decisions

1. **One model call.** Native code does not classify the question or synthesize an answer. DeepSeek receives only the unchanged question (plus the active follow-up wording when present), the drawn cards and positions, exact spread/grid/house facts, and traditional card cores.
2. **Native geometry is authoritative.** Position order, rows, columns, diagonals, centre, houses and significators are supplied explicitly. Position numbers are not time and lines are not fixed chronology.
3. **No authored pair narratives in generation.** The 630 authored pair notes and house prose are retained for Learn and the card detail reference view, with original-contextual provenance. They are not sent to the model.
4. **Original language.** The prompt requires Answer and Reading in the language of the original question.
5. **No hidden fallback.** Provider failures return a retryable error. The previous deterministic interpretation, question-understanding and rewrite stack is removed; Git history is the rollback path.
6. **Minimal validation.** The server checks transport success, non-truncation and the two labelled parts (Answer and Reading). It does not perform semantic classification or an extra repair/validation call.
7. **Privacy boundary.** A question-based reading sends the question, drawn cards, spread facts and card cores to DeepSeek. It sends no account data, profile, unrelated history or other metadata. Local history and Copy for AI remain on the device.
8. **Emergency stop.** `INTERPRETATION_KILL_SWITCH=true` (or legacy `QUESTION_UNDERSTANDING_KILL_SWITCH=true`) makes question-based readings show the explicit retryable error without calling the provider.

## Grand Tableau depth contract

The Grand Tableau uses a 900-word target and 3,200 max output tokens. The Answer stays concise; the Reading must integrate all 36 cards and cover the overarching structure, both significators, all four rows, all nine columns, relevant diagonals, meaningful house interactions, supporting/challenging evidence and an integrated synthesis. House facts are supplied as `House N (definition: house-card) — occupant: card` and may only be cited from that fact list. This raises GT output cost separately from shorter spreads; see `experiments/shadow/gt-depth-report.md`.

## Rejected alternatives

- Separate question-understanding call: higher cost with no demonstrated quality gain.
- Deterministic semantic synthesis or authored pair narratives in generation: distorted card meanings and produced generic conclusions.
- Self-authored topic-card replacement tables, polarity scores, question classifiers and deterministic direction verdicts: removed.
- A repair/validator model call or silent fallback to an older engine: unnecessary complexity and misleading reliability.
