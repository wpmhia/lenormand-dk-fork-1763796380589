# Final architectural audit — Lenormand Intelligence native interpretation

Date: 2026-12-13. This document closes the transformation and records the final state.

## What the application is now

A fully autonomous Lenormand reading application. Interpretation is deterministic, runs on the
user's device, uses no language model, no external inference service, and requires no API key.
The intelligence lives in the software: an authored knowledge base (630 pair paragraphs, 36 card
profiles, 36 house themes, 10 curated sequence patterns plus 5 generic sequence readings, 16
subjects × 14 intents question leads, 4 directions × 14 intents answer patterns), a semantic
engine that reads obstruction, resolution, reinforcement and contradiction from the actual
geometry, and a narrative planner that selects authored paragraphs.

## Pipeline (as implemented)

```
Question + cards + spread + focus            (app/read/new, ReadingSetup)
  → useNativeReading (hooks/useNativeReading.ts)
    → routeQuestion                          (lib/interpretation/question-router.ts)
    → buildSpreadFacts                       (lib/interpretation/structured-facts.ts, from lib/grid-relations.ts)
    → buildInterpretationPlan                (lib/interpretation/engine.ts, ts-pattern + relevance)
    → evaluateRules                          (lib/nlg/rules.ts, json-rules-engine)
    → report                                 (lib/nlg/planner.ts, dedup + priorities + missing keys)
  → NativeReadingDisplay (components/NativeReadingDisplay.tsx)
      Answer first · Your reading · Follow-up · Copy for AI · Reading details
      + ClassicAnalysisDisclosure (traditional meanings, secondary view)
```

Layer separation is enforced: the narrative layer never recalculates geometry (it consumes
`SpreadFacts`), and the engine never writes prose (it produces `InterpretationPlan` with keys and
evidence).

## What was removed

- `@ai-sdk/deepseek`, the `ai` package, `lib/ai-model.ts`, `lib/reading-service.ts`,
  `lib/ai-access.ts`, `lib/prompt-builder.ts`, `lib/followup-prompt.ts`, `lib/simple-answer.ts`,
  `lib/lenormand-context.ts`, `lib/reading-context.ts`, `scripts/interpretation-eval.ts`,
  `/api/readings/interpret`, `/api/readings/followup`, `hooks/useAIAnalysis.ts`,
  `components/AIReadingDisplay.tsx`, `components/AIProviderPicker.tsx`.
- `DEEPSEEK_API` / `DEEPSEEK_MODEL` environment variables (source, `.env`, `.env.example`).
- Lockfile regenerated; verified by dependency inspection, source grep (zero matches for
  ai-sdk/deepseek/generateText in app source), and the architecture guard test
  (`lib/__tests__/no-automatic-ai.test.ts`) which fails the build if a model import or
  interpretation fetch is reintroduced.

## What was preserved

- All six spreads and their validated geometry (`lib/grid-relations.ts`, `lib/spread-definitions.ts`).
- Physical and virtual card entry, reading history, saved readings, sharing (HMAC links),
  counters, rate limits, analytics, educational content, visual identity.
- `docs/lenormand-methodology.md` remains the epistemic contract; the engine follows it (no
  timing dates, no invented persons, question presuppositions are not facts, GT houses are not
  neighbours, no mirroring or knighting).

## Ported from AstroDroid (commit f0dd0cff2792235597fd8cf48b0a33d8ba991325)

- The generic NLG layer (`lib/nlg/` ← `src/lib/nlg/`): zod schemas, json-rules-engine wrapper,
  planner with groups/priorities/dedup/missing-keys.
- The question router pattern (positional word-boundary matching, intent priority, honest
  refusal), reimplemented for English with Lenormand subjects/intents.
- Copy-for-AI export shape (versioned, self-contained, provenance-labelled).
- Editorial QA scripts (`scripts/editorial-review.ts`, `scripts/check-language.ts`), the NLG
  philosophy (`docs/NLG-LESSONS.md` → applied throughout), and the test patterns (golden tables,
  invariant sweeps, key↔fact correspondence).

## Quality assurance state

- 215 unit/integration tests (Vitest), including 630-pair coverage, all subject×intent leads,
  direction×intent answers, determinism, negation, assumptions, ambiguity, follow-up, Copy for AI,
  reading-history compatibility, and fast-check property sweeps over random valid spreads.
- 13 Playwright E2E tests (Chromium) covering the native flow, shared links, drawing, responsive
  layout; the architecture guard asserts no interpretation network call occurs.
- Acceptance corpus (`lib/__tests__/interpretation/acceptance.test.ts`): 12 curated cases with
  expected direction, prohibited unsupported claims, minimum narrative requirements.
- Editorial review (scripts/editorial-review.ts): zero open findings over the bank and eight
  representative readings; 444 template parallels documented as intentional (person-card symmetry
  and subject-factored leads that never co-occur in one reading). Generated example readings are
  committed under `docs/interpretation/example-readings.md` and read as complete texts.
- LanguageTool runs as a development-only script (`scripts/check-language.ts`) over the knowledge
  bank; it never receives user readings.

## Known limits (honest)

- The Grand Tableau reading foregrounds the significator area and question-relevant houses; it
  does not enumerate all 1,296 card-house relations in prose. Coverage is via the 36 house
  definitions and the engine's selection rules, and the full house table travels in Copy for AI.
- Pair direction: the bank holds the unordered traditional meaning; direction-sensitivity is
  carried by overrides and sequence patterns where documented. Where tradition gives one meaning,
  order does not invent a second.
- Non-English questions are not classified (refused honestly); output is always English.
