# Knowledge provenance — Lenormand Intelligence native knowledge base

Nothing is labelled with a source it does not have.

## Verified inventory (2026-12-24)

| Layer | Count | Verified provenance |
| --- | --- | --- |
| Card core meanings | 36/36 | `public/data/cards.json`: `source-compared; expert review pending`; per-card `sourceIds` point to `public/data/card-meaning-sources.json` (modern practitioner references and the 1799 game/deck artifact). Expert review is still pending. |
| Pair notes | 630/630 unordered pairs | Application-authored `original-contextual` text in `knowledge/pairs/*`. `public/data/canonical-pairs.json` has **zero** source-reviewed pairs. No historical doctrine claim. |
| House themes | 36/36 | Application-authored `original-contextual` wording of the standard house-of-card-N construct. No historical doctrine claim. |
| Pair overrides | 0 | Removed. Every former override had `sourceIds: []` and `reviewStatus: original-contextual`; no source-supported knowledge was lost. |

## What remains in the native interpretation path

- `structured-facts.ts`: literal spread geometry — positions, draw order, valid adjacent pairs, rows, columns, diagonals, centre axis, significators and house positions.
- `relation-graph.ts`: attaches the documented knowledge-bank pair note to each valid pair and the house/card texts to each Grand Tableau placement. No relation classes, directions, affinities or scores.
- `card-subjects.ts`: explicit traditional topic cards (e.g. Ring for commitment, Heart for love, House for home, Fish for finances); no relevance scores.
- `engine.ts`: selects the traditional focal evidence (line pairs; centre/topic lines for the Petit Tableau; significator neighbours, centre-axis/topic/significator houses in the Grand Tableau) and frames it against the question. No polarity verdict.
- `contextual-narrative.ts`: deterministic presentation of the same authoritative meanings and geometry.
- DeepSeek call 1: question understanding only (`question`, `subject`, `intent`, `outcome`, `options`). DeepSeek call 2: plain-text rewrite of the completed native answer only.

## Removed invented layers

Relation classifications, `SymbolicDirection` and aggregation, favourable/unfavourable verdicts, generic semantic effects, the domain context replacement table, pair overrides, house affinity, reconstructed ordered/triple composition prose, artificial relevance scores/concept dictionaries, English question-classification regexes and intent-specific answer templates.
