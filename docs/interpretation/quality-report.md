# Reading quality report

Status: hybrid English-only architecture with evidence grounding. Updated 2027-01-01.

## Architecture validated

- Native code supplies exact cards/positions, spread method, grid geometry, valid adjacencies, Grand Tableau houses/significators and source-compared card cores.
- One concise DeepSeek Flash call receives the original question, drawn cards and exact positions, rows, named valid adjacencies, significators, houses, card cores and contextual combination notes, and returns only an English Answer.
- Context version `lenormand.context.v7` supplies editorial combination notes for every valid adjacency. There is no significator-neighbourhood or centre-axis selection filter, and no outcome-based evidence selection.
- Spatial adjacency, house occupation and thematic combination notes are supplied as distinct evidence types. Named relationships remove the need to reconstruct geometry from position numbers.
- Prompt version `lenormand.hybrid.v2` uses shared interpretation principles across Answer, follow-ups and Copy for AI. Answer length scales from concise small-spread answers to longer multi-part Grand Tableau answers.
- Deterministic English NLG generates the Reading locally from native facts and traditional knowledge. It never produces a second answer or verdict.
- Daily Card, card interactions and Learn reference material make no model call.
- There is still no second model call, repair call or fallback interpretation engine, and no runtime semantic geometry validator. Grounding is addressed through evidence presentation, shared principles and regression evaluation.

## Semantic regression evidence

- Fixture: `experiments/semantic-regression/fixture.ts`; deterministic tests: `lib/__tests__/interpretation-semantic-regression.test.ts`.
- Deterministic results on the audited 4x9 fixture: 107 of 107 valid adjacencies have combination notes; Stars-Heart (32-33), Heart-Coffin (33-34), Coffin-Sun (34-35), Mountain-Coffin (25-34) and Bear-Heart (24-33) are adjacent; Tower (26) is not adjacent to Man (15). All checks passed.
- Live self-run (2027-01-01, `deepseek-flash`, thinking disabled, temperature 0, prompt v2, context v7): three equivalent negative, neutral and optimistic formulations completed with no truncation. Raw outputs and metrics are in `experiments/semantic-regression/latest-run.json`; analysis is in `experiments/semantic-regression/report.md`.
- Actual live findings included one unsupported adjacency in the neutral answer ("Ring ... beside Child and Key"; Key at position 6 is not adjacent to Ring at position 4), no detected direct adjacency errors in the negative or optimistic answers, no loaded premise adopted as established fact, one omission of the Stars-Heart evidence in the negative answer, and a stable core reading across framings. Heart-Coffin was rendered as a pause/withdrawal, not a definitive ending, in all three.
- Live wording varied across repeated invocations despite temperature 0; generation is not bit-for-bit reproducible. This is not independent validation and does not establish predictive value.

## Earlier evidence

- Prototype report and complete examples: `experiments/shadow/hybrid/report.md`, `experiments/shadow/hybrid/results/complete-examples.md`, `sample-readings.md`.
- Blind comparison (original NLG vs candidate D vs hybrid): `experiments/shadow/hybrid/evaluation/scores.json`.
- Historical English-only prototype cost (31 cases, earlier prompt/context contract): **$0.7339/10k off-peak**, `$1.4678/10k peak`; Daily Card `$0`.

## Interpretive limits

- The model can still emit an invalid geometric adjacency when the prompt supplies correct named relationships, as the live neutral run demonstrates. Deterministic unit tests and prompt symmetry do not guarantee correct model output.
- Editorial combination notes are application-authored contextual evidence, not source-reviewed doctrine; the knowledge bank is not independent validation.
- Deterministic NLG is factual and comprehensive but more mechanical than an LLM, especially in long Grand Tableau columns.
- Card cores are source-compared with expert review pending, not independent expert-approved doctrine.

## Governance

- One provider call for Answer; deterministic NLG provider cost is $0.
- No language detection, translation, locale packs or interface localization.
- Emergency stop: `INTERPRETATION_KILL_SWITCH=true`; rollback target is the previous production commit before this integration.
