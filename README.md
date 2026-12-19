# Lenormand Intelligence

A Lenormand card reading web application built with Next.js 15.5 and TypeScript. The architecture has three clear responsibilities: DeepSeek Flash understands the user question, the native Lenormand engine interprets the cards, and the native NLG produces the final answer. DeepSeek never interprets cards or rewrites the reading. Readings without a question, daily cards and all fallback paths run entirely locally; there is no editorial rewrite layer.

## Features

- 36 Lenormand cards with traditional meanings and a 630-pair knowledge bank
- Single card, daily card, three-card and five-card lines, Petit Tableau and Grand Tableau
- One lightweight DeepSeek question-understanding call (English + multilingual input)
- Local NLP.js question understanding only as the fallback when DeepSeek is unavailable
- Context-sensitive card and combination semantics across life domains
- Whole-spread narrative planner and natural-language realisation
- Follow-up questions on the same cards and optional Copy for AI
- Learning modules and a refined dark editorial theme

## Tech Stack

- Next.js 15.5 (App Router, security-patched direct dependencies; React 18.3.1)
- TypeScript
- Tailwind CSS + shadcn/ui
- NLP.js (local, fixed model artefact), Zod, graphology, json-rules-engine

## Getting Started

### Prerequisites

- Node.js 18+

### Installation

```bash
npm install
```

No API keys are required for readings. When a server-side `DEEPSEEK_API_KEY` (or legacy `DEEPSEEK_API`) is configured, one lightweight question-understanding call converts any non-empty user question into validated structured English context; `QUESTION_UNDERSTANDING_KILL_SWITCH=true` disables provider calls immediately. Without a key, English questions fall back to the local NLP.js path and non-English questions receive a neutral native reading. Daily cards and blank questions never call a provider or NLP.js.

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
- `bun run scripts/train-nlu.ts` — retrain the fixed English NLU model after corpus changes
- `bun run scripts/reading-quality-review.ts` — regenerate reading corpus and quality report
- `bun run benchmark:architecture` — compare the simplified pipeline with the captured baseline on identical questions/cards for relevance, traditional correctness, narrative quality, latency and cost
- `bun x tsx scripts/benchmark-multilingual.ts` — live 10-language semantic-equivalence benchmark (requires `DEEPSEEK_API_KEY`)
- `bun run release-audit` — deterministic release checks for the mandatory regression, geometry, coverage, question-understanding configuration and exports

## Architecture

`lib/question-understanding-service.ts` owns the single server-only DeepSeek call and its cache/metrics/limits, sharing one schema and validation path with the browser client in `lib/interpretation/question-understanding.ts`. The native engine, knowledge bank, relation graph and NLG live under `lib/interpretation/` and never call a provider. `lib/nlu/` is kept exclusively as the lightweight local fallback when DeepSeek is unavailable. The editorial rewrite service, route, hook, brief/validator and benchmark were removed. See `docs/modernization/architecture-benchmark.md`, `docs/modernization/architecture-baseline.json`, `docs/modernization/multilingual-benchmark.json`, `docs/modernization/release-audit.json` and `docs/modernization/saas-readiness-gap-analysis.md` for measured comparisons, multilingual equivalence, release checks and the 2027 SaaS gap analysis. Production auth/billing/cloud-sync are not yet enabled; legal and commercial approvals are required before launch.

## License

MIT
