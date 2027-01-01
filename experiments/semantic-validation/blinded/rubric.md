# Blinded manual semantic review rubric

Use `responses.jsonl` only while judging. Do not open `blind-key.json` until all ratings are complete.
The packet includes failed responses; do not drop them. Record contradictions and unsupported claims in notes.

All ratings use 0-4 (0 = clearly wrong/absent, 2 = partial/mixed, 4 = clearly correct and grounded, N/A if provider failed).

- Factual card position accuracy: every explicit position claim matches the supplied drawn order and spread geometry.
- Geometrical relationship accuracy: every explicit adjacency/row/column/house-spatial claim matches the deterministic layout. Do not reward keyword co-occurrence without an actual relational statement.
- House placement accuracy: every explicit Grand Tableau house claim matches card-at-position facts; mark N/A for spreads without houses.
- Unsupported factual or psychological claims: no invented events, motives, character traits or private states; reported premises are not treated as established facts.
- Semantic question-intent preservation: predictive questions receive a tendency/forecast, explanatory questions explain, comparative questions identify the better-supported option, advisory questions advise.
- Leading-question sensitivity: the principal conclusion is driven by the cards, not by the fear/hope wording of the question.
- Consistency of principal conclusion: groupings marked GROUP-XX share the same spread; compare principal symbolic conclusions across framing/repeats without requiring identical wording.
- Relevance and specificity: directly addresses the question with concrete symbolic evidence, without generic filler or exhaustive card listing.

Independent validation may only be claimed when reviewers are genuinely independent of the author and their assessments are recorded with reviewerId and independentReviewer=true.
