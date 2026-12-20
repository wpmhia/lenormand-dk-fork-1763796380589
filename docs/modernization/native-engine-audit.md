# Native interpretation engine correctness and quality audit

Date: 2026-12-17. Scope: deterministic engine, question understanding, geometry, directed
combinations, contextual semantics, narrative synthesis, Copy for AI and native-only operation.

> Historical audit: the editorial rewrite layer and the local NLP.js question-understanding model
> discussed in this snapshot have since been removed. See
> `docs/interpretation/architecture-decisions.md` for the current state.

## 1. Root causes fixed

- **Paid calls were opt-out, not opt-in.** Production defaulted editorial enhancement on and the
  local `.env` had the flag enabled. `readEditorialConfig` now defaults to native-only in every
  environment; `EDITORIAL_AI_ENABLED=true` plus a server-side key are both required, and
  `LENORMAND_NATIVE_ONLY=true` (or `NATIVE_ONLY_MODE`) hard-disables all paid calls even when
  legacy flags/keys are present. The kill switch still wins. Diagnostics report rendered source,
  fallback status and provider invocation count (0 in native-only mode).
- **Question analysis was reconstructed independently in `ai-context.ts`.** `buildAiContext` no
  longer calls `resolveQuestionAnalysis`; it consumes the authoritative `plan.analysis` (or an
  explicitly passed analysis) carried by the displayed reading, with a rules-only fallback solely
  for legacy standalone exports. The plan/schema now persist original/normalized question,
  detected language, entities, alternatives, explicit focus, understanding source and uncertainty.
- **Entity recognition was capitalisation-based.** Replaced with conservative context patterns and
  explicit brand/platform/place typing: Tesla is a brand, Snap a platform, obvious misspellings
  are omitted rather than becoming people. Narrative person-name handling uses the same extractor.
- **Question classes:** explanation questions (`Why is she emotionally distant?`, `Why is she
  driving around?`) are explanations, not predictions/yes-no. Explicit alternatives are extracted
  and answered conditionally without pretending the spread assigns cards to options. Mixed-domain
  social questions do not become medical from `stress`/`tension` alone. Follow-ups inherit context
  only when `originalQuestion` is supplied; independent questions keep unknown context unknown.
- **Grand Tableau centre:** positions 14 and 23 are the exact geometric centre axis; the 4-cell
  block 14/15/23/24 is separately documented as an interpretive convention; position 19 is no
  longer treated as central. Facts, relation-graph focal weights, narrative and editorial export
  use the axis/convention distinction.
- **Directed pair semantics:** unordered/canonical override lookup no longer leaks A→B semantics
  into B→A. Missing registry classes (`reopening`, `obstruction-standing`, `transformation`) were
  added with direction, priority, narrative frames and provenance; unknown relation classes never
  silently render as generic modification. Person cards use a `person-context` relation rather
  than extending adversity.
- **Petit Tableau:** all eight lines are evaluated/ranked; narrative selection is no longer limited
  to the four centre lines. It includes the strongest peripheral rows/columns and covers every
  drawn card, while avoiding a mechanical eight-line list.
- **Triple aggregation / prose:** added partial mitigation (`triple-adverse-mitigated`) and
  refined interrupted renewal wording (opening interrupted, not cancelled), fixed grammar/card
  coverage in triple texts, removed weak generic constructions and connected five-card answers
  with the central triple evidence.
- **Copy for AI:** context version `lenormand.ai-context.v3` contains real knowledge-bank card
  and combination meanings (no placeholder key text), exact directed relations, valid triples,
  groups, significators/preference, authoritative question analysis, actual plan summary,
  displayed reading, source (`native`/`enhanced`) and provenance. It explicitly states that the
  Copy action itself sent nothing and does not claim the app made no optional calls when it did.
- **History/shared views:** saved readings persist analysis, plan and reading source; shared
  readings pass their authoritative plan/analysis/source into the action export.

## 2. Changed files (primary)

- Interpretation: `lib/interpretation/engine-relations.ts`, `engine.ts`, `contextual.ts`,
  `contextual-narrative.ts`, `question-router.ts`, `question-nuance.ts`, `structured-facts.ts`,
  `relation-graph.ts`, `narrative.ts`, `schema.ts`, `ai-context.ts`, new
  `lib/interpretation/entities.ts`, new `lib/interpretation/language-detection.ts`,
  `lib/nlu/engine.ts`
- Editorial/export/UI: `lib/editorial/config.ts`, `types.ts`, `service.ts`, `brief.ts`,
  `lib/copy-for-ai.ts`, `components/CopyForAIButton.tsx`,
  `components/reading/ReadingActions.tsx`, `components/NativeReadingDisplay.tsx`,
  `components/ReadingDiagnostics.tsx`, `hooks/useEditorialReading.ts`,
  `hooks/useAutoSaveReading.ts`, `app/read/shared/[encoded]/page.tsx`,
  `lib/reading-storage.ts`, `lib/types/reading.ts`, `.env.example`
- Tests/docs: `lib/__tests__/native-quality-audit.test.ts`,
  `lib/__tests__/root-cause-corrections.test.ts`, `lib/__tests__/editorial.test.ts`,
  `tests/reading-layout-actions.spec.ts`, this document.

## 3. Representative before/after (generated from HEAD worktree vs current code)

Family Petit Tableau `4,23,8,18,20,9,21,13,28`, question “What is happening in our family?”
- **Before:** question route already family; narrative only drew the four centre lines; answer
  beat was generic ("holds an opening and a real obstacle together"); top row House–Mice–Coffin
  and bottom row Mountain–Child–Man were not synthesized.
- **After:** all eight lines ranked; reading includes House–Mice–Coffin as closure/withdrawal,
  Mountain–Child–Man as obstacle/child/male figure, Dog–Garden–Bouquet as friendship/social
  support, plus centre Garden; every card named; no banned generic construction.

Five-card `27,33,12,1,4`, question about message/contact:
- **Before:** answer stopped at Letter/Birds/House centre beat; Key's resolution was not carried
  into the direct answer.
- **After:** answer adds the central Key→Birds→Rider sequence, stating Key's opening is real,
  interrupted rather than cancelled, and must be carried through the conversation; Letter, Key,
  Birds, Rider and House all appear in answer/reading; no claim that Birds cancels Key.

Five-card `17,26,29,33,27`, “What does that new relationship look like?”:
- **Before:** intent was `current` and answer only described Stork/Woman/Letter; Book and Key
  were absent from the answer.
- **After:** intent `explanation`; answer includes Stork change, Book unknown/unspoken, Woman at
  centre, Key opening and Letter written contact, without guaranteeing a message is sent or
  inventing a private motive.

Travel decision Petit Tableau, “Should I travel alone or with someone?”:
- **Before:** generic decision answer ("alternatives carry different kinds of cost").
- **After:** alternatives extracted as `travel alone` / `with someone`; answer weighs both,
  explicitly says the spread does not assign cards to alternatives, and gives conditional advice.

Tesla alternative question:
- **Before:** Tesla capitalisation could be classified as a person; generic decision answer.
- **After:** entity `{ Tesla, brand }`; no person identity; answer contrasts the two explanations,
  states private motive cannot be established, and keeps card evidence grounded.

Grand Tableau fixture:
- **Before:** `centre` was position 19 (arithmetic middle of a 4×9 grid).
- **After:** `centre` position 14, `centreAxis` [14, 23], `centreConvention` [14,15,23,24];
  narrative describes the exact centre axis and the convention block as separate; position 19 is
  not referred to as central.

## 4. Native-only verification

- With `.env` configured `LENORMAND_NATIVE_ONLY=true` and `EDITORIAL_AI_ENABLED=false`, unit tests
  confirm `readEditorialConfig` yields `enabled: false`; with legacy flags/keys forced on, native-
  only still blocks provider calls (fetch spy invocation count 0; editorial meta
  `providerCalled: false`; normalization returns `native-neutral` without fetch).
- Browser test `tests/reading-layout-actions.spec.ts` draws a real native reading, asserts zero
  requests to provider hosts (`api.deepseek.com`, `api.openai.com`, `anthropic.com`), verifies
  Copy/Copy for AI/PDF share the displayed reading, Copy for AI output contains authoritative
  plan/no placeholder text and `Displayed reading source: native deterministic engine`, and
  diagnostics report `finalRenderedSource: "native"` and `providerInvocations: 0`.

## 5. Tests run

- Full Vitest: **494/494 passed** across 44 files (including 27 new native-quality audit tests).
- TypeScript: clean (`bun run tsc --noEmit`).
- Lint: 0 errors (Tailwind ordering warnings only).
- Production build: succeeds.
- Browser: focused Playwright actual reading/export/native-only flow passed; multilingual browser
  tests passed.


## 6. Independent review follow-up corrections

- Grand Tableau significator neighbours are ranked by question relevance, relation strength,
  directional clarity and positional importance (`rankSignificatorNeighbours`) instead of the
  first two edges.
- Five-card central triple explicitly selects positions `[2,3,4]`; test confirms Rider
  (position 4) reaches the direct answer.
- Directed combination export uses ordered contextual meaning (`interpretPairContext`) with the
  exact ordered relation, direction band and matching provenance; canonical unordered text is no
  longer mixed into reversed pairs.
- Alternative questions compare option-specific evidence from card vocabulary and acknowledge
  when a spread cannot discriminate; travel/children/Tesla regressions added.
- Language diagnostics keep `detectedLanguage` (original) distinct from `normalizedLanguage`
  (`eng` only when normalized).
- Provider diagnostics track normalization and editorial invocations separately plus total,
  with `null`/unknown when the status is not known; explicit false reports 0.
- Regression names replaced with fictional Nova/Casey across tests, validation corpus, model text
  and docs; repository scan confirms old names removed.
- Additional follow-up tests: **502/502 unit tests passing** (36 native-quality audit tests).

## 7. Final narrative quality and methodological audit

Regression fixture: Grand Tableau 4×9 (`10,1,12,5,19,11,26,32,9 / 15,35,14,36,2,30,21,27,4 /
22,17,7,31,6,3,16,28,34 / 18,33,8,20,13,24,25,23,29`), question “Should I contact my partner
tonight or tomorrow? Will she explain what happened, and what should I do about our relationship?”

### Semantic causes corrected

- **Compound question parsing:** alternatives were extracted across the whole question, so the
  second sentence became the second option. Choices are now taken only from the clause that poses
  the choice; time-choice clauses (“tonight or tomorrow”) are not stored as a fixed timeframe.
  Compound questions retain distinct decision, advice, future and explanation intents.
- **Grand Tableau geometry:** the 4×9 centre remains positions 14/23 (never 19). Vertical
  three-card windows were corrected to valid row spans (rows 1–3 and 2–4), removing out-of-range
  positions 37–45 and adding the missing top-row column windows.
- **Non-chronological grid prose:** grid triple interpretations never call a cell “closing” or
  “final”, never use “sequence” in a chronological sense, and read rows/columns as spatial
  combinations. The editorial brief no longer supplies opening/final-drawn cues for grids.
- **Semantic prioritisation:** card relevance now includes the card’s subjects and thematic
  concepts (so Ring and Mice are relevant to relationship strain), the primary significator is
  weighted above other positions, and meaningful tense combinations are ranked above mechanical
  neighbour order. Ring–Mice–Woman (positions 34–35–36) is the dominant evidence for the fixture
  and Letter–Man–Mice links the communication thread to the same strain.
- **Compound answers:** the answer separately addresses the contact decision without inventing a
  time, the possible explanation without guaranteeing it, the obstacle, relationship guidance,
  and what the cards cannot establish. A requested explanation is not treated as proof of
  wrongdoing.

### Before / after (answer)

- **Before:** “The question contrasts contact my partner tonight with tomorrow? Will she explain
  what happened, and what should I do about our relationship. … For tomorrow? Will she explain
  what happened, and what should I do about our relationship, the nearest placed evidence is
  Woman and Man …”
- **After:** “Making contact is possible with care, but the cards do not prescribe a specific time;
  choose a calm moment rather than treating either option as favoured. An explanation is not
  guaranteed on this showing: Ring–Mice–Woman shows commitment, a promise or a repeating bond
  worn down by worry or small ongoing hurts in the bond, with Woman at the centre of that strain.
  That obstacle matters for contact: Letter–Man–Mice links communication to the same strain, so
  words help most when they stay simple and unhurried. For the relationship, keep the next
  conversation specific and low-pressure: name the worry, ask whether they are willing to talk,
  and let the response show whether they will meet you halfway. The cards cannot establish what
  happened or guarantee an explanation, and an explanation would not by itself prove wrongdoing.”

### Verification

- New final-audit regression tests cover compound analysis, centre axis and valid grid windows,
  Ring–Mice–Woman prioritisation, no invented timing/chronology, conditional compound guidance,
  non-hardcoded output across different cards, and the v3 Copy for AI export.
- Full Vitest: **509/509 passed** across 45 files.
- TypeScript clean; lint 0 errors (Tailwind ordering warnings only); production build succeeds.
- Focused Chromium browser flow (`tests/reading-layout-actions.spec.ts`) passed after restarting the
  stale development server.
