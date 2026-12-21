# Root-cause analysis and consolidation plan

Branch: `refactor/single-interpretation-engine`

## Audit summary

The runtime has one external boundary (DeepSeek question understanding) and one public
reading entry point (`buildNativeReading`), but the native interpretation layer currently
contains several overlapping systems:

- `question-router.ts` (1,280 lines) carries a local rule classifier in addition to mapping
  validated understanding.
- `question-nuance.ts` re-classifies the normalized question with relationship-specific
  regex flags after question understanding has already produced the structured contract.
- `contextual-narrative.ts` (2,791 lines) independently re-ranks evidence, selects difficulty
  and resolution cards, classifies grid findings, and generates verdicts alongside the plan.
- `engine.ts` weights relation clusters with arbitrary multipliers and ratios, computes a
  primary theme from the first card of the first selected unit, and includes every grid edge
  and house as sentiment evidence in the Grand Tableau.
- `relation-graph.ts` builds a `graphology` graph object that no runtime consumer reads, and
  duplicates house themes/concept maps that also live in `knowledge/houses.ts` and
  `contextual-narrative.ts`.
- `lib/nlg/rules.ts` and `buildRules()` maintain a `json-rules-engine` rule set and facts object
  that the runtime narrative never evaluates.
- `knowledge/` spreads card profiles, contextual meanings, house definitions, pair overrides,
  pattern text and reference text across several files with local duplicates.

## Root causes of the reported defects

1. **Intent drift:** `buildContextualNarrative` selected the life-domain from the subject and
   then the emotional answer branch assumed a named person meant attitude toward the querent.
   Life-domain context was allowed to determine the semantic target. Fixed by adding the
   general-purpose `semanticTarget` field to the understanding contract and using it in the
   narrative; the domain now only selects contextual card vocabulary.
2. **Answer/reading contradiction:** the five-card answer appended its central triple's
   generic `triple-compounds` sentence, which said no counterweight existed, while the
   reading-level mitigation edge (`Snake → Clover`, `adverse-mitigated`) recognised later
   relief. The root cause is that triple classification used card polarity buckets rather than
   composing the adjacent pair relations. Fix: compose triples from their valid directed pair
   relations and preserve obstruction, mitigation, renewal and resolution as separate roles.
3. **Direction/verdict conflation:** symbolic direction (whether card evidence is supportive
   or obstructive for the subject) was used directly as yes/no support, without accounting for
   question desirability or negative/negated propositions. Fix: plan records symbolic
   direction, proposition desirability, polarity and proposition support separately; the NLG
   renders the verdict from the plan.
4. **Independent NLG evidence and verdict logic:** narrative helpers re-selected adverse and
   resolving cards and re-ranked grid evidence from the graph and aggregation. Fix: the engine
   selects evidence and semantic roles once; narrative only renders the authoritative plan.
5. **Grand Tableau over-aggregation:** all 36 cards, all adjacent pairs, all 46 triple windows
   and all house affinities entered sentiment aggregation. Fix: select only lines through the
   significators/centre and relevant cards, treat houses as contextual placement rather than
   automatic favourable/adverse evidence.
6. **Focused-card mismatch:** primary theme came from the first card of the dominant unit
   rather than from the documented focal card (significator/centre). Fix: derive the plan's
   focal card and primary theme from the documented focal position first.

## Removal and consolidation plan

### Remove

- `lib/nlg/rules.ts`, `lib/nlg/planner.ts`, `lib/nlg/index.ts`, `lib/nlg/schema.ts` after moving
  `Section` (the only runtime type used) into the interpretation schema.
- `buildRules()`, `factsForRules`, `Rule`/`Facts` plumbing and the `json-rules-engine` dependency.
- `graphology` dependency and the unused `RelationGraph.graph` object.
- `lib/interpretation/question-nuance.ts`; replace its contract-duplicated flags with
  validated understanding fields (assumption, negation, temporal orientation, semantic target,
  referenced events, requested answer type, stakes).
- Duplicate `HOUSE_THEMES` / `HOUSE_CONCEPT` maps in `relation-graph.ts` and
  `contextual-narrative.ts`; use the canonical definitions in `knowledge/houses.ts`.
- Duplicate adverse/resolving/ranking/verdict helpers inside `contextual-narrative.ts`; move
  evidence selection and semantic roles into the engine.

### Consolidate

- `knowledge/houses.ts` becomes the sole house model (theme, concept, opposition/support and
  relation text derivation).
- `knowledge/cards.ts` remains the single card profile; `knowledge/context.ts` the single
  contextual meaning table keyed by the same card ids; `PAIR_OVERRIDES` and relation metadata
  are the single pair semantic model.
- `engine.ts` becomes the single selection + evidence + plan builder:
  - spread-specific evidence selection (single, line, Petit Tableau, Grand Tableau);
  - unweighted outcome classes and explicit roles for obstruction, mitigation, renewal and
    resolution;
  - proposition desirability/polarity/support and verdict basis;
  - focal card, primary theme, selected combinations and conclusion evidence.
- `contextual.ts` renders pair and triple meanings from the engine's selected relations and
  composed triple semantics; no generic polarity override.
- `contextual-narrative.ts` only renders Answer, Reading and sections from the authoritative
  plan; it does not create its own verdict or re-rank evidence.
- `structured-facts.ts` records geometric direction, semantic card order and temporal status
  separately so grid spatial adjacency is never narrated as chronology.

## Methodological correction

The canonical methodology is documented in `docs/interpretation/architecture-decisions.md`
and `docs/lenormand-methodology.md`:

- established card cores and traditional line/tableau geometry are marked as traditional;
- pair/triple contextual composition is application-authored contextual semantics, not a
  historical claim;
- houses describe the life area in which a card operates; thematic fit is not a favourable
  verdict;
- direction describes the symbolic movement of evidence for the subject, while support
  describes whether that evidence supports the literal proposition asked;
- mitigation (partial relief), renewal (new opening), resolution (opening that meets the
  obstruction) and obstruction remain distinct.

## Quality gates

- Exhaustive semantic sweeps: all 36 cards, all 1,260 ordered pairs, all 42,840 ordered triples.
- Reproducible seeded property tests for five-card lines, Petit Tableau and Grand Tableau.
- Reference corpus across spreads, domains, semantic targets, positive/negative propositions,
  temporal contexts and multilingual normalizations.
- Same-plan assertion across Answer, Reading sections, Reading Details and Copy for AI.
- Full Vitest suite, TypeScript, lint, production build and full Chromium E2E before release.
