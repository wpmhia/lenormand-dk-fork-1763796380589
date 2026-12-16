# Architecture decisions — Lenormand Intelligence

Status: current. Date: 2026-12-14; modernized 2026-12-16 with an optional server-side editorial layer.

> **Modernization note (2026-12-16):** the local deterministic pipeline remains the authoritative
> interpreter and always produces the complete reading first. A feature-flagged DeepSeek Flash
> editorial layer (`lib/editorial/`, `app/api/readings/editorial`) can now polish clarity, coherence
> and narrative synthesis using a compact evidence-grounded brief, with strict token/cost budgets,
> validation, caching, metrics and immediate fallback. It is disabled by default and is not a
> dependency of normal functionality. See `docs/modernization/release-audit.md`.

## Context

The application previously delegated readings to DeepSeek through the `ai` SDK. That
external dependency has been removed: Lenormand Intelligence now runs locally, deterministically
and with no external inference API, API key or per-reading cost.

Astrodroid's current master branch was reviewed as an architectural reference. Its layered
approach was reused (locally trained NLP.js subject and intent readers, fixed model artefact,
explicit deterministic rules for structure, lazy loading, separate semantic and narrative
layers), while its Dutch/Danish infrastructure and astrological corpus/taxonomy were not ported.
Lenormand Intelligence is English-only.

## Current pipeline

```
English question
  → lazy local NLP.js classification (subject + intent, fixed model.json)
  → deterministic linguistic rules (negation, conditional, assumptions, stakes,
    ambiguous references, out-of-domain rejection, multi-subject order)
  → one authoritative QuestionAnalysis object
  → contextual card semantics (36 cards × life domains)
  → contextual combination semantics (630 pairs via relation class + domain meanings)
  → relation graph, aggregation and whole-spread narrative plan
  → discourse planning + natural-language realisation
  → Answer / Your reading / Reading details
```

Key modules:

- `lib/nlu/corpus.ts`, `lib/nlu/validation.ts`, `scripts/train-nlu.ts`, `lib/nlu/model.json`:
  English Lenormand training corpus, held-out validation cases and fixed trained model.
- `lib/nlu/engine.ts`: lazy NLP.js readers (life domain and intent) with deterministic local
  spelling normalisation and unseen personal-name masking.
- `lib/interpretation/question-router.ts`: explicit linguistic rules and the single
  `resolveQuestionAnalysis` entry point used by the engine, narrative, follow-up and AI export.
- `lib/interpretation/knowledge/context.ts`: structured contextual card meanings.
- `lib/interpretation/contextual.ts`: contextual pair and triple interpretation.
- `lib/interpretation/contextual-narrative.ts`: whole-spread narrative planning and English
  prose realisation.
- `lib/interpretation/engine.ts`: geometry facts, relation graph, evidence aggregation and
  interpretation plan. Both rule facts and the final plan consume the same effective analysis.
- `lib/interpretation/narrative.ts`: public `buildNativeReading` / `buildFollowUpReading` API.

## Decisions

1. **NLP.js for question understanding, not for interpretation.** Classification handles
   paraphrase, short questions, spelling slips and unseen names; a trained model is fixed at
   development time. Explicit rules remain where they are demonstrably better: negation,
   conditionality, presupposition handling, sensitive stakes, question structure and ambiguous
   references.
2. **Separate subject from intent.** Life domain and what the reader wants to know are two
   independent classifiers; both can hold multiple labels. Dimensions such as time, polarity,
   conditionality and yes/no shape are not forced into one exclusive class.
3. **Structured semantics rather than fixed pair paragraphs.** Traditional card cores are
   preserved; domain-specific expressions give each card contextual meaning. Combination
   meaning is derived from the two cards' semantics and their traditional relation class, so
   the same pair reads differently in love, career or housing.
4. **Whole-spread synthesis.** Linear spreads use opening, centre, closing and adjacent
   transitions with discourse connectors. Grids use centre, rows, columns, diagonals and houses;
   the Grand Tableau adds central cells, significators and relevant houses. Technical geometry
   and traditional meanings move to Reading details instead of interrupting the narrative.
5. **One authoritative analysis.** `resolveQuestionAnalysis` combines NLP.js output, follow-up
   inheritance and optional manual correction once. A manual focus can change one dimension
   without resetting the other, and an unknown question with a focus no longer produces a
   contradictory `understood: false`.
6. **No classification prerequisite.** Cards and geometry are always interpreted. When a
   question is ambiguous or unrelated, the reading stays general, preserves the question and
   offers an optional concrete refinement instead of refusing ordinary questions.
7. **Privacy and constraints.** No DeepSeek, no external LLM, no external inference API, no API
   keys, no runtime training, no transmission of questions. The NLU module is dynamically
   imported only when a reading is generated.

## Rejected alternatives

- External LLM APIs: rejected by product requirement (privacy, determinism, cost).
- Porting Astrodroid's Dutch/Danish readers: rejected because this app is English-only.
- Generic grammar generators / random text substitution: rejected; they add grammar risk and
  superficial variation without contextual meaning.
- Keeping the old keyword router as the primary recogniser: rejected after held-out comparison;
  it remains only as deterministic linguistic guard rails.

## Data and provenance

Every card profile carries source IDs and review status. Traditional pair texts remain in the
legacy knowledge bank as reference material, while the primary semantic layer is structured
contextual semantics; no unsourced claim is presented as historical doctrine. The Blocked
qualities are documented in `docs/interpretation/quality-report.md`.
