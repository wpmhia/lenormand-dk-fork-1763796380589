# Reading quality report

Status: hybrid English-only architecture. Updated 2026-12-24.

## Architecture validated

- Native code supplies exact cards/positions, spread method, grid geometry, Grand Tableau houses/significators and source-compared card cores.
- One concise DeepSeek Flash call receives the original question, unordered card names, significators present and card cores, and returns only an English Answer.
- Deterministic English NLG generates the Reading locally from native facts and traditional knowledge. It never produces a second answer or verdict.
- Daily Card, card interactions and Learn reference material make no model call.

## Evidence

- Prototype report and complete examples: `experiments/shadow/hybrid/report.md`, `experiments/shadow/hybrid/results/complete-examples.md`, `sample-readings.md`.
- Blind comparison (original NLG vs candidate D vs hybrid): `experiments/shadow/hybrid/evaluation/scores.json`.
- Final English-only prototype cost (31 cases): **$0.7339/10k off-peak**, `$1.4678/10k peak`; 30-case corpus `$0.7373/10k` off-peak; Daily Card `$0`.
- Hybrid Grand Tableau off-peak cost `$0.7564/10k`, all 36 cards covered in deterministic Reading.
- No truncation or missing Answer in the 31-case run.

## Interpretive limits

- DeepSeek can still produce a mild unsupported inference; the Answer prompt forbids positions, adjacency, directions, timing and houses unless supplied (none are supplied), and prototype outputs were reviewed for this.
- Deterministic NLG is factual and comprehensive but more mechanical than candidate D, especially in long Grand Tableau columns; templates avoid keyword lists but repeat card descriptions across rows/columns.
- Card cores are source-compared with expert review pending, not independent expert-approved doctrine.
- The exact full 36-card Dutch Grand Tableau draw was not available; the fixture preserves known positions with deterministic fill for the remaining cards.

## Governance

- One provider call for Answer; deterministic NLG provider cost is $0.
- No language detection, translation, locale packs or interface localization.
- Emergency stop: `INTERPRETATION_KILL_SWITCH=true`; rollback target is the previous production commit before this integration.
