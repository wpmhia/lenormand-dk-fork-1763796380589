# Final architectural audit — Lenormand Intelligence

> Historical snapshot (2026-12-14). The editorial rewrite layer and the local NLP.js question
> understanding model described here have since been removed; question understanding is now handled
> only by the server-side DeepSeek Flash layer. The local deterministic card engine and NLG remain
> the base layer; see `docs/interpretation/architecture-decisions.md` for the current state.

Date: 2026-12-14. Status: historical snapshot.

## What the application is now

A local, deterministic Lenormand reading application. Interpretation runs in the browser with
no external LLM, API key, inference service or per-reading cost. The intelligence is split into
explicit, inspectable layers:

1. **Question understanding (historical)** — this snapshot used lazy local NLP.js classifiers
   for life domain and question intent. That local layer was later removed; current non-empty
   questions are normalised by the single server-side DeepSeek Flash question-understanding call.
2. **Authoritative analysis** — one `resolveQuestionAnalysis` object shared by the engine,
   narrative, follow-up and manual correction. Correcting one dimension does not reset another.
3. **Contextual card semantics** — all 36 cards with domain-neutral cores and expressions for
   relationships, marriage, friendship, family, communication, career, business, money,
   housing, education, travel, wellbeing and decisions.
4. **Contextual combination semantics** — all 630 pairs interpreted from the two cards'
   domain meanings and their traditional relation class, with directional notes where
   documented.
5. **Whole-spread reasoning** — geometry facts, relation graph, semantic aggregation, opening /
   centre / closing roles for lines, centre / rows / columns / diagonals for the Petit Tableau,
   and centre / significators / houses / focal lines for the Grand Tableau.
6. **Narrative planning and realisation** — an answer tied to the actual question, a connected
   reading with discourse connectors, and expandable Reading details containing traditional
   meanings, contextual meanings, geometry and supporting evidence.

## Question understanding and UI

The standard setup flow asks only for the question, spread, card-entry method and draw. The
former pre-reading Subject/Question Type controls and technical recognition messages were
removed. An optional "Advanced: correct reading focus" panel inside the result re-reads the same
cards without redrawing; editing the question clears any stale manual correction.

## What was removed

- `@ai-sdk/deepseek`, the `ai` package and all DeepSeek API routes, prompts, environment
  variables, provider pickers and legacy AI display components.
- The fixed-paragraph reading composition for primary output (the legacy bank remains as
  compatible reference data for tests and classic analysis).
- Dutch/Danish recognition lexicons and tests; the app is English-only.
- The pre-reading classification UI and the old contradictory manual-focus/facts state.

## What was preserved

- All six spreads and validated geometry (`lib/grid-relations.ts`, `lib/spread-definitions.ts`).
- The 36 card profiles, 630-pair reference bank, 36 houses, sequence patterns, relation graph,
  semantic aggregation, spread restrictions, reading history, physical/virtual entry, shared
  links, analytics and Copy for AI.
- The traditional-meaning provenance contract and high-stakes / private-thought safeguards.
- The automated guard against external AI inference (`lib/__tests__/no-automatic-ai.test.ts`).

## Reused from current Astrodroid master

- Separation of question understanding, semantic interpretation and narrative output, plus
  confidence-aware routing principles. (The locally trained NLP.js readers were later removed.)
- Proper separation of question understanding, semantic interpretation and narrative output.
- Editorial QA discipline and held-out acceptance testing. Only English-language pieces were
  adapted; Astrodroid's multilingual infrastructure and astrological corpus/taxonomy were not
  ported.

## Verification

- `bun run test -- --run`: full Vitest suite including coverage of all cards/pairs/domains,
  contextual reading comparisons, NLU held-out separation, determinism, property sweeps,
  acceptance corpus and external-AI guard.
- `bun run scripts/train-nlu.ts`: retrains and writes the fixed model.
- `bun run scripts/reading-quality-review.ts`: writes the quality corpus, controlled
  comparisons, before/after readings and metrics report.
- `bun run editorial-review`: regenerates the editorial report.
- Playwright smoke and responsive suites plus manual desktop/mobile browser verification of
  setup, drawing, results and post-reading focus correction.

## Known limitations

- Deterministic NLG is template-mediated: it is contextual and coherent, but cannot produce
  every rhetorical variation of a large language model.
- Unusual idioms, irony and arbitrary typos outside the small domain vocabulary remain hard.
- Non-English input is not supported by design.
- Symbolic readings avoid claiming private thoughts, medical facts, legal outcomes or
  guaranteed events; ambiguous questions stay general rather than inventing a subject.
