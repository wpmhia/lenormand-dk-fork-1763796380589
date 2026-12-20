# Production-readiness audit — Lenormand.dk

Date: 2026-12-19

## Verified architecture

`question (any language) → one DeepSeek Flash question-understanding call → shared validated
QuestionUnderstanding → native deterministic Lenormand engine → native English NLG → answer/reading`.

DeepSeek receives only the question (and optional original-question context for follow-ups), never cards,
spreads or readings, and never writes final prose. Empty questions and daily cards stay entirely native.
When DeepSeek is unavailable, disabled or returns invalid output, the route returns an explicit retryable
error and the UI offers a retry instead of a local fallback interpretation. The obsolete local NLP.js and
language-detection dependencies have been removed.

## Completed in this pass

- Removed editorial rewrite stack (route, hook, 10 `lib/editorial` modules, benchmark script) — 12
  production files / 2,192 lines removed; one 526-line server question-understanding service added.
- Removed external analytics/session-recording scripts, removed `unsafe-eval` from production CSP, added
  object/base/form/worker/manifest restrictions and COOP/permitted-cross-domain headers.
- Fixed document-only no-store handling in middleware; static assets/API cache policies are preserved.
- Added noindex metadata for `/history` and `/read/shared/[encoded]`; robots disallow both.
- Added rate limits/body limits/input validation to history, share-read and admin counter routes;
  hardened JSON-LD escaping.
- Updated privacy and terms to accurately disclose DeepSeek question processing, essential session
  cookie, local history, no default analytics and future paid-plan consent. Legal review remains required.
- Minimal safe dependency upgrade: Next 15.5.31, Zod 4.6.7, Sharp 0.35.6, PostCSS 8.5.35 (override);
  `npm audit --omit=dev` reports **0 vulnerabilities**. Dev-only transitive advisories remain (26 total:
  16 moderate, 7 high, 3 critical in build tooling) and are tracked in the gap analysis.
- Added multilingual semantic-equivalence fixture matrix (10 languages × 15 categories), live
  production-like response tests, failure-mode tests and production security tests.

## Verification

Unit/integration **607 passed**; `bun run tsc --noEmit` and `bun run test:typecheck` pass; lint pass
(pre-existing Tailwind class-order warnings); `bun run build` pass on Next.js 15.5.31; targeted Playwright
(9/9) pass; `npm audit --omit=dev` reports 0 vulnerabilities; `bun run release-audit` passes. A full local
Chromium+Mobile Chrome run hit the 3.8 GB sandbox's dev-server memory ceiling, not an assertion failure;
run it in CI or against a production server.

## Measurements (live provider, configured rates)

| Benchmark | Result |
| --- | --- |
| Architecture benchmark (8 cases) | 8 calls vs 10 editorial-enabled; latency 1,147 ms vs 2,053 ms (−44%); relevance 0.875 vs 0.50/0.688; traditional correctness 1.0; narrative pass 1.0 vs 0.50; cost $0.8678/10,000 readings vs $0.8487 editorial-enabled (roughly neutral; still under €1 target at configured rates) |
| Multilingual live benchmark (50 cases, 10 languages × 5 categories) | 50/50 provider success; 98% semantic match; 98% English-equivalence; 1,122 ms avg provider latency; 49,251 input + 8,396 output tokens; $0.8284/10,000 requests at configured rates |
| Zero-cost paths | Daily card, empty questions, card browsing, learning, native engine/NLG, PDF/export, saved-reading view make zero provider calls |

## Remaining blockers before commercial SaaS launch

1. Legal/owner approval: controller identity/contact verification, DeepSeek DPA and international-transfer
   safeguards, consent/cookie review, consumer/VAT terms, artwork/font licences. Public copy is accurate
   to code but is not legal counsel sign-off.
2. P1 auth/cloud sync/billing stack is not implemented or enabled: Better Auth + Drizzle/PostgreSQL and
   Stripe Checkout/Portal/webhooks behind approval-gated flags; no existing access changed or paywall added.
3. Production Redis/KV, deployment health, monitoring/alerting and live-domain smoke remain to configure.
4. Dev/build transitive dependency advisories remain to clear for full supply-chain sign-off.
5. React remains 18.3.1 (latest 18 line; supported by Next 15 peer range). React 19 migration is optional
   and not required for this security patch path.

Details, priorities and acceptance criteria: `docs/modernization/saas-readiness-gap-analysis.md`.
