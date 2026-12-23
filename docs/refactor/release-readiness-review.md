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
- `closingMitigationForLine` now reads the mitigation role from the authoritative plan;
- `optionEvidence`, `compareAlternativeEvidence`, `evaluateClause`, `cardLeanScore` and their
  synonym/coefficient tables moved into the engine and are computed once into plan fields
  (`alternativeComparison`, `compoundClauses`);
- the NLG contains no card selection, lean scoring or direction verdict helpers.

Retained NLG responsibilities are pure sentence realization: choosing authored phrasing,
formatting card names and meanings, rendering plan sections and qualifications, and
constructing guidance prose from the plan's selected evidence.

## 2. Legacy classifier boundary

- `resolveQuestionAnalysis` no longer calls `routeQuestion` for blank questions; it returns a
  predefined native analysis (`understandingSource: "native-predefined"`).
- `buildInterpretationPlan` returns the same predefined native analysis for daily cards and
  blank questions before any legacy classifier path.
- The focal card is the central card whenever a spread has one; significators remain focal
  person cards but no longer displace the centre in smaller spreads. When both Man and Woman
  are present, reading order decides (no female priority default).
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

`reference-corpus.ts` now contains 22 reviewed cases covering single-card, three-card,
five-card, Petit Tableau and Grand Tableau spreads; all major life domains; state/person/event/
relationship/action targets; positive and negative propositions; past/present/future/mixed
time; and multilingual normalization. Proposition support is checked against card evidence
specific to the asked event (for example a favourable generic spread does not answer yes to a
house move it never addresses). The corpus checks semantic target, expected support where
fixed, directness, natural-language invariants, no placeholder/repeated-word artefacts and
Copy-for-AI parity.

## 5. Full Chromium E2E

The complete Chromium project was re-run after the final corrections: **31/31 tests passed**
across all 11 spec files (10 dev tests for diagnostics plus 21 production/UI tests, with the
reading-layout diagnostics test re-run in dev). The previous commit also passed 31/31.

## 6. Backward compatibility

The existing suite passed for saved reading parsing/storage, shared-link validation and
rendering, follow-ups, daily-card cache/generation, reading export/PDF data and Copy for AI.
`buildCopyForAiContext` now also exports the plan focal card, proposition and evidence roles so
the copied context and displayed reading share the same authoritative plan.

## 7. Expanded exhaustive coverage

- Exhaustive card/pair/triple invariants now run in every life domain (`QUESTION_SUBJECTS`,
  mapped through `meaningDomain`), not only the general domain: 16 domain sweeps × 42,840
  ordered triples plus all ordered pairs.
- Seeded property tests now use 12 seeds per spread type (five-card line, Petit Tableau,
  Grand Tableau) instead of 2.
- Reference corpus expanded from 7 to 22 cases.

## 8. Remaining complexity and retained layers

- `question-router.ts`: legacy direct-caller classifier retained only for backward-compatible
  tests/direct calls; production blank/daily paths are predefined and real questions map the
  validated DeepSeek contract directly with no local semantic repair or follow-up inheritance.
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

Verification: Vitest **654/654** across 59 files; TypeScript and test typecheck; ESLint;
production build `/read/new` 13.7 kB / **307 kB** first-load JS; Chromium **31/31** E2E;
not deployed.


## 9. Final semantic correctness pass (follow-up audit)

- Proposition support no longer averages individual card lean scores. It requires cards whose
  core concepts/subjects match the asked event and then derives support from the combination
  relations (triples, then edges) that contain those cards. Conflicting relevant combinations
  remain mixed; a favourable spread with no asked-event cards returns unclear.
- Question-contract fields (`isProposition`, `propositionDesirability`, `propositionConcepts`,
  `actionPhrase`) are produced and validated in the DeepSeek understanding layer (prompt v5).
  The engine consumes those fields and no longer parses proposition/desirability/action regexes.
- Negation and desirability are independent: the provider supplies desirability for the literal
  proposition; the engine no longer flips desirability from keyword lists.
- A compound clause with no matching card evidence now returns its own `unclear` conclusion
  instead of inheriting the whole spread's direction.
- Follow-up understanding now sends recent conversation context to DeepSeek and includes it in
  the cache key, so second follow-ups can resolve references to earlier follow-up turns.
- Reference corpus corrected and extended to 23 distinct reviewed cases with accurate
  translations, per-case entities, explicit alternatives for comparative questions and
  explicit expected answer patterns where reviewed.
