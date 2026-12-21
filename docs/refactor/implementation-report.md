# Refactor implementation report

Branch: `refactor/single-interpretation-engine` (not merged, not deployed)

## Removed

- `lib/interpretation/question-nuance.ts` (relationship-specific regex classifier).
- `lib/nlg/index.ts`, `lib/nlg/planner.ts`, `lib/nlg/rules.ts`, `lib/nlg/schema.ts` and the
  unused `buildRules` / `factsForRules` rule engine path.
- `graphology` graph construction from `relation-graph.ts` and dependency list.
- `json-rules-engine` dependency.
- Duplicate house theme/concept maps in `relation-graph.ts` and `contextual-narrative.ts`.
- Independent grid/significator ranking implementations from the NLG module (moved to the
  authoritative engine module).

## Size

- Diff: +586 / -971 lines (net -385 lines across the refactor files).
- `contextual-narrative.ts`: 2,791 → 2,645 lines.
- `relation-graph.ts`: 343 → 277 lines.
- Runtime bundle `/read/new`: 13.8 kB route / 318 kB first load → 13.7 kB route / 306 kB first
  load.

## Methodology and semantic corrections

- Added `semanticTarget` to the validated understanding contract so a life-domain subject no
  longer changes the question target (state, person, event, relationship, intention,
  situation).
- Added plan fields `focalCard`, `proposition` (desirability, polarity, support) and
  `evidenceRoles` (obstruction, mitigation, renewal, resolution).
- Rewrote evidence selection to select spread-specific sequences/pairs without arbitrary
  weighted sentiment pools; Grand Tableau lines are filtered to focal/relevant positions and
  houses are contextual, not sentiment votes.
- Triples now compose adjacent pair relations and retain mitigation distinctly from
  obstruction, renewal and resolution.
- Yes/no answers render from proposition support, not directly from symbolic direction.
- Focal card (significator, then centre) determines the primary theme.
- Copy for AI receives and exports the same plan focal card, proposition and evidence roles.
- Geometric direction, draw/sequence order and temporal status are separate metadata on
  pair/spread facts.

## Representative before/after

Before, “How does Mahican feel right now?” on Paths–Tree–Cross–Snake–Clover produced:

> Mahican's stance toward you comes across as reserve, distance or a blocked current…
> …nothing in the sequence offers a resolution or a counterweight.

After:

> Mahican's overall emotional state comes across as withdrawal, heaviness or a blocked
> current, not a report of private thoughts…
> Snake (complication…) is met by Clover (…light opportunity) as a partial counterweight:
> the difficulty is softened rather than fully resolved.

The reading synthesis uses the same partial-mitigation wording and no longer calls Clover a
full constructive resolution.

## Verification

- Vitest: 59 files, 652/652 tests passed.
- Exhaustive semantics: all 36 cards, 1,260 ordered pairs, 42,840 ordered triples.
- Seeded property checks for five-card line, Petit Tableau and Grand Tableau.
- Reference corpus across spreads, domains, targets, polarity, time and multilingual inputs.
- TypeScript, test typecheck, ESLint and production build passed.
- Chromium smoke E2E: 6/6 passed.
- Full Chromium E2E remains the release gate before any production deployment; this branch
  has not been deployed.

## Remaining limitations

- `question-router.ts` still contains the legacy local fallback classifier for blank/daily and
  direct engine callers; production questions use the validated DeepSeek contract.
- `contextual-narrative.ts` still contains authored prose branches and some contextual helpers;
  further reduction should be done incrementally against the reference corpus.
- Full E2E across all browser projects was not run in this sandbox (only Chromium smoke);
  full Chromium E2E must pass in CI before release.
