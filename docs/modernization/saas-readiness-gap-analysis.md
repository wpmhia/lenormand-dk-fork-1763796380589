# Lenormand.dk — 2027 SaaS production-readiness gap analysis

Date: 2026-12-19. Evidence source: inspected repository at `lenormand.dk` fork, production build, unit/E2E
runs and live DeepSeek measurements. Documentation and README claims were treated as unverified until
checked against code.

## Verified architecture

```
User question (any language)
  → POST /api/readings/question-understanding
  → lib/question-understanding-service.ts (one DeepSeek Flash call, cache, metrics, timeout)
  → lib/interpretation/question-understanding.ts (shared schema + one validator)
  → lib/interpretation/engine.ts + structured facts/relations/knowledge bank (native deterministic)
  → lib/interpretation/contextual-narrative.ts (native NLG)
  → English answer + reading + exports

Empty question / daily-card preset → native only (no DeepSeek)
DeepSeek unavailable → explicit retryable error in the UI (no fallback interpretation)
```

DeepSeek never receives cards, spread geometry or native readings and never writes prose. Editorial AI
rewriting was removed (12 production files, 2,192 lines; one 526-line service module added).

## Findings by priority

### P0 — launch blockers

**P0-1 Privacy notice and terms contradicted the implementation** — FIXED
- Files: `app/privacy/page.tsx`, `app/terms/page.tsx`, `app/layout.tsx`.
- Current: privacy said questions were never sent to AI, claimed no cookies despite the
  `reading_session` cookie, and cited Umami; terms restricted use to non-commercial only and omitted
  future paid-plan rules.
- Deficiency: inaccurate GDPR/privacy disclosure, conflicting commercial terms, misleading analytics copy.
- Fix: accurate disclosure of DeepSeek question processing, cards/readings remaining local, essential
  session cookie, hashed/transient security metadata, no analytics loaded by default, future paid-plan
  consent terms, commercial-use terms.
- Acceptance/tests: `lib/__tests__/production-security.test.ts` asserts accurate disclosure wording,
  no false no-cookie/no-AI claims, paid-plan consent language.
- Remaining: legal entity, contact addresses (`privacy@`, `support@`), DPA, international transfer
  mechanism, consumer/VAT/refund terms and artwork/font licences must be confirmed by the owner and
  qualified counsel before launch. This is flagged, not claimed as legal compliance.

**P0-2 Self-hosted analytics/recorder must be privacy-preserving** — RESTORED WITH CONTROLS
- Files: `app/layout.tsx`, `lib/analytics.ts`, `next.config.js` and sensitive reading components.
- Current: the original self-hosted Umami tracker (`/script.js`) and recorder (`/recorder.js`) are
  restored on the existing website id (`725954cf-c348-4e03-9516-bf3afd9dbaef`) and CSP allows only
  that origin in `script-src`/`connect-src`; production still has no `unsafe-eval`.
- Privacy controls: inline privacy bootstrap strips query/hash from analytics and recorder URLs,
  suppresses tracker/recorder on shared-reading payload routes, skips DNT browsers, and sensitive
  questions/inputs/reading regions use `rr-mask`/`rr-block`; historical analytics data/id unchanged.
- Acceptance/tests: `production-security.test.ts` verifies layout tags, website id, CSP, bootstrap
  and masking regression guards; production analytics/recorder verification covers pageviews, SPA
  navigation, custom events, recorder payloads and shared-route exclusion.

**P0-3 Private and shared reading routes indexable** — FIXED
- Files: `app/history/layout.tsx`, `app/read/shared/[encoded]/layout.tsx`, `app/robots.ts`.
- Fix: `robots: { index: false, follow: false }` for history and shared-reading routes; robots disallow
  `/history` and `/read/shared/`.
- Acceptance/tests: `production-security.test.ts`.

**P0-4 Cache header leakage to static assets** — FIXED
- File: `middleware.ts`.
- Deficiency: no-store headers were applied to all non-API paths including images/static assets.
- Fix: only HTML document paths receive no-store; API and static asset caching remain under their own
  config. Essential `reading_session` cookie remains httpOnly/SameSite=Lax/secure in production.
- Acceptance/tests: `production-security.test.ts` invokes middleware for document, image, API, shared route.

**P0-5 API input/rate-limit gaps** — FIXED
- Files: `app/api/readings/history/route.ts`, `app/api/readings/count/set/route.ts`,
  `app/api/readings/share/route.ts`, `lib/sanitize.ts`.
- Current: history GET/POST/DELETE had no rate limit, delete ID unvalidated, stale header error text;
  admin counter endpoint parsed unbounded JSON with permissive `parseInt`; share GET had no rate limit;
  JSON-LD escaped tags but not `&`/line separators.
- Fix: per-IP rate limits on history read/write, share read, admin set; body-size limit on admin set;
  integer-safe count validation; delete ID validation; accurate cookie error; correct no-store; JSON-LD
  escapes `&`, U+2028/U+2029.
- Acceptance/tests: `production-security.test.ts`, existing share/redirect regression tests.

**P0-6 Production dependency vulnerabilities** — FIXED
- Files: `package.json`, `bun.lock`, `next.config.js`, `app/read/shared/[encoded]/page.tsx`.
- Current: Next 14.2.31 (critical audit advisories), zod 4.4.3 (<4.6.6 high), sharp 0.34.5 (high),
  transitive PostCSS 8.4.31 under Next (high), direct postcss 8.5.6.
- Fix: smallest supported patch path: Next `15.5.31`, zod `4.6.7`, sharp `0.35.6`, postcss `8.5.35`
  (override to replace Next's bundled transitive copy); `eslint-config-next` updated to match; build-only
  Tailwind packages moved to devDependencies; Next 15 async `params` adapted (client shared view moved
  behind an async server wrapper). Production `npm audit --omit=dev` now reports **0 vulnerabilities**.
- Acceptance/tests: build passes on Next 15; unit/E2E suites pass; `npm audit --omit=dev` zero.
- Note: the full audit including dev tooling still reports 26 transitive advisories (16 moderate, 7 high,
  3 critical) in build/dev dependencies (eslint/tailwind/vitest transitive trees). They are not shipped in
  standalone runtime but should be upgraded before CI supply-chain sign-off.

**P0-7 Legal/commercial approvals and production operations** — OPEN (owner/legal action)
- No confirmed legal entity/controller identity, signed DeepSeek DPA/international transfer basis,
  cookie/consent review, VAT/consumer-withdrawal terms or artwork/font commercial licences.
- Production deployment, domain/DNS/TLS, Redis/rate-limit configuration, provider billing rates and
  monitoring/alerting are not verified in this environment.
- Acceptance: owner legal sign-off, production Redis/URLs/key rotation, deployment smoke against the live
  domain before claiming launch readiness.

### P1 — commercial readiness (prepared as architecture only; not activated without approval)

- Authentication/accounts: no user table, auth provider, session or account UI exists. Recommended
  established stack: Better Auth + Drizzle + PostgreSQL/Neon (via existing skills), with email/password or
  passwordless as approved; account deletion/export endpoints; private cloud history and journal scoped
  server-side per user. Current anonymous local history must stay available and no existing access is
  gated before approval.
- Billing: no Stripe integration, products, checkout, customer portal, webhook or subscription state exists.
  Provider chosen for international EUR pricing is Stripe Checkout + Customer Portal + signed idempotent
  webhooks. Do not activate live keys/resources until approved.
- Freemium: proposed configurable plans Free (daily card, basic readings, encyclopedia, learning, limited
  advanced) and Premium (advanced spreads/Grand Tableau, extended follow-up, journal, cloud history,
  advanced exports) at €7.99/month and €69.99/year; pricing/limits remain configurable and **no paywall is
  enforced** in this pass.
- Entitlement enforcement: server-side on every paid route/page/file when billing is approved, checked
  against authoritative subscription state; never trust client plan flags; cancellation/expiration
  handling; free access preserved until launch approval.
- Cost controls: question-understanding auto-enabled with key; single call per non-empty question; cache
  and kill switch; target ≤€1/10,000 questions measured at $0.83–$0.87 per 10,000 with configured rates
  (accounting/invoice verification still required).
- Observability: existing structured logs omit question/reading content; add lightweight error/fallback/
  latency/health monitoring with private-data redaction and alerting after deployment approval.
- SEO/UX/accessibility: canonical domain metadata, sitemap, robots and noindex for private pages are in
  place; card combination/learning SEO expansion, Core Web Vitals measurement and a mobile-first
  accessibility audit remain planned (P2 execution once approved).

### P2 — product improvements

- Add card-combination and spread landing pages with source-reviewed content (no programmatic thin pages).
- Improve contrast/focus/mobile spread controls via formal accessibility audit; measure Core Web Vitals.
- Add provider-level latency percentiles, fallback-rate dashboards and cache hit-rate alerts.
- Expand multilingual benchmark to all 15 categories live (unit fixture matrix already covers 10×15).

### P3 — optional future enhancements

- Personalized journal prompts, rich export formats, additional language output (intentionally not added).
- Account-level data portability archive and optional scheduled reading digests.

## Measured operational cost (live provider, configured rates)

- Architecture benchmark: 8 cases, 8 provider calls (vs 10 editorial-enabled), average latency 1,147 ms
  (vs 2,053 ms), cost **$0.8678 / 10,000 readings** at configured $0.05/$0.20 per-million rates; old
  editorial-enabled was $0.8487 / 10,000. Calls −20%, latency −44%, relevance 0.875 vs 0.50/0.688,
  traditional correctness 1.0/1.0, narrative pass 1.0/0.50; cost is roughly neutral (+2.2%) because the
  clarification prompt improved multilingual consistency.
- Multilingual live benchmark: 50 cases across 10 languages × 5 categories; 50/50 provider success,
  98% semantic match, 98% English-equivalence, 1,122 ms average provider latency, 49,251 input + 8,396
  output tokens, **$0.8284 / 10,000 requests** at configured rates (below the approximately €1 target
  when interpreted at configured USD rates; not a verified provider invoice).
- Daily cards, blank questions, navigation, encyclopedia, learning, PDF/export and viewing saved readings
  make zero provider calls.

## Verification status

- Unit/integration: `bun run test -- --run` → **607 passed** across 56 files.
- Typecheck: `bun run tsc --noEmit` and `bun run test:typecheck` → **pass**.
- Lint: `bun run lint` → pass (pre-existing Tailwind class-order warnings only).
- Build: `bun run build` → pass on Next.js 15.5.31.
- Playwright: updated multilingual, semantic-guidance, reading-actions, classic-analysis shared-link and
  smoke specs → **9/9 passed** on the local sandbox. A full two-project local run exhausted the 3.8 GB
  sandbox's memory in `next dev`; run the full suite in CI (7 GB runner) or against a production server.
- Production dependency audit: `npm audit --omit=dev` → **0 vulnerabilities**; full audit including
  build/dev tooling still shows 26 transitive advisories (see P0-6).
- Release audit: `bun run release-audit` → pass, including multilingual live benchmark, privacy/security,
  noindex, export synchronization and architecture checks.

## SaaS readiness assessment

**Not yet commercially production-ready for paid accounts/subscriptions.** Core anonymous reading product
is technically strong and low-cost, and the verified architecture is simplified, secure-by-default where
implemented, and measured. Remaining launch blockers are P0 legal/operational approvals and the P1
auth/billing/cloud-sync stack, which must be enabled only after owner approval and credentials/resources
provisioning. Do not represent this as a live paid SaaS until those are completed and re-tested.

## Commercial launch checklist

1. Owner/legal: entity, policies, DPA, international transfers, UK/EU consumer/VAT, artwork/font licences.
2. Provision production database/auth/Stripe in test mode first; implement P1 behind flags, IDempotent
   webhooks, server-side entitlements, account deletion/export, cancellation/expiration tests.
3. Configure production Redis, long-lived secrets, key rotation, kill switch, budget alerts, uptime/error
   monitoring with private-content redaction.
4. Upgrade dev/build transitive dependencies and green full dependency audit in CI; keep production audit 0.
5. Run full unit + typecheck + lint + build + Chromium/Mobile E2E + live provider smoke against staging.
6. Confirm canonical domain, DNS/TLS, sitemap/robots, noindex private pages, consent/analytics choice.
7. Approve pricing and enforce entitlements only after grandfathering existing users.
