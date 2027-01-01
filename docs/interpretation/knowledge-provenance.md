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
- `context.ts`: compact evidence context for prompt v2 and Copy for AI context v7. Names valid adjacencies, keeps houses distinct and supplies the editorial combination note for every valid adjacency without significator/axis or polarity filtering.
- `prompt.ts`: 36 source-compared card cores, original question, exact positions, named valid relationships, houses, significators and all valid contextual combination notes; Answer must be English and grounded in that supplied evidence.
- `service.ts`: one DeepSeek call for the Answer, then local deterministic English NLG Reading; no second model call.
- `nlg.ts`: universal deterministic renderer for geometry groups, houses and significators using one combination interpretation function and one line interpretation function. No spread-specific NLG functions or semantic filtering.
- The 630 authored pair notes remain application-authored `original-contextual` evidence; domain-narrowed titles/notes were corrected at source to domain-neutral wording. `canonical-pairs.json` remains empty because none are source-reviewed. These notes are contextual prompt evidence, not claimed historical doctrine or independent validation.

## Educational/reference-only material

- `relation-graph.ts`: attaches retained reference notes to geometry for study.
- `knowledge/bank.ts`, `knowledge/pairs/*`, `knowledge/houses.ts`: shared contextual reference text used by production contextual notes, Learn and card detail reference notes.
- `lib/learn/*`: course/practice/explorer material; no model or network calls.

## Removed invented layers

Relation classes, symbolic direction, polarity/aggregation verdicts, generic semantic effects, domain replacement tables, pair overrides, artificial relevance scores, topic-card selection, deterministic narrative synthesis, question-understanding classification, separate rewrite and fallback engines.
