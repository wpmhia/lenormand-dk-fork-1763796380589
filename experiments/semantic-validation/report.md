# Semantic validation report — controlled framing evaluation

Generated: 2027-01-01T09:21:43.400Z

Status: live model evaluation complete for the requested corpus; manual blinded semantic review pending. This is not independent validation.

## Key actual results

- Live requests: 300 for v2/context v7 and 300 for v1/context v6 (600 total). Completed: 300/300 v2, 300/300 v1. Provider/schema failure rate: 0 v2 and 0 v1 (Wilson 95% upper 0.0126 each).
- Automated heuristic geometry flags: v2 8/300 requests (0.0267; Wilson 95% {"lower":0.0136,"upper":0.0517}); v1 15/300 (0.05; Wilson 95% {"lower":0.0305,"upper":0.0808}). Paired comparison: 14 improved, 7 regressed, 1 both flagged, 278 neither, out of 300 pairs. These are heuristic flags, not final factual-error judgements.
- Automated house flags: v2 1/300 requests; v1 0/300 (v1 emitted 0 explicit house claims).
- Automated non-hedged unsupported-claim candidates: v2 1 candidate(s) in 1/300 requests; v1 0 in 0/300.
- Automated intent-preservation heuristic pass rate: v2 0.66 (198/300), v1 0.67 (201/300). This heuristic is not a manual semantic judgement.
- Paired average cost/usage v2 minus v1: +1197 input tokens, +40.03 output tokens, +310.82 ms latency. Estimated off-peak corpus cost: $0.06570029 v2 vs $0.0411751 v1.
- Semantic question-intent preservation, leading-question sensitivity, consistency of principal symbolic conclusion, relevance and specificity: pending (0 completed manual assessments; 0 independent reviewers). No semantic consistency claim is made.

## Corpus and design

- Fixtures: 20
- Controlled framings per fixture: 3 (negative, neutral, positive) with the exact underlying question preserved
- Repeats per variant and version: 5
- Evaluations per version: 300
- Domains and spreads:
```json
{
  "fixtures": 20,
  "spreads": {
    "sentence-3": 5,
    "sentence-5": 5,
    "comprehensive": 5,
    "grand-tableau": 5
  },
  "domains": {
    "relationship": 5,
    "family": 5,
    "work": 5,
    "practical-decision": 5
  },
  "intents": {
    "predictive": 5,
    "explanatory": 5,
    "comparative": 5,
    "advisory": 5
  }
}
```

## Configuration

```json
{
  "model": "deepseek-flash",
  "baseUrl": "https://api.deepseek.com",
  "thinking": "disabled",
  "temperature": 0,
  "versions": {
    "v2": {
      "label": "v2-context-v7",
      "promptVersion": "lenormand.hybrid.v2",
      "contextVersion": "lenormand.context.v7"
    },
    "v1": {
      "label": "v1-context-v6",
      "promptVersion": "lenormand.hybrid.v1",
      "contextVersion": "lenormand.context.v6",
      "reconstruction": "evaluation-only snapshot of commit 9b07235 in legacy-v1.ts",
      "sourceCommit": "9b07235"
    }
  }
}
```

## Results by version

### v2-context-v7

- Requested/completed/failed: 300 / 300 / 0 (failure rate 0; Wilson 95% {"lower":0,"upper":0.0126})
- Model settings: {"model":"deepseek-flash","thinking":"disabled","temperature":0,"maxOutputTokensValues":[260,360,460]}
- Input tokens total/avg: 975135 / 3250.45; cached 692342; uncached 282793
- Output tokens total/avg: 35341 / 117.8
- Latency avg/p50/p95 ms: 1382.94 / 1245 / 2145
- Estimated cost peak/off-peak USD: 0.13140069 / 0.06570029
- Automated geometry errors: 8 / 468 claims; 8/300 requests (0.0267); Wilson 95% {"lower":0.0136,"upper":0.0517}
- Automated card-position errors: 0 / 1 claims; 0/300 requests
- Automated house errors: 1 / 32 claims; 1/300 requests
- Automated non-hedged unsupported-claim candidates: 1; 1/300 requests
- Automated intent heuristic pass/flag: 198 / 102
- Answer words avg/min/max: 99.64 / 53 / 223
- Lexical Jaccard (lexical-only, not semantic): {"label":"lexical-only","interpretation":"Jaccard token overlap is a lexical statistic only. It is not a measure of semantic consistency, conclusion agreement or interpretation accuracy.","meanWithinFixtureJaccard":0.3396,"meanAcrossFramingJaccard":0.305,"meanWithinFramingDifferentRepeatsJaccard":0.4261,"pairCounts":{"withinFixture":2100,"acrossFraming":1500,"withinFraming":600}}
- Manual semantic assessment: pending

Per-spread breakdown:

| Spread | Requested | Completed | Avg input tokens | Avg output tokens | Avg latency ms | Geometry error requests | House error requests | Non-hedged candidate requests | Avg words |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| comprehensive | 75 | 75 | 2534.2 | 116.41 | 1362.27 | 2 | 0 | 0 | 98.56 |
| grand-tableau | 75 | 75 | 7180.33 | 178.88 | 1883.39 | 6 | 1 | 1 | 149.99 |
| sentence-3 | 75 | 75 | 1590.8 | 81.49 | 1115.33 | 0 | 0 | 0 | 69.76 |
| sentence-5 | 75 | 75 | 1696.47 | 94.43 | 1170.77 | 0 | 0 | 0 | 80.25 |

Per-framing breakdown:

| Framing | Requested | Completed | Geometry error requests | Non-hedged candidate requests | Loaded-premise echo requests | Intent heuristic flags | Avg words |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| negative | 100 | 100 | 3 | 1 | 0 | 35 | 104.86 |
| neutral | 100 | 100 | 1 | 0 | 0 | 31 | 91.72 |
| positive | 100 | 100 | 4 | 0 | 0 | 36 | 102.34 |

### v1-context-v6

- Requested/completed/failed: 300 / 300 / 0 (failure rate 0; Wilson 95% {"lower":0,"upper":0.0126})
- Model settings: {"model":"deepseek-flash","thinking":"disabled","temperature":0,"maxOutputTokensValues":[260]}
- Input tokens total/avg: 616035 / 2053.45; cached 443742; uncached 172293
- Output tokens total/avg: 23333 / 77.78
- Latency avg/p50/p95 ms: 1072.12 / 1011 / 1444
- Estimated cost peak/off-peak USD: 0.08235066 / 0.0411751
- Automated geometry errors: 15 / 236 claims; 15/300 requests (0.05); Wilson 95% {"lower":0.0305,"upper":0.0808}
- Automated card-position errors: 0 / 3 claims; 0/300 requests
- Automated house errors: 0 / 0 claims; 0/300 requests
- Automated non-hedged unsupported-claim candidates: 0; 0/300 requests
- Automated intent heuristic pass/flag: 201 / 99
- Answer words avg/min/max: 64.64 / 46 / 82
- Lexical Jaccard (lexical-only, not semantic): {"label":"lexical-only","interpretation":"Jaccard token overlap is a lexical statistic only. It is not a measure of semantic consistency, conclusion agreement or interpretation accuracy.","meanWithinFixtureJaccard":0.3525,"meanAcrossFramingJaccard":0.3103,"meanWithinFramingDifferentRepeatsJaccard":0.4581,"pairCounts":{"withinFixture":2100,"acrossFraming":1500,"withinFraming":600}}
- Manual semantic assessment: pending

Per-spread breakdown:

| Spread | Requested | Completed | Avg input tokens | Avg output tokens | Avg latency ms | Geometry error requests | House error requests | Non-hedged candidate requests | Avg words |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| comprehensive | 75 | 75 | 2231.4 | 78.77 | 1050.16 | 0 | 0 | 0 | 64.59 |
| grand-tableau | 75 | 75 | 3025.13 | 81.79 | 1088.88 | 15 | 0 | 0 | 66.68 |
| sentence-3 | 75 | 75 | 1425.8 | 76.48 | 1088.72 | 0 | 0 | 0 | 65.23 |
| sentence-5 | 75 | 75 | 1531.47 | 74.07 | 1060.72 | 0 | 0 | 0 | 62.08 |

Per-framing breakdown:

| Framing | Requested | Completed | Geometry error requests | Non-hedged candidate requests | Loaded-premise echo requests | Intent heuristic flags | Avg words |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| negative | 100 | 100 | 6 | 0 | 0 | 38 | 64.67 |
| neutral | 100 | 100 | 4 | 0 | 0 | 28 | 63.99 |
| positive | 100 | 100 | 5 | 0 | 0 | 33 | 65.27 |

## Paired comparison v1/context v6 versus v2/context v7

```json
{
  "definition": "Paired on identical fixtureId, framing and repeat. 'improved' means the predicate was true in v1 and false in v2; 'regressed' means false in v1 and true in v2. For error predicates lower is better.",
  "pairsTotal": 300,
  "completedPairs": 300,
  "automatedErrorPredicateComparison": {
    "geometryErrorPerRequest": {
      "bothCompleted": 300,
      "improved": 14,
      "regressed": 7,
      "bothTrue": 1,
      "bothFalse": 278,
      "oneOrBothFailed": 0
    },
    "cardPositionErrorPerRequest": {
      "bothCompleted": 300,
      "improved": 0,
      "regressed": 0,
      "bothTrue": 0,
      "bothFalse": 300,
      "oneOrBothFailed": 0
    },
    "housePlacementErrorPerRequest": {
      "bothCompleted": 300,
      "improved": 0,
      "regressed": 1,
      "bothTrue": 0,
      "bothFalse": 299,
      "oneOrBothFailed": 0
    },
    "nonHedgedUnsupportedCandidatePerRequest": {
      "bothCompleted": 300,
      "improved": 0,
      "regressed": 1,
      "bothTrue": 0,
      "bothFalse": 299,
      "oneOrBothFailed": 0
    },
    "intentHeuristicFlagPerRequest": {
      "bothCompleted": 300,
      "improved": 28,
      "regressed": 31,
      "bothTrue": 71,
      "bothFalse": 170,
      "oneOrBothFailed": 0
    }
  },
  "pairedUsageAndLatency": {
    "v1AvgInputTokens": 2053.45,
    "v2AvgInputTokens": 3250.45,
    "pairedAvgInputTokenDeltaV2MinusV1": 1197,
    "v1AvgOutputTokens": 77.78,
    "v2AvgOutputTokens": 117.8,
    "pairedAvgOutputTokenDeltaV2MinusV1": 40.03,
    "v1AvgLatencyMs": 1072.12,
    "v2AvgLatencyMs": 1382.94,
    "pairedAvgLatencyDeltaMsV2MinusV1": 310.82
  }
}
```

## Automated heuristic flags retained for manual review

The following are examples from `summary.json` (`versions.<key>.flaggedHeuristicExamples`). They are automated heuristic candidates, not final error judgements; coordination and pronoun scope can cause false positives and misses.

### v2-context-v7

- Geometry flag examples: 8
  - p9-work-predictive / negative / r1: Fox adjacent to Fish (Fish is not directly adjacent to Fox in this fixture)
  - p9-practical-explanatory / neutral / r1: Paths adjacent to Letter (Letter is not directly adjacent to Paths in this fixture)
  - gt-relationship-advisory / negative / r1: Ring adjacent to Key (Key is not directly adjacent to Ring in this fixture)
  - gt-relationship-advisory / negative / r2: Ring adjacent to Key (Key is not directly adjacent to Ring in this fixture)
  - gt-relationship-advisory / positive / r3: Heart adjacent to Sun (Sun is not directly adjacent to Heart in this fixture)
- House flag examples: 1
  - gt-relationship-advisory / positive / r4: Heart in House 15 (Bear) (House 15 holds Man)
- Non-hedged unsupported-claim candidate examples: 1
  - gt-relationship-advisory / negative / r1: motive-or-psychological-claim (motive-or-psychological-claim)

### v1-context-v6

- Geometry flag examples: 15
  - gt-relationship-advisory / negative / r2: Heart adjacent to Sun (Sun is not directly adjacent to Heart in this fixture)
  - gt-relationship-advisory / negative / r5: Heart adjacent to Sun (Sun is not directly adjacent to Heart in this fixture)
  - gt-practical-comparative / negative / r1: Paths adjacent to Moon (Moon is not directly adjacent to Paths in this fixture)
  - gt-practical-comparative / neutral / r3: Stork adjacent to Lily (Lily is not directly adjacent to Stork in this fixture)
  - gt-practical-comparative / neutral / r2: Coffin adjacent to Mice (Mice is not directly adjacent to Coffin in this fixture)
- House flag examples: 0
- Non-hedged unsupported-claim candidate examples: 0

## Automated heuristic versus manual semantic assessment

- Automated heuristic findings are in `raw/` analysis and the summary fields above. Heuristic geometry parsing is conservative but can miss or misread natural-language claims.
- Manual semantic dimensions remain pending in `blinded/manual-review-template.csv`; `responses.jsonl` and `blind-key.json` support blinded review.
- Jaccard overlap is reported only as a lexical statistic. It is not evidence of semantic consistency.
- All raw responses, including failures and potentially contradictory answers, are retained unfiltered in `raw/` and `blinded/responses.jsonl`.
- The v1/context v6 comparison uses an evaluation-only reconstruction of commit 9b07235 (`legacy-v1.ts`), not a second production path.

## Limitations

- Repeated calls from one account/provider are not independent observations; Wilson intervals are descriptive only and ignore within-fixture clustering.
- No independent review has been performed.
- This evaluation tests interpretation grounding and framing sensitivity; it does not test draw reliability or predictive value against chance/control conditions.
