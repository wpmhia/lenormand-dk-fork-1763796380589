# Knowledge provenance — Lenormand Intelligence native knowledge base

The knowledge base distinguishes what tradition documents from what this application authored.
Nothing is labelled with a source it does not have.

## Review statuses

| Status | Meaning | Where used |
| --- | --- | --- |
| `source-compared` | Compared against the documented sources in `public/data/card-meaning-sources.json` (7 sources: 1799 Game of Hope tradition via Lenormand Reader, Lisa Boswell, etc.). Expert review of the comparison is still pending, as marked in cards.json. | Individual card general meanings (`cards.json`, mirrored in `lib/interpretation/knowledge/cards.ts` card profiles). |
| `source-reviewed` | Combination checked against the sources we can verify. | A small set of pair overrides with well-documented traditional combinations (e.g. Mountain+Ship, Tree+Sun, Fish+Fox, Fox+Tower). |
| `tradition-dependent` | Where traditions disagree, the text says so. | Noted inline where relevant (e.g. Cross secondary readings, Fox deception contexts). |
| `original-contextual` | Authored for this application. Not a historical claim. | The vast majority of the 630 pair texts, pattern texts, question leads, answer patterns and house themes. |
| `unreviewed` | Quarantined. Excluded from production selection. | The legacy pair dataset is **not** restored anywhere; it was treated as research material only. |

## What each layer contains

- **Card profiles** (`knowledge/cards.ts`): concepts, semantic effects, polarity, tempo, subject
  relevance, per-card provenance from the reviewed `cards.json` sources.
- **Pair texts** (`knowledge/pairs/`): 630 authored paragraphs, one per unordered pair. Ordered
  readings are supported by the geometry layer (lines carry direction; the text bank holds the
  unordered meaning, with `pair.*` overrides in `pairs/overrides.ts` carrying relation direction
  where it matters, e.g. Mountain→Key reads differently from Key→Mountain).
- **House definitions** (`knowledge/houses.ts`): 36 house themes for the Grand Tableau. These are
  the app's contextual phrasing of the standard house-of-card-N construct; they are marked
  `original-contextual` and never presented as 19th-century doctrine.
- **Patterns** (`knowledge/patterns.ts`): sequence signatures over card effect classes with authored
  obstruction/resolution/renewal readings.
- **Question and answer texts** (`knowledge/bank.ts`): 16 subjects × 14 intents leads, 4 directions ×
  14 intents answer patterns, assumption and refusal texts.

## Open datasets investigated

No maintained, permissively licensed dataset of documented Lenormand combination meanings was
found. Existing compilations (practitioner websites, card-combination books) are copyrighted
compilations and were not copied. All combination text is therefore originally written, and the
app says so in the Copy-for-AI provenance labels and in `docs/interpretation/architecture-decisions.md`.

## The quarantined legacy dataset

`public/data/canonical-pairs.json` previously documented a quarantine with `legacyData` pointing
at `lib/legacy-cards-unreviewed.json` (the content had already been deleted). The file remains
empty of pairs; the native engine does not read it. No legacy pair text was restored to
production.

## Rules the bank lives by

1. Every interpretive claim in a reading must trace to actual cards and valid relations in the
   spread (enforced by the engine's evidence refs and tested in `engine.test.ts`).
2. Missing keys are surfaced in `Plan.missing`, never silently filled (tested).
3. The question determines relevance and context, never the answer (deception-suspected and
   assumption tests).
4. No timing dates, no invented persons, no confidence percentages (purity and machinery tests).
5. Subject→card relevance maps (`SUBJECT_CARD_RELEVANCE`) are the app's own contextual mapping,
   used only to choose which combinations the reading foregrounds.
