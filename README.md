# Lenormand Intelligence

A Lenormand card reading web application built with Next.js 15.5 and TypeScript. The architecture has three clear responsibilities: DeepSeek Flash is the sole question-understanding layer, the native Lenormand engine interprets the cards, and the native NLG produces the final answer. DeepSeek never interprets cards or rewrites the reading. Blank questions and daily cards stay entirely native; provider failures surface as an explicit retryable error. There is no editorial rewrite layer and no local NLP fallback.

## Features

- 36 Lenormand cards with traditional meanings and a 630-pair knowledge bank
- Single card, daily card, three-card and five-card lines, Petit Tableau and Grand Tableau
- One lightweight DeepSeek question-understanding call (English + multilingual input)
- Blank questions and daily cards stay native with no provider call; provider failure is retryable
- Context-sensitive card and combination semantics across life domains
- Whole-spread narrative planner and natural-language realisation
- Follow-up questions on the same cards and optional Copy for AI
- Learning modules and a refined dark editorial theme

## Tech Stack

- Next.js 15.5 (App Router, security-patched direct dependencies; React 18.3.1)
- TypeScript
- Tailwind CSS + shadcn/ui (Radix UI, class-variance-authority, tailwind-merge)
- Zod, react-markdown + remark-gfm, Upstash Redis + Ratelimit, sharp

## Getting Started

### Prerequisites

- Node.js 18.18+ (or Bun)

### Installation

```bash
bun install
```

When a server-side `DEEPSEEK_API_KEY` (or legacy `DEEPSEEK_API`) is configured, one lightweight question-understanding call converts any non-empty user question into validated structured English context; `QUESTION_UNDERSTANDING_KILL_SWITCH=true` disables provider calls immediately. Without a key or when the provider fails, the reading request shows a retryable error instead of a fallback interpretation. Daily cards and blank questions stay native and never call a provider.

### Development

```bash
npm run dev
```

Open http://localhost:4000

## Scripts

- `npm run dev` — start the dev server
- `npm run build` — production build
- `npm run lint` — ESLint
- `npm run test -- --run` — unit and integration tests
- `npm run test:typecheck` — test TypeScript check
- `bun run scripts/reading-quality-review.ts` — regenerate reading corpus and quality report
- `bun run benchmark:architecture` — compare the simplified pipeline with the captured baseline on identical questions/cards for relevance, traditional correctness, narrative quality, latency and cost
- `bun x tsx scripts/benchmark-multilingual.ts` — live 10-language semantic-equivalence benchmark (requires `DEEPSEEK_API_KEY`)
- `bun run release-audit` — deterministic release checks for the mandatory regression, geometry, coverage, question-understanding configuration and exports

## Architecture

`lib/question-understanding-service.ts` owns the single server-only DeepSeek call and its cache/metrics/limits, sharing one schema and validation path with the browser client in `lib/interpretation/question-understanding.ts`. The validated understanding is the only semantic question analysis used for real questions and is mapped directly into the native analysis without local semantic repair or reconstruction; the browser hook reuses it when cards, significator or manual focus change. DeepSeek formulates only the short Answer from the native plan, while the extended explanation remains native deterministic. The native engine, knowledge bank, relation graph and NLG live under `lib/interpretation/` and never call a provider. The editorial rewrite service, route, hook, brief/validator and benchmark have been removed, along with the obsolete local NLP.js and language-detection packages. See `docs/interpretation/architecture-decisions.md`, `docs/interpretation/quality-report.md`, `docs/modernization/architecture-benchmark.md`, `docs/modernization/architecture-baseline.json`, `docs/modernization/multilingual-benchmark.json`, `docs/modernization/release-audit.json` and `docs/modernization/saas-readiness-gap-analysis.md` for architecture, measured comparisons, multilingual equivalence, release checks and the 2027 SaaS gap analysis. Production auth/billing/cloud-sync are not yet enabled; legal and commercial approvals are required before launch.

## License

MIT
