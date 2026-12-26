# Deployment readiness report — candidate D

Status: **ready for explicit deployment approval; not deployed, pushed or merged.** Final local commit prepared on `refactor/single-interpretation-engine` after this report is written.

## Independent review outcome

An independent read-only review of the migration diff and review packet was completed. Its substantive findings were addressed:

- Learn Combination Explorer no longer promises directed/reversed native-engine readings; it is clearly an **unordered contextual reference** explorer. Learn landing/card-combination/practice copy and metadata were aligned.
- Reading card-detail adjacent references now use the retained original-contextual pair bank and label it as such; they are not empty canonical-only lookups and are not generation inputs.
- E2E specs were migrated from deleted question-understanding/narrative routes to the single interpretation route, with new coverage for follow-up, stored shared links, provider failure, malformed output, Copy for AI, animations and mobile viewport.
- Obsolete primary docs were rewritten (`README.md`, architecture decisions, methodology, quality/provenance docs); older audits are marked historical.
- Timeout range aligned to the route budget; shared readings no longer expose a dead follow-up form.
- Review packet now includes the exact facts supplied to the model and a manual (not automated) checklist; report arithmetic and language-test wording were corrected.
- Dead code/config cleanup: unused `jsonObjectMode`, unused structured-fact fields, unused constants, nonexistent test include, `ts-pattern` and `fast-check` dependencies removed. Lockfiles updated.
- Prompt v7 clarifies orthogonal versus diagonal adjacency after review identified ambiguous “beside” wording on a 3×3 diagonal.
- Copy for AI now uses `modelReading` and context version `lenormand.context.v5`, states the one-call method, and contains no native-engine or question-understanding terminology.
- The reviewed migration commit `67ac29d` was verified; this follow-up commit only updates Copy-for-AI wording/version and review artifacts.

## Requirements check

| Requirement | Result |
| --- | --- |
| Production prompt preserves traditional Lenormand | 36 source-compared card cores + 36 house identities; no authored pair prose in generation. Prompt tests and manual packet review. |
| Exact geometry, positions, houses, significators | Native facts + prompt v7; all four final regression outputs checked manually; GT house/significator tests. |
| Direct answers to actual question | Conditional/behavioural/follow-up cases covered by live validation and E2E follow-up test; final regression packet direct. |
| Answer and Reading in original language | Prompt instruction + multilingual live validation (10 languages; script checks for ja/ko/ar; textual review for others). |
| Pair-note removal did not reduce fidelity | Pair bank remains available for Learn/reference but is not sent to generation. D blind comparison and final regression packet retain card/tradition fidelity; no pair-bank dependence. |
| Complete user journey | Chromium smoke 6/6 and targeted reading journey 22/22 across verification runs; mobile homepage and preparation cases pass individually. Copy/PDF, history, saved/shared reading, follow-up, Copy for AI, draw animations and reduced motion covered. |
| Umami/self-hosted analytics | Existing script/website ID `725954cf-c348-4e03-9516-bf3afd9dbaef`, data attributes and analytics events unchanged; production-security tests pass. |
| Dead code/dependencies/env | Removed obsolete modules/routes/deps/config/docs; Learn reference content and all 630 pair entries retained. |
| Kill switch/rollback | `INTERPRETATION_KILL_SWITCH=true` returns explicit retryable error with no provider call (route test); legacy alias honoured. Rollback target is pre-migration commit `2c67886` or revert the final migration commit; no DB migration; old history/shared payloads tested. |

E2E harness note: a clean Chromium smoke run passed 6/6 and all 22 targeted Chromium reading-journey cases passed across the verification runs. Mobile Chrome homepage and preparation cases pass individually. Repeated reruns late in the session intermittently lost the dev-server/Chromium process (`ERR_EMPTY_RESPONSE` / zygote close) without an application exception; this appears to be local harness/resource instability and is recorded rather than hidden. The production build and all unit/integration checks remain clean.

## Final verification

- `bun run test -- --run`: **386 tests / 60 files passed**
- `bun run test:typecheck`: passed
- `bun run tsc --noEmit`: passed
- `bun run lint`: passed with pre-existing Tailwind class-order warnings only
- `bun run build`: passed
- `bun run test:e2e:smoke`: **6/6 passed**
- Targeted Chromium reading journey: **22/22 cases passed across verification runs**
- Mobile Chrome viewport homepage and preparation cases: passed individually
- Live production validation (`prompt v7`): **41/41 completed**, 10 multilingual cases, one follow-up; no truncation/missing Explanation
- Final live cost (warm): overall `$1.0981`/10k off-peak, `$2.1961`/10k peak; 30-case corpus `$1.0403`/10k off-peak; multilingual `$1.2655`; follow-up `$1.1557`. Cold/partially warm overall `$1.1596` off-peak. Per explicit instruction, no further token optimization was pursued at the expense of reading/geometry quality.

Post-deployment checklist (privacy-safe, synthetic/aggregate only): `post-deployment-checklist.md`.

## Grand Tableau depth and accuracy revision (prompt v13)

After the real-world GT report, the prompt was tightened without adding calls or validators:

- House facts now distinguish `definition` (house-defining card) from `occupant` (card in the house), with an explicit no-inversion/no-inference rule.
- Proposed actions/conditions are evaluated separately from desired outcomes.
- Supporting, challenging and contradictory evidence must be integrated; mixed evidence permits only a mixed/conditional categorical answer when evidence clearly dominates.
- GT depth is now 900 requested words / 3,200 max output tokens. The Reading must cover the full 36-card tableau, both significators, all four rows, all nine columns, relevant diagonals, meaningful house interactions, both sides of the evidence and an integrated synthesis; every card must be named and integrated.
- The output contract is `Answer:` + `Reading:`; the old `Explanation:` label was removed.

Live warm GT validation (5 synthetic/test cases, including the Dutch real-world known-position fixture and DE/ES variants): **5/5 complete**, **36/36 cards named in every case**, no truncation; average 850 words / 1,307 output tokens. GT-only cost increased from the v7 baseline `$1.1492`/10k off-peak (`$2.2985` peak) to `$8.1212`/10k off-peak (`$16.2425` peak). Output-only additional cost is about `$6.96`/10k GT off-peak and `$13.92`/10k peak. This is intentionally isolated to GT. Details: `experiments/shadow/gt-depth-report.md` and `gt-depth-validation-warm.json`.

## Deployment gate

Await explicit approval. On approval, deploy the prepared local commit to a preview/staging target first, run `bun run smoke:interpretation` against it, then promote to production only after confirming the smoke result. Emergency stop is `INTERPRETATION_KILL_SWITCH=true`; full rollback is `2c67886` or a Git revert. No deploy, push or merge is performed by this task.
