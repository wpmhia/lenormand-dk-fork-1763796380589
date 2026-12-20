# Release-readiness review

Branch: `refactor/single-interpretation-engine`

## 1. contextual-narrative.ts audit

The module is now 2,597 lines (from 2,791 at the start of the refactor and 2,645 before this
review). During the review:

- plan frame extraction (`action`, `personName`, `negativeOutcome`) moved into the engine plan;
- obstruction/resolution/mitigation card lookup now reads `plan.evidenceRoles`;
- grid/significator ranking moved out of the NLG module into the engine;
- the legacy question frame regex and duplicate negative-outcome regex were removed from the
  NLG module;
- `closingMitigationForLine` now reads the mitigation role from the authoritative plan.

Retained NLG responsibilities are sentence realization: choosing authored phrasing, formatting
card names and meanings, rendering plan sections and qualifications, and constructing guidance
prose from the plan's selected evidence. Retained helpers such as compound-question clause
rendering and alternative-comparison wording are template realization over the plan's cards,
not a second plan or card classifier. Further reduction is possible by moving compound-clause
evaluation into the plan, but no new framework was introduced here.

## 2. Legacy classifier boundary

- `resolveQuestionAnalysis` no longer calls `routeQuestion` for blank questions; it returns a
  predefined native analysis (`understandingSource: "native-predefined"`).
- `buildInterpretationPlan` returns the same predefined native analysis for daily cards and
  blank questions before any legacy classifier path.
- Production non-empty, non-daily questions use the validated DeepSeek understanding contract.
- `routeQuestion` remains exported as the legacy fallback for direct callers and the existing
  local regression corpus; it is not used for blank/daily production readings.

## 3. Exhaustive semantic invariants

`exhaustive-semantics.test.ts` now checks the entire model, not just execution:

- every card profile and contextual meaning exists;
- all 1,260 ordered pairs classify to a known relation and render deterministically;
- all 42,840 ordered triples satisfy:
  - adjacent pair composition equals `classifyPairRelation` on both sides;
  - difficulty/resolution/mitigation/closure/concept flags agree with each other;
  - compounding/closure triples never claim resolution or mitigation;
  - mitigation triples are explicitly marked mitigation and never resolution;
  - resolution triples carry resolution evidence;
  - rendered text contains no placeholders and states mitigation as partial;
  - non-resolution text does not claim a sustained resolution or “fully resolved”.

## 4. Reference corpus review

`reference-corpus.ts` covers five-card, three-card, Petit Tableau and Grand Tableau spreads;
relationship, career, money, general and event domains; state/person/event/relationship/action
targets; positive and negative propositions; temporal context; and Dutch-to-English
normalization. The test checks semantic target, expected proposition support where fixed,
no placeholder/repeated-word artifacts, no contradictory counterweight phrase, target-specific
phrasing, and Copy-for-AI parity with the displayed answer/reading.

## 5. Full Chromium E2E

The complete Chromium project was run as four fresh-server groups to avoid the sandbox
long-lived-server limit: **31/31 tests passed** across all 11 spec files (smoke, classic
analysis, shared links, draw, method selection, multilingual retry, semantic guidance,
reading layout/actions, responsive viewports and UI audit).

## 6. Backward compatibility

The existing suite passed for saved reading parsing/storage, shared-link validation and
rendering, follow-ups, daily-card cache/generation, reading export/PDF data and Copy for AI.
`buildCopyForAiContext` now also exports the plan focal card, proposition and evidence roles so
the copied context and displayed reading share the same authoritative plan.

## 7. Remaining complexity and retained layers

- `question-router.ts`: legacy direct-caller classifier retained only for backward-compatible
  tests/direct calls; production blank/daily paths are predefined and real questions use the
  DeepSeek contract.
- `contextual.ts`: deterministic pair/triple wording and concept composition for the canonical
  knowledge model.
- `engine-relations.ts`: semantic effect/relation composition, kept separate because it owns
  the distinction between obstruction, mitigation, renewal and resolution.
- `engine.ts`: authoritative selection, proposition support, focal card, evidence roles and
  plan construction.
- `contextual-narrative.ts`: deterministic NLG realization and analysis rendering; no provider
  calls and no independent evidence aggregation.
- `knowledge/*`: canonical card/context/house/answer/reference data; pair text bank remains as
  reference text and is not used as a second classifier.

Verification: Vitest **652/652** across 59 files; TypeScript and test typecheck; ESLint;
production build `/read/new` 13.7 kB / **306 kB** first-load JS; Chromium **31/31** E2E;
not deployed.
