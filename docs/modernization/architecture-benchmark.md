# Simplified architecture benchmark

Generated: 2026-12-19T16:18:32.734Z
Mode: **live-provider-new-vs-captured-baseline** (model: `deepseek-flash`)

Identical questions, spreads and card order were used for all three pipelines.

| Pipeline | Provider calls / 8 cases | Avg latency | Avg relevance | Traditional correctness | Narrative pass | Cost / 10,000 readings |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Old default (native + hybrid routing, editorial off) | 2 | 429 ms | 0.688 | 1 | 1 | $0.00 |
| Old editorial-enabled (understanding + rewrite) | 10 | 2053 ms | 0.5 | 1 | 0.5 | $0.85 |
| New simplified (one question-understanding call + native NLG) | 8 | 1147 ms | 0.875 | 1 | 1 | $0.87 |

Relevance = fraction of the structured question terms (subject phrase, temporal context, timeframe, alternatives) present in the answer. Traditional correctness = all visible card names correspond to drawn cards. Narrative pass = no banned generic prose and minimum answer/reading length.

## Per-case results

| Case | New calls | New latency | New relevance | Old default relevance | Old editorial relevance | Old editorial calls |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| relationship-en | 1 | 942 ms | 1.00 | 1.00 | 1.00 | 1 |
| communication-en | 1 | 899 ms | 1.00 | 1.00 | 1.00 | 1 |
| mandatory-gt-en | 1 | 1408 ms | 1.00 | 1.00 | 0.00 | 1 |
| dutch | 1 | 814 ms | 1.00 | 0.00 | 0.00 | 2 |
| japanese | 1 | 952 ms | 1.00 | 1.00 | 1.00 | 2 |
| conditional-en | 1 | 975 ms | 0.00 | 0.00 | 1.00 | 1 |
| ambiguous-en | 1 | 1214 ms | 1.00 | 0.50 | 0.00 | 1 |
| career-en | 1 | 1973 ms | 1.00 | 1.00 | 0.00 | 1 |

