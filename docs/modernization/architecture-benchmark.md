# Simplified architecture benchmark

Generated: 2026-12-19T15:39:58.800Z
Mode: **live-provider-new-vs-captured-baseline** (model: `deepseek-flash`)

Identical questions, spreads and card order were used for all three pipelines.

| Pipeline | Provider calls / 8 cases | Avg latency | Avg relevance | Traditional correctness | Narrative pass | Cost / 10,000 readings |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Old default (native + hybrid routing, editorial off) | 2 | 429 ms | 0.729 | 1 | 1 | $0.00 |
| Old editorial-enabled (understanding + rewrite) | 10 | 2053 ms | 0.479 | 1 | 0.5 | $0.85 |
| New simplified (one question-understanding call + native NLG) | 8 | 1141 ms | 0.958 | 1 | 1 | $0.74 |

Relevance = fraction of the structured question terms (subject phrase, temporal context, timeframe, alternatives) present in the answer. Traditional correctness = all visible card names correspond to drawn cards. Narrative pass = no banned generic prose and minimum answer/reading length.

## Per-case results

| Case | New calls | New latency | New relevance | Old default relevance | Old editorial relevance | Old editorial calls |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| relationship-en | 1 | 903 ms | 1.00 | 1.00 | 1.00 | 1 |
| communication-en | 1 | 1119 ms | 1.00 | 1.00 | 1.00 | 1 |
| mandatory-gt-en | 1 | 1610 ms | 1.00 | 1.00 | 0.00 | 1 |
| dutch | 1 | 1363 ms | 1.00 | 0.00 | 0.50 | 2 |
| japanese | 1 | 1040 ms | 1.00 | 1.00 | 1.00 | 2 |
| conditional-en | 1 | 1048 ms | 0.67 | 0.33 | 0.33 | 1 |
| ambiguous-en | 1 | 959 ms | 1.00 | 0.50 | 0.00 | 1 |
| career-en | 1 | 1083 ms | 1.00 | 1.00 | 0.00 | 1 |

