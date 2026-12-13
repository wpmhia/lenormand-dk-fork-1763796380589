# Architecture decisions — Lenormand Intelligence native interpretation engine

Date: 2026-12-13. Status: accepted.

## Context

The app delegates all interpretation to DeepSeek via the `ai` SDK. AstroDroid (commit
`f0dd0cff2792235597fd8cf48b0a33d8ba991325`) proved a fully deterministic replacement: authored
paragraph bank + declarative rules + planner + question router + Copy-for-AI export, with
editorial scripts and property-based test sweeps. This document records what we adopt, what we
reject and why. English-only output is a product requirement; the semantic layer uses stable
identifiers so additional languages can be added later without a second engine.

## Selected libraries (smallest demonstrable set)

| Library | Version | Role | Why it earns its place |
| --- | --- | --- | --- |
| `json-rules-engine` | 7.3.1 | Declarative rule firing over spread facts | Same engine AstroDroid's `evaluateRules` wraps. Declarative conditions keep obstruction→resolution logic out of bespoke `if` trees; rule execution stays separated from narrative selection. MIT, TS types included, runs in browser and Node, ~40 kB min, fully deterministic and offline. |
| `ts-pattern` | 5.9.2 | Exhaustive pattern matching over semantic effect pairs | Classifying (effect A, effect B) → semantic relation (reinforcement, obstruction, resolution…) is a match statement by nature. Match returns are exhaustive-checked, preventing silent fallthrough. MIT, zero deps, tree-shakeable. |
| `zod` | 4.x (present) | Knowledge schema validation, reading contract | Already the app's validation layer; schemas for knowledge entries + interpretation plan. |
| `fast-check` | 4.11.0 (dev) | Property-based tests over random valid spreads | Coverage sweeps (all 630 pairs, all houses) and random-spread invariants that example tests cannot give. |
| Vitest, Playwright | present | Unit/integration + E2E smoke | Already configured. |
| LanguageTool public API | dev-only script | English grammar/style screen over the knowledge bank | Not a dependency; calls the public API in a dev script like AstroDroid's `check-language.ts`. Never receives user readings. |

## Rejected alternatives

| Candidate | Verdict | Reason |
| --- | --- | --- |
| NLP.js (+ language packages) | Rejected | The ported AstroDroid router (word-boundary + stem matching, positional disambiguation) classifies realistic English Lenormand questions fully, transparently and deterministically. NLP.js adds classifier training data, tokenizer packages and a larger bundle for no measured gain on this task set; its probabilistic classifier would make the same question route differently across versions. |
| compromise / wink-nlp | Rejected | Same reasoning: heavier NLP pipeline than the task needs; the subject/intent lexicon is domain-specific authored content either way. |
| i18next | Rejected for now | There is no interface localisation state to manage and output is English-only. The knowledge layer is locale-structured by design (one English bank today, more later), matching AstroDroid, where i18next only carries interface strings. Adopting a runtime i18n library now adds an unused dependency. |
| Tracery, SimpleNLG, grammar generators | Rejected | Prohibited by the NLG philosophy (AstroDroid §3: tried, adds no quality, adds grammar risk). |
| open-source Lenormand datasets | Evaluated | No maintained permissively-licensed dataset of documented pair meanings found; existing practitioner compilations are copyrighted. Pair interpretations are therefore originally authored, labelled `original-contextual`, and never presented as historical doctrine. |
| text-similarity libs (string-similarity, etc.) | Rejected | Paragraph dedup uses exact-text matching in the planner plus an editorial near-duplicate heuristic in the review script; a runtime similarity dep buys nothing. |
| Python/Java/NLTK ecosystems | Rejected | Platform and maintenance burden; everything needed is available in the Node ecosystem. |

## Layer architecture (mapping to code)

```
lib/nlg/                 generic, domain-free (ported from AstroDroid src/lib/nlg)
  schema.ts              zod schemas: Selection, Section, Plan, Rule, KnowledgeBank
  rules.ts               evaluateRules(facts) -> Selection[] (json-rules-engine)
  planner.ts             collect (bank lookup, missing keys, dedup) + plan (groups/themes)
lib/interpretation/
  question-router.ts     subjects × intents × negation × ambiguity (English)
  structured-facts.ts    spread facts from geometry engine (single source of reading facts)
  knowledge/
    cards.ts             36 card entries: concepts, effects, per-subject meanings, provenance
    pairs/               630 unordered pair entries (+ direction notes where documented)
    houses.ts            36 house meanings + card-in-house semantics
    patterns.ts          3-card patterns, reinforcement/contradiction/obstruction sets
    bank.ts              assembled flat English paragraph bank (textKeys)
  engine.ts              spread facts + question → InterpretationPlan
  narrative.ts           InterpretationPlan → Plan (planner) → sections
  answer.ts              direct answers from the plan (yes/no, prediction, action, mixed)
  followup.ts            reinterpret existing cards for a follow-up question
  ai-context.ts          versioned self-contained export
```

Non-goals: no runtime dependency on AstroDroid; no third shared repository; the generic `lib/nlg`
layer stays domain-free so it could later be extracted, but is vendored here.

## Data and provenance model

Every knowledge entry carries `sourceIds` and a `reviewStatus`:

- `source-compared` — individual card general meanings already reviewed in `cards.json` (7 sources).
- `source-reviewed` — combinations checked against the documented sources we can verify.
- `tradition-dependent` — where Lenormand traditions disagree, the text says so.
- `original-contextual` — authored for this app; never presented as historical doctrine.
- `unreviewed` — quarantine bucket; excluded from production selection until reviewed.

The quarantined legacy pair dataset is treated as research material only; nothing is restored
without explicit review, and no source label is attached to original text.

## Decision log

1. Interpretation runs client-side: the engine and bank are plain TS modules imported by the
   reading page; no network round-trip is needed for interpretation. Server routes keep counters,
   history and rate limits that remain relevant to other functions.
2. The JSON `{reading, answer}` API contract is replaced by the native engine's structured plan;
   UI renders Answer above Reading, with technical details in a secondary view.
3. Geometry facts are computed once by the existing geometry engine and passed down; the NLG layer
   never recalculates positions.
4. Rule firing order + explicit `priority` produce deterministic selection; no randomness, no
   weights exposed, no confidence percentages.
