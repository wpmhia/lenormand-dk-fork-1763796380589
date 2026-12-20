# Root-cause corrections — interpretation, narrative and reading UI

Date: 2026-12-17.

> Historical note: references to the editorial rewrite layer or local NLP.js question understanding
> describe the codebase at this date; both have since been removed. See
> `docs/interpretation/architecture-decisions.md` for the current architecture.

## Confirmed root causes fixed

1. **Three-card semantics (`lib/interpretation/engine-relations.ts`)**
   - `classifyTriple()` used only the first adverse and first resolving index, so
     `Scythe → Child → Coffin` and `Whip → Child → Birds` were labelled `triple-resolves`
     (favourable) as soon as Child appeared after the first adverse card.
   - The ts-pattern input used placeholder objects (`sharedConcept: {}`, `allSupportive: {}`),
     and a shared concept alone was treated as favourable.
   - `Child` was treated as an automatic resolving influence because of its `reopening` effect;
     supportive/neutral emotional uncertainty (Moon/Book/Fox) was treated as adverse.
   - Corrected: all three cards and both ordered adjacent pair relations are evaluated;
     resolution must follow every adverse card to be sustained; later difficulty yields
     interrupted renewal; central renewal between adverse cards is fragile renewal; final
     closure is closure; neutral combinations reach developing/unclear. Child is a renewal, not
     a resolution; uncertainty on a supportive/neutral card is not automatically adverse.
   - The same classification from the relation graph now drives evidence aggregation, plan units,
     native narrative and the editorial brief; the grid narrative reuses the graph's classified
     triple rather than reclassifying it.

2. **Petit Tableau (`structured-facts`, `relation-graph`, `contextual-narrative`, `editorial/brief`)**
   - The facts/relation graph already produced all eight lines (3 rows, 3 columns, 2 diagonals),
     but the narrative hard-coded only row-2, column-2 and the two diagonals.
   - Corrected: all eight lines are evaluated and ranked by question relevance, focal geometry,
     relation strength and contribution; the reader gets a coherent synthesis focused on the
     central lines (which cover all nine cards) and the highest-value outer finding. The
     generic "centre holds the centre … last card completes the grid" answer beat was removed.
     Significators are framed without assigning identities or inventing a third party.

3. **Question preservation (`question-nuance`, router, narrative, editorial brief/validation)**
   - Added question-specific nuance handling for present vs future fidelity concern, recurrence,
     fear-framed questions, trust/trust restoration, survival, present love, reported past,
     unverified suspicion and other-person intentions. The six reference questions produce
     materially different answers on identical cards. The multilingual DeepSeek normalization
     architecture is preserved; the original question stays verbatim in the DeepSeek requests.

4. **Narrative and editorial evidence (`contextual.ts`, `contextual-narrative.ts`, `brief.ts`, `validation.ts`)**
   - Removed the banned generic constructions (`the difficulty holds its place`, `without relief`,
     `The cards give a divided answer`, `The way through arrives after the obstacle`,
     `The other positions make room for it`, `The centre card remains the point to return to`).
   - Native fallback now produces a specific, question-aware English reading without AI.
   - Editorial brief now carries ranked supporting and conflicting pairs, multiple triples
     including closure/fragile-renewal, terminal influences, nuances and the verbatim question,
     and trims lowest-value tail evidence to stay inside the hard 800-token input budget.
   - Editorial prompt asks for a 2–4 sentence direct answer and 2–3 short flowing paragraphs in
     natural prose; validation rejects generic templates, invented cards/relationships, invented
     dates/percentages, absolute claims, unsupported private-behaviour claims (respecting
     negation), and missing fear/recurrence/trust/love distinctions.

5. **Reading DOM order**
   - New reading: Question → Drawn cards / visual spread → Answer → Your reading → compact actions
     → follow-up → optional collapsed technical details. Cards are above the answer on desktop,
     mobile and shared readings; stable during pending/fallback/enhancement states.

6. **Reading actions**
   - Replaced oversized outlined pills with three icon-only actions aligned right beneath the
     reading: Copy (plain text), Sparkles (Copy for AI dialog), Printer (PDF). Lucide 18px icons,
     stroke 1.6, transparent background, no border/shadow, muted colour with primary accent hover,
     44×44 targets, tight spacing, checkmark confirmation, accessible labels/status and focus
     rings.
   - Copy for AI copies directly from the Sparkles action (no preview window), with brief
     checkmark/confirmation, accessible status and a manual-copy fallback if clipboard access
     is blocked; it never sends anything automatically.
   - Plain copy, AI export and PDF all use the final displayed reading (including successful
     editorial enhancement).

7. **Development diagnostics**
   - Added a development-only `ReadingDiagnostics` panel (omitted from production) showing
     language detection, question-understanding status, normalized question, subject/intent,
     selected evidence, editorial request/validation status and reason, token usage/cost and
     final rendered source (native or enhanced), without API keys or production logging of
     private questions.

## Mandatory regression case

Question: `Moet ik bang zijn dat mijn partner weer vreemd zal gaan in de toekomst?`
English: "Should I be afraid that my partner will cheat again in the future?"
Spread: Petit Tableau, cards 29 Woman, 31 Sun, 11 Whip, 10 Scythe, 13 Child, 8 Coffin,
12 Birds, 32 Moon, 28 Man.

### Before → after

- Before: `Scythe → Child → Coffin` and `Whip → Child → Birds` became `triple-resolves`
  (favourable) because Child's reopening effect was treated as resolution after the first adverse
  card; the narrative could say "the way through arrives after the obstacle" and the Petit
  narrative only read four lines with a centre/last-card answer beat.
- After: `Scythe → Child → Coffin` = `triple-closure` (unfavourable), `Whip → Child → Birds` =
  `triple-fragile-renewal` (mixed); `Sun → Child → Moon` = `triple-confirms` (favourable);
  `Woman → Child → Man` = developing open line. All eight lines are evaluated; the answer
  identifies fragile renewed trust, recurring tension and explicitly refuses to confirm
  recurrence.

### Native fallback result

Answer:

> The strongest theme is how fragile renewed trust still feels around the relationship. Child
> brings a fresh start or something still young in the bond, while Whip, Scythe and Coffin mark
> where the strain gathers and Sun offers a constructive counterweight; old tensions could
> resurface and disturb that new beginning. The cards do not establish that the past will repeat
> or confirm that the feared pattern will take hold again, and the question's fear is treated as
> concern rather than proof.

Reading (excerpt, four paragraphs): Child at the centre frames a new/unformed stage; Woman and Man
share the diagonal through Child without assigned identities; Scythe/Coffin place Child's opening
between disruption and closure; Whip/Birds show recurring friction and anxious conversation;
Sun/Moon keep warmth and emotional sensitivity present; synthesis holds fragility and fear rather
than a confirmed prediction.

### Live DeepSeek-enhanced result (actually rendered in browser)

- `POST /api/readings/question-understanding`: original Dutch question verbatim, normalized to
  "Should I be afraid that my partner will cheat again in the future?", subject love, no
  communication; 307 input / 61 output tokens, 730 ms, $0.00002755.
- `POST /api/readings/editorial`: original Dutch question verbatim, card ids
  `[29,31,11,10,13,8,12,32,28]`, normalized understanding, closure/fragile/supportive/terminal
  evidence; 771 input / 152 output tokens, 1397 ms, $0.00006895; enhanced=true, fallback=false,
  validation passed.
- Displayed answer (AI-edited badge visible, diagnostics final source `enhanced`):

> No, fear is not a reliable prediction of future cheating. The cards show fragile, renewed
> trust and real strain, but not proof that your partner will betray you again.

- Displayed reading:

> Child at the centre makes the bond feel renewed but unformed, with Sun and Moon supporting
> warmth and emotional closeness. Yet Whip, Scythe and Coffin mark strain, abrupt hurt and
> closure around that fresh stage, while Woman, Scythe and Birds suggest anxiety sharpening into
> worry.
>
> Coffin beside Man is unfavourable, so past hurt or distance may weigh on him, but it does not
> establish future infidelity. Child between Woman and Man keeps the connection tentative;
> suspicion and fear are not facts about his intentions.

Combined measured cost: ~$0.0000965 per reading, ~$0.00965 per 100 at the configured example rates.

## Verification

- Full Vitest suite: **466/466 passed** across 43 files (including new
  `root-cause-corrections.test.ts` covering all requested regression categories).
- Chromium Playwright: full suite includes new `reading-layout-actions.spec.ts` (DOM order,
  icon-only 44px actions, clipboard plain text, Copy for AI preview/explicit copy/focus restore,
  PDF bytes, diagnostics); responsive and UI audit suites also cover 390/768/1440.
- Typecheck clean, lint 0 errors, production build succeeds.
- Screenshots (real rendered app, live enhanced mandatory reading):
  - `docs/modernization/reading-mobile-390.png` (390×844 viewport, full page)
  - `docs/modernization/reading-desktop-1440.png` (1440×900 viewport, full page)
