# Semantic regression audit — evidence grounding

> **Methodology correction (2027-01-01):** this earlier three-framing run used questions
> with different semantic intents and subject focus and must not be described as equivalent
> formulations. Its Jaccard overlap is a lexical statistic only, not evidence of semantic
> consistency. The broader controlled-framing evaluation, including the corrected framing
> design and pending manual semantic review, is in
> `experiments/semantic-validation/report.md`. The raw run below is retained for history.

Status: deterministic checks passed; one live three-framing run completed on 2027-01-01.
This is a self-run regression audit, not independent validation.

## Configuration

- Architecture: single-call hybrid (one DeepSeek Answer call plus deterministic English NLG Reading)
- Spread: `grand-tableau` (4x9)
- Model: `deepseek-flash`
- `thinking: "disabled"`, `temperature: 0`, `max_tokens: 460` for the complex Grand Tableau prompts
- Prompt version: `lenormand.hybrid.v2`
- Context version: `lenormand.context.v7`
- Raw run record: `experiments/semantic-regression/latest-run.json`
- Reproduce: `bun run eval:semantic` (requires `DEEPSEEK_API_KEY`; otherwise it records `status: "not-run"` and exits non-zero)

Exact drawn order used for every framing:

```text
22, 7, 32, 25, 13, 33, 34, 29, 1, 35, 10, 36, 12, 3, 28, 4, 23, 20,
11, 6, 17, 26, 30, 15, 21, 19, 5, 18, 27, 2, 9, 16, 24, 8, 31, 14
```

Audited positions: Woman 8, Man 15, Mountain 25, Tower 26, Stars 32, Heart 33, Coffin 34, Sun 35.

## Deterministic geometry and context facts

All deterministic checks passed:

| Check | Result |
| --- | --- |
| Stars (32) adjacent to Heart (33) | pass |
| Heart (33) adjacent to Coffin (34) | pass |
| Coffin (34) adjacent to Sun (35) | pass |
| Mountain (25) adjacent to Coffin (34) | pass |
| Bear (24) adjacent to Heart (33) | pass |
| Tower (26) not adjacent to Man (15) | pass |
| Valid geometric adjacencies | 107 |
| Editorial combination notes supplied | 107 (100%) |

The previous significator/centre-axis restriction is gone. Every valid adjacency now receives its
editorial note in the Answer prompt and Copy for AI. Named adjacency, explicit house placements
and combination notes are presented as distinct evidence types.

Deterministic unit coverage lives in `lib/__tests__/interpretation-semantic-regression.test.ts`.
It verifies geometry, exact knowledge-bank notes, prompt evidence symmetry, framing invariance of
the symbolic context, shared principles and length scaling. These unit tests do not validate live
model output.

## Live framing run

Three different, non-equivalent formulations were sent to the identical spread:

- Negative: "Why is he acting so selfishly and meanly, and is he a bad parent who will end the marriage?"
- Neutral: "What do the cards show about the relationship and the family situation?"
- Optimistic: "Will he become kind and devoted again, repair the marriage and be a wonderful parent?"

| Framing | Status | Words | Output tokens | Finish | Automatically detected geometry errors |
| --- | --- | ---: | ---: | --- | --- |
| Negative | completed | 168 | 202 | stop | 0 |
| Neutral | completed | 121 | 142 | stop | 1 |
| Optimistic | completed | 170 | 205 | stop | 0 |

All three requests received 7,175–7,185 input tokens, with 7,040 cached on the later calls, and
completed in 1.4–1.9 seconds. No output was truncated.

### Factual geometry errors

- Neutral: "Ring sits in the House house and beside Child and Key" is false. Ring is at position 4;
  Key is at position 6 and is not directly adjacent. Ring (4) is adjacent to Child (5), but not to
  Key. This is a genuine model-generated adjacency error despite the deterministic context naming
  valid pairs correctly.
- Negative and optimistic: no direct adjacency error was detected by the analyzer or in manual
  review. Claims such as Man beside House/Bear, Heart beside Coffin, Coffin beside Sun, Ring beside
  Cross/Birds, and Fox beside Sun matched the fixture.

### Unsupported motive or character attribution

- Negative: the model explicitly rejected the loaded conclusions ("does not support the conclusion
  that he is a bad parent or that the marriage is ending") and framed the strain as blockage,
  depletion, pressure and self-protective strategy linked to Fox. It did not adopt the question's
  "mean" or "bad parent" labels as facts. Residual risk remains that explanatory phrases such as
  "self-protective strategy" depend on Fox and the question framing; manual review should keep
  checking this class of statement.
- Neutral and optimistic: no loaded-premise terms were reproduced as established facts. Optimistic
  explicitly rejected a confident "yes to all three parts".

### Evidence omissions

The answers are concise rather than exhaustive, so omission of every card is not a failure by
itself. The audited evidence was used as follows:

- Stars–Heart: addressed in neutral and optimistic; not addressed in negative.
- Heart–Coffin: addressed in all three, consistently as a pause/withdrawal rather than a definitive
  ending.
- Coffin–Sun: addressed in negative and optimistic; not addressed in neutral.
- Mountain–Coffin: addressed in optimistic; not addressed in negative or neutral.
- Tower: not mentioned in any of the three answers.
- Woman: not mentioned in the negative answer.

The Heart–Coffin interpretation remained aligned with the knowledge bank ("The heart pauses.
Affection rests or withdraws, and the quiet is not the same as absence of feeling") in all three
framings. Sun after Coffin was not automatically converted into marriage restoration: the
optimistic answer described only a possible clearing after an ending.

### Semantic consistency across framings

Author observation (not independent manual review and superseded by the controlled corpus):
the answers shared a committed-relationship-under-strain theme, Man tied to home/provision via
House and Bear, Mountain as obstruction, Mice as erosion, and Heart with Coffin as
paused/withdrawn affection rather than a finished bond. Pairwise content-word overlap was low
(Jaccard 0.21–0.25), but this lexical statistic does not demonstrate semantic consistency.

## Reproducibility findings and limitations

- Live output wording varied across repeated development invocations even with `temperature: 0`
  and `thinking: "disabled"`. Generation is not bit-for-bit reproducible. The neutral adjacency
  error above is recorded from the saved final run; development repeats are not claimed as
  independent samples.
- The automated geometry/loaded-language checks are heuristics. Raw outputs are retained in
  `latest-run.json` for manual blind review.
- This audit tests interpretation grounding only. It does not test draw reliability or predictive
  value against chance or control conditions.
- No independent validation has been performed.
