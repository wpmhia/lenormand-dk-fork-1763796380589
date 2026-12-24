# Knowledge provenance — Lenormand Intelligence knowledge base

Nothing is labelled with a source it does not have.

## Verified inventory (2026-12-24)

| Layer | Count | Verified provenance |
| --- | --- | --- |
| Card core meanings | 36/36 | `public/data/cards.json`: `source-compared; expert review pending`; per-card `sourceIds` point to `public/data/card-meaning-sources.json`. Expert review is still pending. |
| Pair notes | 630/630 unordered pairs | Application-authored `original-contextual` text in `knowledge/pairs/*`. `public/data/canonical-pairs.json` has **zero** source-reviewed pairs. No historical doctrine claim. |
| House themes | 36/36 | Application-authored `original-contextual` wording of the standard house-of-card-N construct. No historical doctrine claim. |
| Pair overrides | 0 | Removed. Every former override had `sourceIds: []` and `reviewStatus: original-contextual`; no source-supported knowledge was lost. |

## Production interpretation path

- `structured-facts.ts`: literal spread geometry — positions, draw order, valid adjacent pairs, rows, columns, diagonals, centre/axis, significators and house positions.
- `prompt.ts`: 36 source-compared card cores, original question, unordered card names and significators; Answer must be English and avoid unsupported positions, directions, timing and houses.
- `service.ts`: one DeepSeek call for the concise Answer, then local deterministic English NLG Reading; no second model call.
- `nlg.ts`: deterministic Reading from spread geometry, card cores, house themes and domain-neutral pair titles. Domain-specific or contextual pair notes are excluded by a conservative guard and fall back to card cores; no verdicts or new pair data are added.
- The 630 authored pair notes remain `original-contextual` reference material for Learn and contextual display. Production reuses only their concise titles where the note stays free of life-domain narrowing; `canonical-pairs.json` remains empty because none are source-reviewed.

## Educational/reference-only material

- `relation-graph.ts`: attaches retained reference notes to geometry for study.
- `knowledge/bank.ts`, `knowledge/pairs/*`, `knowledge/houses.ts`: shared contextual reference text used by Learn and card detail reference notes.
- `lib/learn/*`: course/practice/explorer material; no model or network calls.

## Removed invented layers

Relation classes, symbolic direction, polarity/aggregation verdicts, generic semantic effects, domain replacement tables, pair overrides, artificial relevance scores, topic-card selection, deterministic narrative synthesis, question-understanding classification, separate rewrite and fallback engines.
