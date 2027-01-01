# Lenormand Interpretation and Knowledge Contract

## Interpretation inputs and independence

Each generation is independent. Its only interpretive inputs are the current question, the cards actually drawn, their order/positions/spread geometry, exact house and significator facts where applicable, and the source-compared card cores. Reading history remains a user-facing feature but is not sent to generation. Follow-ups receive the fixed spread, original question and active follow-up question; previous turns remain client-side display state only.

For a question-based reading, one DeepSeek Flash call understands the original question (in any language) and returns an English Answer using the exact drawn cards and positions, named valid relationships, houses, significators, traditional card cores and contextual combination notes for every valid adjacency. A deterministic English NLG Reading is generated locally from the full native spread facts and traditional knowledge. There is no language detection, translation, locale pack, second model call, semantic classifier or rewrite call. Answer length scales with spread size and question complexity without requesting an exhaustive card list.

Do not infer that two readings concern the same person or event. Do not use prior predictions, outcomes, notes, profiles or relationship history. No individual outcome is learned back into the system.

## Card-meaning provenance

`public/data/cards.json` preserves the public array shape and contains concise source-compared core meanings for all 36 cards with source IDs. `public/data/card-meaning-sources.json` defines those IDs and source scopes. Every card is explicitly `source-compared; expert review pending`; this is not a claim of independent expert approval. A small number of documented secondary readings are listed separately and are context-dependent.

The surviving 1799 *Das Spiel der Hoffnung* publication is a primary artifact for the deck/game and its early playful oracle layout. It is **not** a source for the modern fixed divinatory keyword glossary. Modern practitioner references are cited per card/source ID. The sources and their scopes are recorded in the JSON and linked on the card pages.

Core distinctions include:

- Cross (#36): burden, hardship, suffering, duty, difficult circumstances. Fate/faith or spiritual readings are secondary contemporary variants, not the core and not evidence of divine causation.
- Paths (#22): choices, alternatives, options, decisions, direction. It is not Cross (#36).
- Fox (#14): work/employment, strategy, self-interest, cunning, caution. Deception is contextual; Fox alone does not establish infidelity.
- Lily (#30): maturity, experience, peace, harmony, virtue, longevity. Sexuality is a documented but tradition-dependent secondary sense and does not establish sexual conduct.
- Fish (#34): money, business, commerce, resources, abundance, flow. Some readings extend this to independence, but that is secondary and not a default romantic meaning.

## Pair meanings and educational reference material

`public/data/canonical-pairs.json` is the canonical source-reviewed registry and currently contains **zero** entries. The 630-authored original-contextual pair bank in `lib/interpretation/knowledge/pairs/` and the 36 authored house prose entries are application-authored contextual evidence, used for production contextual notes, Learn and reference display. They are not source-reviewed doctrine and not independent validation.

An uncatalogued pair is unknown as established doctrine. In a production reading, DeepSeek may synthesize the supplied card cores and contextual notes in the current question and spread, but it must present that as a contextual reading rather than a source-reviewed traditional pair. Reverse order matters when the spread's method uses order. Do not add entries to the canonical registry without a source, a scope note and a review status.

## Question, symbolism, and claims

The question sets the topic, not the facts. Its assumptions are not established merely because they appear in the question. Read the cards symbolically, distinguish suggestions from unknowns, and do not turn missing confirmation into the opposite or a continuation. Do not assign a named person, motive or event unless the current question/focus supports it. A card pairing is not proof that a real person acted in a particular way.

For line spreads, preserve order and read left-to-right. Choose the strongest contextual interpretation, explain its supporting combinations and mention materially conflicting indications. Do not mechanically list every pair, flatten the cards into keywords, or use generic coaching in place of a forecast. Predictive answers may state the strongest symbolic tendency, without guarantees or invented probabilities/timing.

## Spread-specific structure

- **Single/linear:** preserve the exact draw order and neutral position labels. A last card is not a universal outcome law.
- **Nine-card Petit Tableau:** supply the centre, rows, columns and both diagonals as geometry. Treat the centre as a focal influence; select relevant lines for the question rather than mechanically interpreting all of them. No artificial chronology or outcome position is imposed.
- **Grand Tableau:** preserve the 4×9 grid, all houses, and every valid adjacent relationship, not only significator neighbourhoods or the centre axis. A Grand Tableau is a complete 36-card reading: the Answer is proportionate but may be longer for complex multi-part questions, while the Reading covers the overarching structure, both significators, all four rows, all nine columns, relevant diagonals, meaningful card-house interactions, supporting/challenging evidence and an integrated synthesis. Every one of the 36 cards must be named and contribute meaningfully; do not turn the Reading into a list of card definitions or mechanically enumerate every combination. House facts are supplied explicitly and distinct from spatial adjacency; combination notes are supplied for every valid adjacent pair. A selected reading focus does not identify a person. Left/right/above/below are positional descriptions only. Mirrors, knight moves and other advanced techniques are not used as established app methods until sourced and regression-tested.

## Output and validation boundary

The production endpoint returns `{ answer, reading }`. The Answer is an English DeepSeek response proportionate to the spread and question; the Reading is deterministic English NLG. The interface renders Answer above Reading. The server validates transport success, non-truncation and a non-empty Answer, then generates the Reading locally. It performs no repair call, semantic regex check or second validation model. Evidence grounding and factual consistency are audited with deterministic unit tests and live semantic regression runs (`experiments/semantic-regression/`), which record actual failures and are not a guarantee of model correctness.

Provider failure, timeout, disabled configuration or incomplete output returns a retryable error. There is no fallback interpretation engine and no silent switch to an older reading. The temporary kill switch is `INTERPRETATION_KILL_SWITCH=true` (legacy alias supported).

## Editorial and quality review

The candidate D comparison and live production validation are documented in `experiments/shadow/report.md` and `experiments/shadow/migration-report.md`. Live validation covers all supported spreads, multilingual traffic, follow-ups, concurrency, cold/warm cache observations and provider failure behavior. Human-blind material and the final four-regression review packet remain available under `experiments/shadow/`.

Technical tests grepping prose are necessary but not sufficient; complete readings must be reviewed for directness, card fidelity, contextual relevance, coherent sequence, appropriate uncertainty and natural language.

## Source ledger

- [*Humoristische Blätter für Kopf und Herz* (1799), Internet Archive](https://archive.org/details/bub_gb_kU9CAAAAcAAJ) — historical game/deck artifact; not a fixed glossary of modern meanings.
- [Lenormand Reader: card-meaning index](https://www.lenormandreader.com/lenormand-card-meanings) — contemporary practitioner keyword reference and acknowledged variation.
- [Lenormand Reader: The Cross](https://www.lenormandreader.com/the-cross) — contemporary Cross meanings/variants.
- [Lisa Boswell: Crossroads/Paths](https://divinationandfortunetelling.com/articles/crossroads-meanings-and-combinations) — contemporary Paths/Roads interpretation.
- [Lisa Boswell: Fox](https://divinationandfortunetelling.com/articles/fox-meanings-and-combinations) — contextual work/cunning/deception uses.
- [Lenormand Reader: The Lily](https://www.lenormandreader.com/the-lily) — maturity/peace core and tradition-dependent sexuality variant.
- [Lenormand Reader: The Fish](https://www.lenormandreader.com/the-fish) — money/business/resources and secondary flow/independence readings.

These are source comparisons, not proof of a single universal school. No source is claimed for an individual pair unless recorded in `canonical-pairs.json`.
