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
| NLP.js (+ `@nlpjs/lang-en`) | 1–2 MB with tokenizer/classifier | partial | heavy | classifier probabilities shift between training runs | Same accuracy requires building training corpus per intent; nondeterministic tie-breaking; far heavier |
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

The deterministic router wins on every axis that matters here: bundle size, determinism,
transparency of failure, and offline behaviour. The lexicon is the actual work — and the lexicon
is authored content either way. NLP.js was rejected because its statistical classifier would make
the same question route differently across versions, which violates the determinism requirement,
and its language packages add megabytes to the client bundle for no measured accuracy gain on
this task set.

Multilingual question recognition: the router is structured so additional language lexicons can
be added (AstroDroid's Dutch router proved the pattern). English-only is a product requirement
for now; output is always English regardless of question language.
