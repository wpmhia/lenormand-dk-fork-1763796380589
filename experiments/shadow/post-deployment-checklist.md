# Post-deployment verification checklist

Use this only after the owner manually deploys the approved commit. **Do not log, copy or inspect users' private questions, cards or readings for monitoring.** Use synthetic probes, aggregate counters and provider billing/usage dashboards. Any quality review of live content requires explicit user consent or an anonymized, approved sample.

## 1. Before opening traffic

- [ ] Confirm the deployed commit matches the approved final commit and the branch/PR record.
- [ ] Confirm `DEEPSEEK_API_KEY` (or legacy alias) and model `deepseek-flash` are configured; no provider key is exposed to the browser or logs.
- [ ] Confirm `INTERPRETATION_KILL_SWITCH=false` and legacy kill switches are not set unexpectedly.
- [ ] Confirm self-hosted Umami script URL, website ID `725954cf-c348-4e03-9516-bf3afd9dbaef` and event names are present in the built page.
- [ ] Confirm no production deployment workflow is triggered by repository merge; deployment is manual.
- [ ] Run `SMOKE_BASE_URL=<deployed URL> bun run smoke:interpretation` and confirm HTTP 200, `source=deepseek`, complete Answer and Explanation, `providerCalled=true`, `providerStatus=200`, no truncation.
- [ ] Run one synthetic three-card check for Dutch, Spanish and Japanese input and confirm the Answer and Explanation are in the question language.

## 2. First-hour functional checks (synthetic data only)

- [ ] All supported spreads: single, daily (local, no provider call), 3-card, 5-card, Petit Tableau and Grand Tableau.
- [ ] Answer appears directly, then Explanation; no missing section, no retry loop.
- [ ] Card order is complete and matches the draw.
- [ ] Petit Tableau centre, rows, columns and diagonals are described correctly.
- [ ] Grand Tableau positions, houses and significators are described correctly.
- [ ] Follow-up sends the original question + active follow-up + fixed cards in exactly one new call; prior turns are not sent.
- [ ] Mobile viewport, draw animation/reduced motion, history save/reopen, stored shared link and Copy for AI work.
- [ ] Copy for AI contains the question, cards, positions, geometry, houses (where applicable), completed reading and `lenormand.context.v5`; it makes no network call itself.
- [ ] Stored shared links render without a provider call; legacy stored payloads remain readable.
- [ ] Umami pageviews and the existing reading/Copy-for-AI events still fire; no question/reading text appears in event payloads.

## 3. Reading quality and factual fidelity

Review a small pre-approved synthetic corpus across all spreads and several languages. Check each reading for:

- [ ] Direct answer to the actual question (including conditional, behavioural and choice questions).
- [ ] Correct use of the 36 card cores; no forced irrelevant sense, invented card, person, cause or guaranteed outcome.
- [ ] Complete card sequence and correct positional language.
- [ ] Exact spread geometry, lines, houses and significator positions.
- [ ] Appropriate uncertainty without repetitive/generic disclaimers.
- [ ] Natural language consistent with the original question.
- [ ] No regression in follow-up resolution: original + active follow-up only.

Do not spot-check real users' private readings in logs; use a consented or synthetic sample.

## 4. Operational metrics (aggregate only)

Watch these without storing content:

- [ ] **Completion/error rate:** successful readings divided by attempts; provider failures, timeouts, 429s, malformed/truncated output and route exceptions.
- [ ] **Latency:** p50 and p95 request duration; alert if p95 rises sharply or timeouts increase.
- [ ] **Provider calls:** exactly one successful interpretation call per successful question-based reading; Daily Card and Classic analysis make zero calls.
- [ ] **Tokens and actual cost:** input tokens, cached input, uncached input, output tokens; actual provider cost per complete reading and per 10,000 readings; daily spend versus the approved budget.
- [ ] **Cache efficiency:** cached input share by model traffic; baseline observed 75.8% in a cold/partially warm run and 80.3% in a warm run. Investigate persistent drops, but do not trade reading quality for cache hits.
- [ ] **Language consistency:** synthetic probes per supported language; use human review of synthetic outputs, not stored user content.
- [ ] **Spread mix:** aggregate counts by spread ID (no question/card content) to detect unexpected usage or cost shifts.
- [ ] **Kill switch:** verify in a non-production environment that `INTERPRETATION_KILL_SWITCH=true` prevents provider calls and returns the retryable error. Do not test the switch with real user traffic.

## 5. Data-protection checks

- [ ] Application logs contain only operational metadata (stage, reason, failure category, model, status, finish reason, latency, spread ID/card count where already present); no question, answer, reading, card names or personal identifiers.
- [ ] Analytics events contain only spread ID/card count and existing event metadata; no question or reading text.
- [ ] No new prompt/response logging, tracing or analytics was enabled by deployment.
- [ ] `INTERPRETATION_KILL_SWITCH` and prior rollback commit `2c67886` remain documented and accessible to the owner.

## 6. Rollback triggers

Roll back if any of the following is observed and not immediately explained/fixed:

- [ ] Material card, position or house errors in synthetic sampling.
- [ ] Answer/Explanation language mismatches or truncated/incomplete outputs.
- [ ] Provider failure/timeouts materially above baseline or repeated 5xx/429s.
- [ ] Unexpected provider spend or provider-call count per reading.
- [ ] Private question/reading text appears in logs or analytics.

Emergency stop: set `INTERPRETATION_KILL_SWITCH=true` (or legacy aliases) and redeploy config; readings fail with an explicit retryable error. Full rollback: redeploy pre-migration commit `2c67886` or revert the final migration commit. No database migration is required.
