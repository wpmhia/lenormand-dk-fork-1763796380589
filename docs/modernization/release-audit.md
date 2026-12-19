# Production-readiness audit — simplified Lenormand Intelligence

Date: 2026-12-19

## Architecture

| Responsibility | Owner |
| --- | --- |
| Understand the question | `lib/question-understanding-service.ts` — one lightweight DeepSeek Flash call, enabled automatically when a key is configured and the kill switch is off |
| Validate the question context | `lib/interpretation/question-understanding.ts` — one shared schema/parser used by the server and browser client |
| Interpret the cards | `lib/interpretation/engine.ts`, `structured-facts.ts`, `relation-graph.ts`, `engine-relations.ts`, knowledge bank |
| Generate the answer | `lib/interpretation/contextual-narrative.ts` and the native NLG |

DeepSeek receives only the question (plus optional original-question context for follow-ups), never
cards, spreads or readings, and never writes answer prose. Daily cards and blank questions bypass
both DeepSeek and NLP.js. English fallback runs NLP.js locally only when DeepSeek is unavailable;
non-English fallback stays on the neutral native path.

## Removed and retained

**Removed**

- `lib/editorial/` — all 10 editorial-rewrite modules (brief, cache, config, index, metrics,
  question-understanding wrapper, service, tokens, types, validation; 1,769 lines).
- `app/api/readings/editorial/route.ts` (182 lines).
- `hooks/useEditorialReading.ts` (270 lines).
- `scripts/benchmark-editorial.ts`, `scripts/editorial-review.ts` and obsolete editorial docs/benchmark.
- Client editorial state, `AI-edited` badge, enhanced-source branches in Copy for AI and reading types.
- `questionNeedsNormalization` client routing gate and the duplicate client response sanitizer.

**Retained**

- One native engine, relation graph, knowledge bank, NLG and native export/PDF path.
- One shared question-understanding contract and one lightweight provider service.
- Existing NLP.js model as the lightweight local fallback only.
- Existing route `/api/readings/question-understanding`, existing caching/rate-limiting/metrics infrastructure.

**Production code**: 31,262 → 29,813 lines (−1,449 lines, −4.6%); 12 editorial production files
(2,192 lines) removed, one 526-line service added. No npm dependency was removed because all
remaining packages serve the native engine, NLP.js fallback, UI or server infrastructure.

## Benchmark (live DeepSeek, identical questions/spreads/card order)

Source: `docs/modernization/architecture-benchmark.json` / `.md`; baseline: `architecture-baseline.json`.

| Pipeline | Calls / 8 cases | Avg latency | Avg relevance | Traditional correctness | Narrative pass | Est. cost / 10,000 readings |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Old native default (hybrid routing, editorial off) | 2 | 429 ms | 0.729 | 1.000 | 1.000 | $0.00 |
| Old editorial-enabled (understanding + rewrite) | 10 | 2,053 ms | 0.479 | 1.000 | 0.500 | $0.85 |
| New simplified (one understanding call + native NLG) | 8 | 1,141 ms | 0.958 | 1.000 | 1.000 | $0.74 |

- **Calls**: 10 → 8 per 8 cases (20% fewer); 12,500 → 10,000 per 10,000 readings. Against the old
  native-only default this is a deliberate increase from 2 to 8 calls because every non-empty
  English question is now understood semantically; daily/blank readings stay zero-call.
- **Tokens**: 8,621 → 7,150 total across the 8 cases (−17.1%: input 6,968 → 5,613, output
  1,653 → 1,537).
- **Latency**: 2,053 ms → 1,141 ms average (−44.4%) vs the editorial-enabled pipeline.
- **Cost**: $0.85 → $0.74 per 10,000 readings (−13.4%) vs editorial-enabled; $0 vs the old
  native-only default (paid calls are the cost of semantic question understanding).
- **Quality**: relevance 0.958 vs 0.729 (old default) / 0.479 (old editorial); traditional
  correctness 1.0 in all three; narrative pass 1.0 vs 0.5 for old editorial.

## Verification

- `bun run test -- --run`: 583 tests passed (53 files).
- `bun run tsc --noEmit`: pass.
- `bun run lint`: pass (pre-existing Tailwind class-order warnings only).
- `bun run build`: pass.
- `bun run release-audit`: all checks pass.
- Playwright updated specs (multilingual, semantic guidance, reading actions) pass with provider
  calls disabled for deterministic E2E; live provider behavior covered by the benchmark script.

## Remaining notes

- The application keeps its single dark-brown design theme; the AstroDroid banner remains
  theme-token driven.
- The live benchmark uses one provider/model run with measured provider tokens; pricing depends
  on the configured per-million-token rates.
