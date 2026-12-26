# Candidate D production migration report

Status: **implementation prepared on the feature branch; not merged, pushed or deployed.** Deployment requires explicit approval.

## 1. Final quality validation

Human-review packet (original question, drawn cards and verbatim D output): `review-d-packet.md`.

Reviewed prompt: `lenormand.interpretation.v7`, model `deepseek-flash`, temperature `0`. The final warm-cache validation run produced the packet currently in `review-d-packet.md`.

Manual checks on the four original regressions in that packet:

- **reg-a (5-card line):** direct answer about Mahican's behaviour; Whip–Fox–Bear–Birds–Scythe order is complete and correct; no workplace cause is imported; uncertainty about motive is explicit.
- **reg-b (3×3):** direct answer about happiness after divorce; centre Stars, rows/columns and the named lines are correctly used; no invented card or position; the answer is conditional rather than guaranteed.
- **reg-c (3×3):** directly answers whether to look for another woman; Bear–Ring–Woman and Key–Man–Snake are correct; no invented person or event.
- **reg-d (Grand Tableau):** gives a reasoned tendency without false certainty; Woman in Whip (11), Clouds in Woman's house (29), Ring in Coffin (8), Whip in Ring (25), Heart in Stars (16), Key in Stork (17), Man in Anchor (35) and Mountain in Bear (15) are all correct for the draw.

Earlier prompt iterations did expose occasional 3×3 row/direction mistakes (for example calling Anchor “above” Stars). Prompt v4 added exact named grid lines, v5 added an exact-direction rule, v6 moved the model to temperature 0 and v7 clarified orthogonal versus diagonal adjacency. The final v7 packet has no observed card, line, position or house error. This is a reviewed sample, not proof that a stochastic model can never err; human review and post-deployment sampling remain necessary.

Live validation (`production-d-validation.json`, `warm` and `cold` summaries): 41/41 readings completed across 30 corpus cases, 10 concurrent multilingual cases and one fixed-spread follow-up. All 10 multilingual readings completed; deterministic script checks passed for Japanese, Korean and Arabic, while the Latin-script languages were reviewed as text. No truncation or missing Explanation occurred.

Residual quality limitation: the model can still add a mild unsupported inference (for example a work-related cause for a relationship question) in some prompts. The remaining mitigation is prompt discipline and human review; no second validation/repair model call is used.

## 2. Production architecture now in the working tree

```
Original question + exact native spread facts + card cores
  → one DeepSeek Flash call
  → { Answer, Explanation } in the original question language
  → UI, local history, share, Copy for AI
```

The native layer supplies only the original question, card IDs/positions, spread method, exact grid line/house facts, significator positions and the 36 traditional card cores. It supplies no subject/intent classification, polarity, authored pair narrative, deterministic synthesis, ranked evidence or conclusion. There is no second model call, repair call or fallback interpretation engine.

Preserved:

- Card draw/randomisation (`Deck.tsx`, physical input) and all spread definitions.
- 36 source-compared card cores and their provenance.
- All six spread IDs and exact geometry, including Grand Tableau houses and significators.
- UI reading order and components, Classic analysis, local history and saved readings, share links, Copy for AI, PDF/copy actions.
- All existing analytics events and self-hosted Umami, including website ID `725954cf-c348-4e03-9516-bf3afd9dbaef`.
- Daily Card local editorial content with no provider request.
- Learn content and educational combination explorer: all 630 authored pair notes remain in the repository because Learn uses them. They are no longer imported by the reading generation path. The same applies to the house prose and `relation-graph.ts` used by Learn practice.

Removed from generation: `engine.ts`, `contextual-narrative.ts`, `narrative.ts`, `ai-context.ts`, `question-router.ts`, `question-understanding.ts`, `results-narrative*`, the two old provider routes/services/clients, the old hook/orchestrator and `ReadingDiagnostics`.

## 3. Exact migration surface and code reduction

### Added runtime files — 1,087 lines

| File | Lines |
| --- | ---: |
| `app/api/readings/interpretation/route.ts` | 133 |
| `hooks/useReading.ts` | 235 |
| `lib/interpretation/client.ts` | 119 |
| `lib/interpretation/config.ts` | 144 |
| `lib/interpretation/prompt.ts` | 179 |
| `lib/interpretation/reading.ts` | 61 |
| `lib/interpretation/service.ts` | 169 |
| `lib/interpretation/types.ts` | 47 |

Also added: `scripts/smoke-interpretation.ts` (99 lines), `lib/__tests__/interpretation-prompt.test.ts` (78), `lib/__tests__/interpretation-service.test.ts` (181).

### Deleted runtime files — 3,811 lines

```
62   app/api/readings/narrative/route.ts
125  app/api/readings/question-understanding/route.ts
85   components/ReadingDiagnostics.tsx
507  hooks/useNativeReading.ts
398  lib/interpretation/ai-context.ts
27   lib/interpretation/card-subjects.ts
327  lib/interpretation/contextual-narrative.ts
263  lib/interpretation/engine.ts
41   lib/interpretation/knowledge/cards.ts
117  lib/interpretation/narrative.ts
107  lib/interpretation/question-router.ts
194  lib/interpretation/question-understanding.ts
9    lib/interpretation/results-narrative.ts
163  lib/interpretation/schema.ts
234  lib/question-understanding-client.ts
734  lib/question-understanding-service.ts
102  lib/reading-orchestration.ts
147  lib/results-narrative-client.ts
169  lib/results-narrative-service.ts
```

Also deleted: 1,733 lines of obsolete interpreter tests and 1,309 lines of obsolete benchmark/audit/smoke scripts.

### Modified runtime files — net −533 lines

```
   5 +    4 - app/HomeClient.tsx
   0 +    1 - app/api/readings/share/route.ts
  32 +   63 - app/how-readings-work/page.tsx
   2 +    2 - app/layout.tsx
   7 +    6 - app/learn/card-combinations/page.tsx
   1 +    1 - app/learn/combinations/layout.tsx
  28 +   72 - app/learn/combinations/page.tsx
   1 +    1 - app/learn/page.tsx
   5 +    4 - app/learn/practice/page.tsx
  44 +   46 - app/privacy/page.tsx
   1 +    1 - app/read/layout.tsx
   4 +   35 - app/read/new/page.tsx
  35 +  139 - app/read/shared/[encoded]/SharedReadingClient.tsx
   3 +    3 - app/terms/page.tsx
   5 +    6 - components/CardDetailSections.tsx
   1 +    1 - components/ClassicAnalysisPanel.tsx
   0 +   24 - components/CopyForAIButton.tsx
   1 +   32 - components/DailyCardModal.tsx
  16 +  128 - components/NativeReadingDisplay.tsx
  10 +   78 - components/ReadingViewer.tsx
   0 +   20 - components/reading/ReadingActions.tsx
   5 +   16 - hooks/useAutoSaveReading.ts
   0 +   10 - lib/constants.ts
 122 +   33 - lib/copy-for-ai.ts
   0 +    3 - lib/deepseek-provider.ts
   2 +    4 - lib/interpretation/knowledge/pairs/pairs-a.ts
   2 +    4 - lib/interpretation/knowledge/pairs/pairs-b.ts
   2 +    4 - lib/interpretation/knowledge/pairs/pairs-c.ts
   2 +    4 - lib/interpretation/knowledge/pairs/pairs-d.ts
   2 +    4 - lib/interpretation/knowledge/pairs/pairs-e.ts
   4 +    2 - lib/interpretation/relation-graph.ts
  13 +   70 - lib/interpretation/structured-facts.ts
   1 +    2 - lib/learn/combinations.ts
   0 +   57 - lib/reading-storage.ts
   1 +    1 - lib/spreads.ts
   0 +    9 - lib/types/reading.ts
```

### Net production reduction

**3,811 lines in deleted files + 533 net lines removed from modified files − 1,087 lines in new files = 3,257 fewer runtime lines.** This excludes tests, scripts, documentation and the shallow edits to the retained Learn pair/house data. The 630 pair entries themselves are deliberately retained for Learn, not deleted.

## 4. Remaining model dependencies

Only DeepSeek Flash through `lib/deepseek-provider.ts`; no AI SDK or other provider. Environment variables: `DEEPSEEK_API_KEY` (or legacy `DEEPSEEK_API`), `DEEPSEEK_MODEL`, `DEEPSEEK_BASE_URL`, `INTERPRETATION_KILL_SWITCH`, `INTERPRETATION_TIMEOUT_MS`, and the existing `DEEPSEEK_*_USD_PER_MILLION` pricing values. `QUESTION_UNDERSTANDING_*` configuration is obsolete; the old kill switch is honoured only as a migration-safe disable alias.

One provider call per successful question-based reading. Daily Card and Classic analysis use none. Provider failure returns a retryable error; no silent interpretation fallback.

## 5. Reliability and measured cost

### Test results

- 386 Vitest tests passed, 60 suites.
- `bun run test:typecheck` passed.
- `bun run tsc --noEmit` passed.
- `bun run lint` passed with the pre-existing Tailwind class-order warnings.
- `bun run build` passed.
- New tests cover: one provider call, prompt facts/no old semantics, exact GT houses/significators, cold vs warm usage accounting, concurrent requests without cross-contamination, provider 503/network failures, disabled provider, truncated/incomplete output and no repair fallback.
- Live: 41/41 completed. Concurrent multilingual batch: 10/10. Follow-up: 1/1.

### Cache observations

The 82.3% experiment hit rate was not assumed.

- Cold/partially warm v7 run: first call `128/1155` cached; overall `887/1169` cached (`75.8%`).
- Warm v7 run: overall `940/1169` cached (`80.3%`); 30-case corpus `951/1178` (`80.8%`); Grand Tableau `1408/1560` (`90.3%`).
- Cache hit rates vary with provider cache state. Cold-cache accounting is also covered by unit tests with mocked `cachedInputTokens=0`; live cold cache cannot be forced because provider cache is shared across runs.

### Cost at actual measured usage

Warm v7 (41 readings: corpus + multilingual + follow-up):

- Overall: `$2.1961`/10k peak, `$1.0981`/10k off-peak.
- 30-case corpus: `$2.0807`/10k peak, `$1.0403`/10k off-peak.
- Multilingual batch: `$2.5309`/10k peak, `$1.2655`/10k off-peak.
- Follow-up: `$2.3114`/10k peak, `$1.1557`/10k off-peak.

Per spread off-peak (warm v7): sentence-3 `$1.0362`, sentence-5 `$1.0613`, Petit Tableau `$1.1117`, Grand Tableau `$1.1492`, single `$0.8264`, daily `$0.7934`. Peak is approximately 2× these values.

No reading meets the `$1/10,000` target at peak pricing. Off-peak, single and daily cases meet it; the 30-case corpus is 4.0% above target (`$1.0403`), and multilingual/follow-up/larger outputs exceed it. The cold/partially warm measurement was `$1.1596`/10k off-peak. `production-d-validation-cold.json` is a summarized snapshot of that cold run, not a direct output file of `validate-production.ts`. The final prompt clarification adds a small cost; per explicit review guidance, no further token optimization was pursued at the expense of geometry accuracy. Do not treat `$1/10k` as guaranteed for all traffic mixes.

## 6. Deployment and rollback

1. **Review gate:** approve the working-tree diff and `review-d-packet.md`; confirm the privacy/terms text about sending question + cards to DeepSeek is acceptable.
2. **Staging/preview:** deploy the branch to a non-production preview after approval. Set `DEEPSEEK_API_KEY`, `DEEPSEEK_MODEL=deepseek-flash`, `INTERPRETATION_KILL_SWITCH=false`; run `bun scripts/smoke-interpretation.ts` with `SMOKE_BASE_URL`. Confirm one 200 response, complete Answer + Explanation, and `meta.providerCalled=true`.
3. **Production:** deploy the reviewed commit. Monitor provider error rate, missing-Explanation/truncation rate, latency, 429s, cache-token share and cost per 10k. Re-run the smoke script and a multilingual sample after deployment.
4. **Emergency stop:** set `INTERPRETATION_KILL_SWITCH=true` and redeploy/refresh config. Readings then show the explicit retryable error; they do not silently use the removed old engine.
5. **Rollback:** redeploy the previous known-good pre-migration commit (`2c67886` on this branch) or `git revert` the final migration commit. Do not roll back only to the intermediate migration commit `fb1b018`, which predates these review fixes. No database migration is needed. Local history remains readable because old `plan`/`analysis` fields are ignored on read and `interpretationFull` is preserved. Old shared links continue to decode their stored `answer`/`reading`; the old `u.understanding` field is ignored.

No merge, commit or deployment has been performed.
