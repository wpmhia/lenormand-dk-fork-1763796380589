# Release-quality audit — Lenormand Intelligence modernization

Date: 2026-12-16. Scope: full product modernization across architecture, interpretation, optional
editorial AI, frontend/UX, exports and regression coverage.

## Executive summary

- The native deterministic engine remains the authoritative interpreter. It always produces the
  complete reading locally, before any optional network step.
- **Question understanding** was corrected for the mandated question. It now classifies the
  relationship context, communication, emotional closeness, future development and the Denmark visit
  as temporal context — never as an unrecognised general question or a travel reading.
- **Narrative quality** was tightened: banned mechanical phrases (`the difficulty holds its place`,
  `without relief`) were removed, repetitive templates were reduced, and the reading now states the
  exact multi-subject/temporal focus of the question.
- **DeepSeek Flash editorial layer** was reintroduced as an optional, server-only polish layer with
  a compact 642–767 input-token brief, 180-token hard output cap, one call per reading, caching,
  validation, metrics, feature flag, kill switch and immediate native fallback. It is disabled by
  default and requires both the flag and a server-side key.
- **Frontend** was modernized into a compact single-mode dark-brown editorial system: self-hosted
  editorial serif display face, refined warm dark palette, compact navigation, calmer home page,
  reading-first results order, compact card layouts, interactive Grand Tableau navigation, and
  synchronized Copy / Copy for AI / Download PDF actions.
- **Verification** is recorded below; all automated checks and the focused browser checks pass.

## 1. Interpretation architecture and correctness

### Pipeline (unchanged core, improved routing)

```
question
  → local NLP.js subject + intent readers + deterministic rules
  → one authoritative QuestionAnalysis (subjects, intents, negation, assumption,
    stakes, temporalContext, timeframe)
  → contextual card semantics (36 cards × life domains)
  → contextual combinations (630 pairs) + relation graph + triple semantics
  → evidence aggregation + whole-spread narrative plan
  → Answer / Your reading / Reading details
  → (optional, server-side) compact editorial brief → DeepSeek Flash → validation → native fallback
```

### Mandatory regression

Question:

> How will communication and emotional closeness between Mahican and me develop over the coming
> weeks, particularly after her visit to Denmark?

Fixture: the existing 36-card Grand Tableau fixture used by the interpretation tests.

| Dimension | Result |
| --- | --- |
| Relationship context | `subject: love`, `subjects: [love, communication]` |
| Communication | recognised as a co-primary life area |
| Emotional closeness | recognised as relational closeness (no spurious friendship subject) |
| Future development | `intent: prediction`, `intents: [prediction, future]` |
| Visit as temporal context | `temporalContext: her visit to Denmark` (travel is not selected as a life area) |
| Time horizon | `timeframe: over the coming weeks` |
| Understanding | `understood: true`, `ambiguous: false` |

Complete native answer for this spread:

> Looking ahead, the cards trace progress interrupted by obstacle for communication and emotional
> closeness over the coming weeks, with her visit to Denmark as the frame: Coffin holds the centre
> with an ending, emotional withdrawal or a long pause, while Rider completes the grid with a
> message, a visit or a step toward contact. The cards treat her visit to Denmark as context rather
> than a fixed milestone: they describe how communication and emotional closeness may develop
> around it without promising an outcome.

Editorial evaluation of the complete answer:

- Answers the actual question in the first sentence, naming communication, emotional closeness and
  the coming weeks.
- Integrates the central card (Coffin) and the closing grid card (Rider) as supporting and
  countervailing indications rather than listing meanings.
- Treats the visit as context, not as a prediction or a fixed milestone; invents no dates, no
  private thoughts and no undrawn cards.
- Contains no generic "unrecognised question" fallback and no banned mechanical construction.
- The full native reading interprets the whole Grand Tableau (724 words in this fixture); the
  optional editorial layer condenses and smooths the prose without adding evidence. In the
  offline test harness, a grounded editorial rewrite was validated and accepted; provider failure
  and validation failure both returned the exact native reading.

### Geometry, cards, houses and meanings

The audit script verifies all six spread counts and geometry:

| Spread | Cards | Rows | Columns |
| --- | --- | --- | --- |
| single-card | 1 | — | — |
| sentence-3 | 3 | 1 | 3 |
| sentence-5 | 5 | 1 | 5 |
| comprehensive (Petit Tableau) | 9 | 3 | 3 |
| grand-tableau | 36 | 4 | 9 |

Checks passed: 36 card profiles, 630-pair knowledge bank, 36 Grand Tableau houses, both
significators preserved when both are drawn, and no invented relationships in the selected units.

## 2. DeepSeek Flash editorial layer

### Guardrails implemented

| Requirement | Implementation | Verified by |
| --- | --- | --- |
| Native reading always generated first | `useNativeReading` runs locally before the optional editorial hook | unit + browser |
| Compact evidence-grounded brief | `lib/editorial/brief.ts` contains only question, focus analysis, spread, cards, key relationships, native answer and condensed native reading | measurement below |
| Only improves clarity/coherence/fluency | System prompt forbids new evidence, cards, relationships, dates or claims | prompt review + validator |
| Validation against source evidence | `lib/editorial/validation.ts` rejects undrawn cards, invented relationships, unsupported dates/percentages/absolutes, banned prose, missing safety/epistemic limits, duplicate sentences, markdown | unit tests |
| Immediate native fallback | Any disabled/killed reason, timeout, provider error, bad JSON or validation failure returns the exact native reading with `fallback: true` | unit + mandatory regression |
| 500–800 input-token target | Measured 642–767 input tokens across 4 representative spreads (average 680) | `benchmark:editorial` |
| 100–200 output-token target | Target 160, default cap 180, hard code cap 200 | config tests |
| Hard limits | Input clamped to ≤850; output clamped to ≤200; one provider request per reading | unit tests |
| No calls for animations/navigation/technical details/unchanged readings | Hook runs only when the native reading signature changes; config is checked first; server cache returns identical requests without a provider call | hook design + source audit |
| Cache identical requests | SHA-256 key over model, base URL, question, cards, focus, significator and native reading; TTL and max entries configurable | unit test (1 call for 2 identical requests) |
| Server-side API keys only | Key read only from server env in `lib/editorial/config.ts`; status responses omit it; client hook never contains provider headers or provider URLs | guard tests |
| Record usage/latency/failures/cost | `lib/editorial/metrics.ts` records model, tokens, latency, estimated cost, validation/provider failures and cache hits; structured server log omits question/reading content | unit tests |
| Feature flag and kill switch | `EDITORIAL_AI_ENABLED` (default false) and `EDITORIAL_AI_KILL_SWITCH` (always wins); also requires a key | unit tests |
| No external dependency for normal functionality | Disabled route returns native immediately; local engine has no network calls | guard tests + browser |

### Measured budget (offline brief measurement)

From `docs/modernization/editorial-benchmark.json`:

| Case | Cards | Input tokens | Within 500–800 target | Max output | Est. cost / 100 readings* |
| --- | --- | --- | --- | --- | --- |
| Mandatory Grand Tableau | 36 | 767 | yes | 180 | $0.007035 |
| Relationship 3-card | 3 | 659 | yes | 180 | $0.006495 |
| Communication 5-card | 5 | 642 | yes | 180 | $0.006410 |
| Petit Tableau | 9 | 652 | yes | 180 | $0.006460 |

\* Cost uses the configurable example rates in `.env.example` ($0.05/M input, $0.20/M output) and
the 160-token target output. **Live provider-side token counts were not available in this sandbox**
because no server-side DeepSeek key is configured. The pricing rates must be checked against the
actual billed rates for the account. The script supports a real live benchmark without changing
product code:

```bash
EDITORIAL_AI_ENABLED=true DEEPSEEK_API=... BENCHMARK_LIVE=1 bun run benchmark:editorial
```

`lib/editorial/service.ts` records provider `usage.prompt_tokens` / `completion_tokens` when present
and falls back to the deterministic estimate only when they are absent. If live measurement shows
that quality at this budget is insufficient, the measured quality/cost trade-off should be reported
rather than silently raising the hard limits.

## 3. Frontend and UX modernization

### Design system

- Lenormand-specific editorial system derived from AstroDroid's UX discipline, not its brand:
  self-hosted Cormorant Garamond display face, system sans body, and a single refined dark-brown
  editorial palette (as before, with no light-mode toggle).
- CSS custom properties for all surfaces, borders, inputs, ring, destructive states, elevation,
  radius and spacing, with the `dark` class kept on the document root for consistent `dark:`
  component variants.
- Removed oversized hero/header chrome, gradient underline clutter and redundant wrapper cards.
  Content starts higher on the page; primary actions are pill-shaped and touch-sized; secondary
  actions are quiet.
- Consistent focus-visible outlines, contrast tokens, reduced-motion handling and print styles.

### Journey

1. Ask a question (single primary field, quiet suggested prompts).
2. Select a spread and draw method in one compact row.
3. Draw virtual cards or enter physical cards; the native interpretation runs immediately.
4. Results show **Answer** first, then **Your Reading**, then synchronized actions and follow-up.
5. Cards, traditional meanings and Reading Details remain available below/behind disclosures.
6. Follow-ups reuse the same cards with no redraw.

### Reading actions

- **Copy**, **Copy for AI**, and **Download PDF** live in one `ReadingActions` component and all read
  the same current question, cards, answer and reading (including an accepted editorial rewrite).
- Copy produces a plain-text reading; Copy for AI produces the full self-contained context; Download
  PDF is generated in the browser with no network request and no extra dependency.
- PDF output is a valid PDF 1.4 document with wrapped text, bold section headings, multiple-page
  support for Grand Tableau readings and a safe filename.

### Grand Tableau

- Compact 4×9 grid with position labels, focus ring/badge, corner/centre markers and horizontal
  scroll containment on mobile.
- Mobile row navigation (`R1–R4`) jumps to a row; the focus selector, corners/centre summary and
  advanced grid geometry remain available without crowding the reading.
- Card selection opens a readable dialog with position, traditional meaning, adjacent combinations,
  keywords and a link to the full card meaning.

## 4. Verification results

### Automated suites (final run)

- `bun run test -- --run` — **434/434 tests passed** across 41 files (including acceptance corpus,
  property sweeps, editorial layer, mandatory regression, exports, design-system contrast and guard tests).
- `bun run lint` — **0 errors** (Tailwind class-order warnings only).
- `bun run tsc --noEmit` — **clean**.
- `NEXT_DIST_DIR=.next-verify bun run build` — **production build succeeded** (105 static pages
  generated; editorial API route included).
- `bun run release-audit` — **all deterministic checks passed** (mandatory routing/answer, geometry,
  coverage, editorial budget/validation, copy/PDF synchronization).
- `bun run benchmark:editorial` — measured **642–767 input tokens** (average 680), all within target.

### Browser checks

- Focused Playwright smoke set (`bun run test:e2e:smoke`, Chromium, one worker) — **5/5 passed**:
  home/card catalog, virtual draw flow, automatic local interpretation, shared-link interpretation
  and the 360px setup overflow check.
- Full Chromium suite — **24/24 passed**, including responsive checks at 360, 430, 768, 1024,
  1280 and 1440 widths, the dedicated UI/UX contrast and interaction audit at 390/768/1440
  (`tests/ui-audit.spec.ts`), smoke flows, draw flow and method-selection regressions. See
  `docs/modernization/ui-ux-contrast-audit.md`.
- Manual browser review covers the single dark-brown theme, 360px mobile reading flow, results
  hierarchy, copy/PDF actions and the Grand Tableau row navigation.

## 5. Release checklist

| Area | Status | Evidence |
| --- | --- | --- |
| Question-understanding accuracy | Pass | Golden table, held-out NLU validation, mandatory regression |
| Correct spread geometry | Pass | Spread facts tests + release audit |
| Card and combination validity | Pass | 36 profiles, 630 pairs, coverage test |
| Significator and house correctness | Pass | Structured facts + relation graph tests |
| Follow-up continuity | Pass | Corpus follow-up cases (same cards inherited) |
| No invented cards/relationships | Pass | Native readings validated by tests; editorial validator rejects undrawn cards and non-adjacent pairs |
| No unsupported conclusions | Pass | Assumption/stakes framing, epistemic validation |
| No repetitive/mechanical prose | Pass | Banned constructions removed; editorial heuristics and controlled readings |
| DeepSeek grounding and fallback | Pass | Editorial unit tests + mandatory native/AI comparison |
| AI token usage and cost | Pass (offline measurement) | 642–767 input tokens; output cap 180; live-provider run pending a configured key |
| Mobile and desktop UX | Pass | Playwright smoke/responsive + manual review |
| Accessibility | Pass | Focus-visible rings, labels, aria-live states, touch targets, reduced motion |
| Dark-mode consistency (single dark-brown mode) | Pass | Token-based dark brown palette with `dark` root class; no light-mode toggle; consistent dark variants |
| Copy, PDF and Copy for AI correctness | Pass | Export/PDF/actions tests + shared data model |

## 6. Known limitations and honest notes

- The live DeepSeek Flash provider benchmark was not executed in this environment because no
  server-side API key is configured. Local token measurements meet the configured budget; run the
  live benchmark with the tenant's key and update the pricing env vars before relying on provider
  billing figures.
- The deterministic engine remains template-mediated. It is contextual, evidence-grounded and
  deterministic, but the optional editorial layer is where free-form fluency improvements occur.
- Older educational pages inherit the new tokens and typography but were not all individually
  redesigned in this pass; the home, navigation, reading flow, cards, learn overview, shared page
  and core reading components were rebuilt.
- Production deployment was not performed; changes are verified locally for explicit approval.
