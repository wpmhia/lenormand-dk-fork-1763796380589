# Reading quality report

Status: candidate D production migration. Updated 2026-12-24.

## Architecture validated

- Native code supplies the original question, exact card IDs/positions, spread method, grid lines, Grand Tableau houses/significators and source-compared card cores.
- A question-based reading sends all of that to DeepSeek Flash in one call. DeepSeek writes the Answer and Explanation in the original question language. There is no separate question-understanding, deterministic synthesis, rewrite, repair or fallback call.
- Daily Card content, Classic analysis and Learn reference material use no model call.

## Evidence

- Blind A/B/C/D comparison: `experiments/shadow/report.md` and `experiments/shadow/evaluation/`.
- Final production prompt (`lenormand.interpretation.v7`, temperature 0) human-review packet: `experiments/shadow/review-d-packet.md`.
- Live production validation: `experiments/shadow/production-d-validation.json`.
- Migration and deployment-readiness details: `experiments/shadow/migration-report.md`.

The final four original regression outputs were manually checked for direct answers, card fidelity, complete card order, exact positions/grid/houses, original language and calibrated claims. The live validation run completed 41/41 readings across the 30-case corpus, 10 concurrent multilingual questions and one fixed-spread follow-up. No truncated or incomplete output was observed.

## Measured operating cost

Warm-cache production validation: 80.3% of input tokens cached overall; `$1.0981` per 10,000 readings off-peak and `$2.1961` at peak. The 30-case corpus measured `$1.0403` per 10,000 off-peak; multilingual traffic measured `$1.2655`. Cold/partially warm cache measured `$1.1596` off-peak. Cache hit rates vary; the earlier 82.3% experiment rate is not assumed in production.

## Interpretive limits

- A stochastic language model can still make a mild unsupported inference or spatial wording mistake. The prompt supplies exact facts and temperature is 0; the human-review packet and post-deployment sampling remain part of quality control.
- Card cores are source-compared with expert review pending, not independent expert-approved doctrine.
- The 630 authored pair notes are finite educational reference text, not historical doctrine and not used as production prompt input.
- Readings are symbolic guidance, not factual verification of hidden motives, medical/legal/financial outcomes or guaranteed events.
