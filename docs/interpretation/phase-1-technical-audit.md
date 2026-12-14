> Historical migration audit (pre-native engine). It records what was removed when DeepSeek was replaced; current runtime architecture is described in `architecture-decisions.md` and `quality-report.md`.

# Phase 1 technical audit — Lenormand Intelligence → native deterministic interpretation

Audit date: 2026-12-13. Reference repository: AstroDroid, commit `f0dd0cff2792235597fd8cf48b0a33d8ba991325` (master), inspected in full (docs, `src/lib/nlg`, `src/lib/interpretation`, `src/lib/ai-context`, editorial scripts, tests, package.json).

## 1. Where interpretation depends on DeepSeek today

| Touchpoint | What it does | Action |
| --- | --- | --- |
| `lib/ai-model.ts` | `createDeepSeek`, reads `DEEPSEEK_MODEL` | Delete |
| `lib/reading-service.ts` | `generateText` call, DeepSeek `providerOptions`, timeouts, JSON parse of `{reading, answer}` | Delete; replaced by `lib/interpretation` |
| `lib/ai-access.ts` | Entitlement gate around model calls (always allowed) | Delete (nothing to gate) |
| `lib/prompt-builder.ts` | System prompt + facts + JSON output contract + token budget | Facts portion becomes `structured-facts.ts`; prompts deleted |
| `lib/followup-prompt.ts` | Follow-up system prompt | Replaced by deterministic follow-up |
| `app/api/readings/interpret/route.ts` | POST → rate limit → `generateReading` → `{reading, source: "deepseek"}` | Replace with native reading; route shrinks to contract validation or is removed |
| `app/api/readings/followup/route.ts` | POST → `generateModelText` | Replace with native follow-up |
| `lib/copy-for-ai.ts` | Builds external-assistant prompt from shared context | Keep, expand (§ Copy for AI) |
| `scripts/interpretation-eval.ts` | Real DeepSeek calls for offline eval | Delete; replaced by acceptance corpus tests |
| `.env` / `.env.example` | `DEEPSEEK_API`, `DEEPSEEK_MODEL` | Remove vars |
| `instrumentation.ts` | Logs resolved model id | Update |
| package.json | `ai`, `@ai-sdk/deepseek` | Remove; regenerate lockfile |

No SSE/streaming anywhere; "isStreaming" is a client flag. The UI never calls the model automatically (`lib/__tests__/no-automatic-ai.test.ts` guards this).

## 2. What can be preserved as-is

- Geometry and methodology: `lib/grid-relations.ts`, `lib/spread-definitions.ts`, `lib/spreads.ts`, `lib/significator.ts`, `lib/preview-geometry.ts`, `lib/daily-card.ts`, `lib/card-catalog.ts`, `lib/data.ts`, `lib/reading-contract.ts` (validation).
- Deterministic scaffolding: `lib/classic-analysis.ts`, `lib/combination-engine.ts` (geometry-aware pair selection, empty curated registry), `lib/sanitize.ts`, rate limiting, `lib/reading-storage.ts`, counters, share/history/completed routes, middleware, analytics.
- Deck, card selection, physical input, ReadingViewer, share, history, educational pages.
- `docs/lenormand-methodology.md` remains the epistemic contract (no timing claims, no invented persons, pairs uncited = unknown, GT houses ≠ neighbours, no mirroring/knighting).
- `public/data/cards.json` (36 cards with reviewed general meanings + sourceIds), `card-meaning-sources.json` (7 sources).

## 3. What must be replaced or built new

- `public/data/canonical-pairs.json` is empty (`pairs: []`, quarantine status); `lib/combination-engine.ts` `CURATED_PAIR_MEANINGS = []`. Pair interpretation is the central missing capability.
- Everything between "facts" and "text": question router, semantic knowledge base, interpretation engine, narrative planner, direct answers, follow-up.
- The output contract is preserved: markdown with `## Answer` above `## Reading`, plus a technical analysis view.

## 4. What is ported from AstroDroid

| AstroDroid module | Ported into | Adaptation |
| --- | --- | --- |
| `src/lib/nlg/{schema,planner,rules}.ts` | `lib/nlg/` | Same generic layer (authored-bank selection + json-rules-engine + planner with groups/priorities/dedup) |
| `src/lib/interpretation/question-router.ts` | `lib/interpretation/question-router.ts` | English subject/intent lists per Lenormand spec §6; negation, conditionals, presupposition flagging added; AstroDroid's positional matching preserved |
| `src/lib/interpretation/question.ts` | `lib/interpretation/question-reading.ts` | Structure (recognise line, honest refusal, subject factors) with Lenormand factors: subjects → cards/concepts |
| `src/lib/ai-context` | `lib/interpretation/ai-context.ts` | Versioned, self-contained export incl. native reading + answer |
| `scripts/{editorial-review,audit-interpretations,check-language,validate-nlg}` | `scripts/` | Lenormand bank + acceptance corpus |
| NLG philosophy (`docs/NLG-LESSONS.md`) | `docs/interpretation/nlg-philosophy.md` summary + bank design | Authored paragraphs only; selection on availability; no fragment composition |
| Test patterns (golden question table, invariant sweeps, key↔fact correspondence) | `lib/__tests__/interpretation/*` | fast-check sweeps over valid spreads |

## 5. Library selection (details in architecture-decisions.md)

Adopted: `json-rules-engine` (declarative rule firing), `ts-pattern` (effect classification), `zod` (already present; schemas + validation), `fast-check` (property tests), Vitest + Playwright (already present).

Rejected: NLP.js, compromise, wink-nlp (router benchmark: deterministic word-boundary classification matches AstroDroid's proven accuracy at a fraction of the bundle); i18next (no i18n UI state exists; knowledge layer is locale-structured TS modules — AstroDroid uses i18next only for interface strings, which we have none of); Tracery/SimpleNLG (prohibited by NLG philosophy); any LLM/SDK.

## 6. Constraints carried into implementation

- The question determines relevance and context, never the answer (a deception question must not fabricate deception).
- Every interpretive claim traceable to actual cards + valid relations in this spread (`Selection.facts`).
- No scores/weights/confidence percentages in user-facing text; priorities are internal only.
- Missing knowledge keys are surfaced in `Plan.missing` and answered honestly, never silently filled.
- Order-sensitive pairs: direction noted where documented; no 1,260 unique texts asserted where tradition gives one meaning.
- Grand Tableau: houses from deck numbers, neighbours from grid; no mirroring/knight moves.
