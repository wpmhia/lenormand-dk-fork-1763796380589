# Library selection benchmark — question understanding

Per the specification, candidate NLP libraries were benchmarked against the ported AstroDroid
router before committing to an approach. Reference: AstroDroid commit
`f0dd0cff2792235597fd8cf48b0a33d8ba991325`.

## Benchmark setup

30 realistic English Lenormand questions (the golden table in
`lib/__tests__/interpretation/question-router.test.ts`) covering all 16 subjects and the intents
from the specification, plus negation, conditionals, assumptions, ambiguity and a refusal case.

## Candidates evaluated

| Candidate | Bundle (rough) | TS types | Browser | Deterministic | Result on the benchmark |
| --- | --- | --- | --- | --- | --- |
| Ported AstroDroid router (word-boundary + stem matching, positional disambiguation) | ~4 kB | native | yes | yes | 30/30 after iteration; transparent failure modes; refusal case handled |
| NLP.js (+ `@nlpjs/lang-en`) | ~104 kB fixed model + lazy chunk | strong | lazy-loaded | fixed trained weights; deterministic local inference | Adopted for English subject and intent readers after held-out comparison |
| compromise | ~90 kB | partial | yes | yes | No native notion of subject/intent; would still need the authored lexicon, so no gain |
| wink-nlp | ~200 kB | partial (build step for model) | yes | yes | Same as compromise: tokenisation adds nothing to a closed lexicon task |
| json-rules-engine | ~40 kB | yes | yes | yes | Adopted — declarative rule firing (not classification) |
| ts-pattern | ~10 kB | yes | yes | yes | Adopted — exhaustive effect-pair matching |
| zod (already present) | present | yes | yes | yes | Adopted — knowledge schemas |
| fast-check (dev) | dev-only | yes | n/a | yes | Adopted — property sweeps |
| LanguageTool public API | none (HTTP, dev-only) | n/a | n/a | n/a | Adopted as dev script only |

## Phase 3 — graph layer evaluation

The relational layer (cards as nodes, valid geometric relationships as typed edges, houses as
typed relations) was evaluated against two maintained graph libraries:

| Candidate | Verdict | Reason |
| --- | --- | --- |
| Graphology | **Adopted** | Maintained (rothschild/graphology), MIT, TypeScript types included, browser-safe, no native deps. MultiGraph carries parallel typed edges (adjacency + card-in-house between the same nodes), attribute-based traversal gives uniform handling of relation evidence. ~30 kB. |
| Graphlib (dagre) | Rejected | Maintenance has slowed; directed-graph focus (DAGs/flow) does not match an undirected relational tableau; fewer typed-edge ergonomics than Graphology. |
| graphology-components | Not adopted | Connected-components traversal implemented directly (deterministic, ~20 lines); the extra dependency buys nothing yet. |

The graph does not interpret — it is the data structure that guarantees every semantic claim
downstream is attached to a real edge with real attributes (`lib/interpretation/relation-graph.ts`).

## Decision

The current runtime uses a hybrid:

- **NLP.js classifiers** (English-only, separately trained for life domain and question intent)
  are the primary recogniser for natural phrasing, paraphrase, spelling slips and unseen names.
  The fixed model is 104 kB and lazy-loaded; trained weights make runtime inference deterministic.
- **The deterministic rule layer** remains for linguistic structure the classifier should not
  decide alone: negation, conditionals, presuppositions, sensitive stakes, ambiguous references,
  out-of-domain rejection, multi-subject order and yes/no question shape.
- **No external inference service** is used. The historical DeepSeek API path, environment
  variables and provider SDKs have been removed.

English-only scope: the application does not port Astrodroid's Dutch/Danish infrastructure or
translation dependencies. Output is always English.

## Held-out outcome

See `quality-report.md` for the current held-out English validation comparison between the
keyword-router baseline, NLP.js alone and the hybrid runtime pipeline, together with model size,
runtime timing and known limitations.
