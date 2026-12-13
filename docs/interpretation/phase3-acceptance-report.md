# Phase 3 acceptance report — the relational interpretation engine

Date: 2026-12-13. This report closes the architectural correction after the Phase 2 review.

## The five confirmed defects and their resolution

### 1. Question recognition suppressed the reading — FIXED
`narrative.ts` discarded movement and tension sections when the question was unrecognised.
Removed: `unitSelections` now selects every interpreted unit of the spread regardless of the
question; recognition affects relevance weighting (which units lead) and the answer, never the
coverage. Regression: `mandated-regressions.test.ts` renders both reference spreads under five
question modes (none, general, relationship, unrecognised, follow-up) and asserts identical card
coverage throughout.

### 2. Petit Tableau was not interpreted as a whole — FIXED
Direction was derived only from edges touching the centre; the narrative pattern came from the
middle row alone. Now: the relation graph carries all unique neighbour edges of the 3×3 (12
orthogonal + 4 diagonal) and all 8 three-card lines (3 rows, 3 columns, 2 diagonals).
`aggregateEvidence` weighs every one of them (focal × relevance × decisiveness); the narrative
selects the four centre-crossing sequences plus the remaining rows/columns, and the strongest
outer pairs. Rows and columns are labelled ("the top row", "up the middle").

### 3. Three-card semantics did not exist — IMPLEMENTED
`classifyTriple` (ts-pattern over the three profiles) composes how the third card modifies the
pair: resolves / blocked / blocked-way / compounds / confirms / reinforces / develops / buried —
each with authored frame texts in several formulations, with card names interpolated as factual
labels and variant selection keyed to geometry (a row and a diagonal never share a formulation
in one reading). Sequence units carry their whole-scope evidence; the narrative no longer
decomposes a triple into two anonymous pair paragraphs.

### 4. Winner-takes-all direction — REPLACED by contextual evidence aggregation
`deriveDirection` (single highest-priority relation wins) is gone. `aggregateEvidence` clusters
relations into semantic stories: a triple-resolves consumes the adverse edges inside it; a
standing adverse edge is marked resolved only when a genuine resolution-class relation shares a
card (mitigation is not resolution); card-in-house affinity joins the evidence in the Grand
Tableau. The pools compete with an explicit mixed band, and the most decisive relation anchors
the verdict (a decisive mixed relation keeps the reading mixed unless a clearly larger pure pool
carries it). A resolution resolves its own obstacle; unrelated adversity elsewhere keeps its
voice.

### 5. Grand Tableau reduction — CORRECTED
Both significators are preserved (`facts.significators`, primary first) and both anchor
interpretation; subject-relevant positions join them. Rows and columns through each anchor are
read as three-card semantics; the six most relevant card-in-house relations are interpreted as
relationships (occupying card × house theme × affinity), not as bare house labels.

## Graph layer

Graphology adopted (evaluation in `library-benchmark.md`): cards and houses as nodes, adjacency
and house membership as typed edges with attributes; parallel-edge support carries both relations
between the same pair of nodes. Local, offline, no database.

## Verification

- 343/343 unit, corpus, property and regression tests (Vitest + fast-check + Playwright E2E separately).
- Mandated regression cases: five-card Sun→Ring→Woman→Snake→Clover and the 3×3
  Clouds|Woman|Stars / Clover|Tree|Man / Letter|Fish|Whip, each under all five question modes,
  asserting rendered card coverage, correct closing-card treatment, multi-paragraph composition,
  and question-independence.
- Rendered-coverage assertions: every card of a small spread must be named in the reading.
- Editorial pass over 100 readings: 0 open findings (14 documented template parallels).
- Lint 0 errors, typecheck clean, production build succeeds, no LLM/network path.

## Before and after (Petit Tableau, "Will my relationship improve?")

Before: direction from centre-touching pairs only; the middle row (Clover|Tree|Man) supplied the
whole narrative; Woman+Tree dominated; Letter, Fish, Whip, Stars and Clouds were reduced to
scattered pair mentions; an unrecognised question dropped the movement and tension sections
entirely.

After (excerpt): the reading walks the diagonals, the middle column, the top row and the centre
row with composed three-card semantics, then the pair layer (Clouds+Tree, Clouds+Woman,
Woman+Stars, Woman+Clover…), and the answer derives from the aggregated evidence: difficulty
(Clouds, Whip) outweighing the help (Stars, Clover, Fish) in this layout, with the unresolved
conflict named in the plan.
