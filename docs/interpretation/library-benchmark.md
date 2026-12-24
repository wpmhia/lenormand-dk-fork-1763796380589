# Library selection benchmark — question understanding

> Historical benchmark. The two-call question-understanding/rewrite architecture and local semantic engine described here have since been replaced by the single-call candidate D architecture. See `docs/interpretation/architecture-decisions.md`.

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
| NLP.js (+ `@nlpjs/lang-en`) | ~104 kB fixed model + lazy chunk | strong | lazy-loaded | fixed trained weights; deterministic local inference | Historical local fallback only; removed in favour of the single DeepSeek question-understanding layer |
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

The current runtime separates the layers:

- **DeepSeek Flash question understanding** (server-side, one lightweight call per non-empty
  question) converts the original question in any language into validated structured English
  context. Provider failures return an explicit retryable error; there is no local NLP fallback.
- **Blank questions and daily cards** stay entirely native with no provider call.
- **The deterministic native engine and NLG** interpret the cards and write the final reading.
  Local rules remain only for native/direct readings without an understanding context, structural
  guard rails and manual corrections.
- **No editorial rewrite layer** exists and no cards or readings are sent to the provider.

The application outputs English while accepting questions in any language. The historical
NLP.js packages, `franc-min` and `languagedetect` dependencies have been removed.

## Historical outcome

The earlier held-out validation comparison was superseded by the single DeepSeek
question-understanding contract. See `quality-report.md` for the current narrative quality checks
and limitations.
