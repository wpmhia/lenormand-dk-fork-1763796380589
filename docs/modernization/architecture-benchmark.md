# Simplified architecture benchmark

Generated: 2026-12-23T10:54:51.812Z
Mode: **live-provider-new-vs-captured-baseline** (model: `deepseek-flash`)

Identical questions, spreads and card order were used for all three pipelines.

| Pipeline | Provider calls / 8 cases | Avg latency | Avg relevance | Traditional correctness | Narrative pass | Cost / 10,000 readings |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Old default (native + hybrid routing, editorial off) | 2 | 429 ms | 0.896 | 1 | 1 | $0.00 |
| Old editorial-enabled (understanding + rewrite) | 10 | 2053 ms | 0.625 | 1 | 0.5 | $0.85 |
| New simplified (question understanding + Answer polish + native NLG) | 14 | 1291 ms | 0.875 | 1 | 1 | $0.88 |

Relevance = fraction of the structured question terms (subject phrase, temporal context, timeframe, alternatives) present in the answer. Traditional correctness = all visible card names correspond to drawn cards. Narrative pass = no banned generic prose and minimum answer/reading length.

## Per-case results

| Case | New calls | New latency | New relevance | Old default relevance | Old editorial relevance | Old editorial calls |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| relationship-en | 2 | 1413 ms | 1.00 | 1.00 | 1.00 | 1 |
| communication-en | 1 | 814 ms | 1.00 | 1.00 | 1.00 | 1 |
| mandatory-gt-en | 2 | 1200 ms | 1.00 | 0.67 | 0.00 | 1 |
| dutch | 2 | 1671 ms | 1.00 | 1.00 | 1.00 | 2 |
| japanese | 2 | 1567 ms | 1.00 | 1.00 | 1.00 | 2 |
| conditional-en | 1 | 859 ms | 1.00 | 1.00 | 1.00 | 1 |
| ambiguous-en | 2 | 1357 ms | 0.00 | 0.50 | 0.00 | 1 |
| career-en | 2 | 1449 ms | 1.00 | 1.00 | 0.00 | 1 |

