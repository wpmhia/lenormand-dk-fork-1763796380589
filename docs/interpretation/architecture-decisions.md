# Architecture decisions — Lenormand Intelligence

Status: current. Date: 2026-12-14; updated 2026-12-20 for the single DeepSeek question-understanding boundary.

## Context

The application has four separated responsibilities:

- **Question understanding:** one server-side DeepSeek Flash call normalises any non-empty user
  question into validated structured English context. For real questions this is the sole
  question-understanding layer; there is no local NLP classifier or fallback interpretation.
- **Card interpretation:** the native deterministic Lenormand engine interprets the drawn cards,
  geometry, combinations and question context on the device.
- **Answer realisation:** the native NLG produces the complete English Answer and extended Reading.
- **Optional Answer polish:** DeepSeek rewrites only the completed native Answer as plain text to
  improve fluency, warmth and readability without changing meaning, conclusion, uncertainty or
  personal names.

Cards, readings, question text, plans and drawn-card geometry are never sent to the rewriting
call. Blank questions and daily cards stay entirely native.

## Current pipeline

```
Any-language question
  → one server-side DeepSeek Flash question-understanding call
  → validated structured English context (language, subject, intent, time, polarity, entities)
  → authoritative QuestionAnalysis
  → contextual card semantics (36 cards × life domains)
  → contextual combination semantics (630 pairs via relation class + domain meanings)
  → relation graph, aggregation and whole-spread narrative plan
  → discourse planning + natural-language realisation
  → Answer / Your reading / Reading details
  → optional plain-text rewrite of the short Answer only (native Answer retained on failure)
```

Blank questions and the fixed daily-card prompt skip the provider and go directly to the native
engine. If the provider is unavailable, disabled, rate-limited or returns invalid output, the
question-understanding route returns an explicit retryable error and the browser UI offers a retry
rather than a fallback reading.

Key modules:

- `lib/question-understanding-service.ts`: single server-only DeepSeek call with validation,
  cache, metrics, token/cost limits and kill switch.
- `lib/interpretation/question-understanding.ts`: shared schema, prompt, parsing and validation
  contract used by the service and route.
- `lib/question-understanding-client.ts`: browser client; posts only the question and optional
  follow-up context, and surfaces failures as retryable errors.
- `lib/interpretation/question-router.ts`: maps validated understanding directly into the
  authoritative `QuestionAnalysis` with no local entity classification, negation detection,
  timeframe extraction, semantic-target inference, proposition classification or ambiguity
  correction. A legacy rule helper remains only for direct callers that supply no validated
  understanding; blank questions and daily cards use the native predefined analysis.
- `lib/interpretation/language-codes.ts`: local ISO-639-3 normalisation for provider language
  names/codes without a language-detection dependency.
- `lib/interpretation/knowledge/context.ts`: structured contextual card meanings.
- `lib/interpretation/contextual.ts`: contextual pair and triple interpretation.
- `lib/interpretation/contextual-narrative.ts`: whole-spread narrative planning and English
  prose realisation.
- `lib/interpretation/engine.ts`: geometry facts, relation graph, evidence aggregation and
  interpretation plan. Both rule facts and the final plan consume the same effective analysis.
- `lib/interpretation/narrative.ts`: public `buildNativeReading` / `buildFollowUpReading` API.
- `lib/results-narrative-service.ts` + `app/api/readings/narrative/route.ts`: rewrite only the
  completed native Answer as plain text; no question, cards, plan, JSON response contract or
  semantic validator.
- `hooks/useNativeReading.ts`: caches question understanding by question and spread so card,
  significator and manual-focus changes reuse the same understanding without another API call.

## Decisions

1. **DeepSeek is the sole question-understanding layer.** One lightweight provider call converts
   the user's original question into the shared structured English context. No local NLP.js
   classifier, language detector or fallback semantic interpretation is used for real questions.
2. **Blank questions and daily cards stay native.** They skip the provider entirely. Local
   deterministic rules only serve these native boundaries, structural guard rails and manual
   focus correction when no structured understanding is supplied.
3. **Structured semantics rather than fixed pair paragraphs.** Traditional card cores are
   preserved; domain-specific expressions give each card contextual meaning. Combination
   meaning is derived from the two cards' semantics and their traditional relation class, so
   the same pair reads differently in love, career or housing.
4. **Whole-spread synthesis.** Linear spreads use opening, centre, closing and adjacent
   transitions with discourse connectors. Grids use centre, rows, columns, diagonals and houses;
   the Grand Tableau adds central cells, significators and relevant houses. Technical geometry
   and traditional meanings move to Reading details instead of interrupting the narrative.
5. **One authoritative analysis.** `resolveQuestionAnalysis` copies the validated contract
   directly into the native analysis and applies optional manual focus once. Follow-up
   references are resolved by DeepSeek from the supplied original-question and conversation
   context, never by local inheritance. It does not derive, repair or override subjects,
   intents, entities, negation, timeframe, semantic target or proposition fields locally.
6. **No classification prerequisite.** Cards and geometry are always interpreted. When a
   question is ambiguous or unrelated, the reading stays general, preserves the question and
   offers an optional concrete refinement instead of refusing ordinary questions.
7. **Privacy and constraints.** Only the question-understanding endpoint sends the question (and
   optional follow-up context) to DeepSeek. The Answer-rewrite endpoint sends only the completed
   native Answer as plain text; cards, plans, extended readings and the question stay local.
   No AI SDK is imported and no local question-understanding model is bundled.

## Rejected alternatives

- A local NLP.js fallback for question understanding: removed; provider failure is now an
  explicit retryable error and the native engine is not asked to guess a foreign question.
- The earlier full-reading rewrite and interpretation brief: removed; only plain-text fluency
  polishing of the completed native Answer remains, and the native engine and NLG own every claim and
  the final reading.
- Local language detectors and language-specific keyword dictionaries: removed in favour of
  provider-reported language normalised to ISO-639-3.
- Generic grammar generators / random text substitution: rejected; they add grammar risk and
  superficial variation without contextual meaning.

## Data and provenance

Every card profile carries source IDs and review status. Traditional pair texts remain in the
legacy knowledge bank as reference material, while the primary semantic layer is structured
contextual semantics; no unsourced claim is presented as historical doctrine. The Blocked
qualities are documented in `docs/interpretation/quality-report.md`.
