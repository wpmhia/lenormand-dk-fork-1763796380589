# Lenormand Intelligence

A Lenormand card reading web application built with Next.js 14 and TypeScript. Readings are generated locally in the browser from a deterministic interpretation engine: no account, no external dependency for normal functionality and no inference cost. An optional, feature-flagged DeepSeek Flash editorial layer can polish clarity and narrative flow on the server; it never replaces the native reading and falls back immediately if unavailable or if validation fails.

## Features

- 36 Lenormand cards with traditional meanings and a 630-pair knowledge bank
- Single card, daily card, three-card and five-card lines, Petit Tableau and Grand Tableau
- Locally trained English NLP.js question understanding (life domain + intent)
- Context-sensitive card and combination semantics across life domains
- Whole-spread narrative planner and natural-language realisation
- Follow-up questions on the same cards and optional Copy for AI
- Learning modules and a refined dark editorial theme

## Tech Stack

- Next.js 14 (App Router)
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

No API keys or model-provider environment variables are required for interpretation. The optional editorial layer stays disabled unless `EDITORIAL_AI_ENABLED=true` and a server-side `DEEPSEEK_API` key are set; `EDITORIAL_AI_KILL_SWITCH=true` disables it immediately.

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
- `npm run editorial-review` — editorial heuristics over the knowledge bank and representative readings
- `bun run benchmark:editorial` — measure compact editorial input tokens and estimated cost; set `BENCHMARK_LIVE=1` with a configured key for live usage
- `bun run release-audit` — deterministic release checks for the mandatory regression, geometry, coverage, editorial budgets and exports

## Architecture

Question understanding, contextual card/combination semantics, whole-spread synthesis and narrative realisation live under `lib/nlu/` and `lib/interpretation/`. The trained model is stored in `lib/nlu/model.json` and loaded lazily. Interpretation is deterministic, offline and free of external inference services. The optional editorial layer lives in `lib/editorial/` behind `app/api/readings/editorial`; it sends a compact 640–770 token brief, caps output at 180 tokens, caches identical requests, records usage/latency/failures/cost, validates every rewrite against the source evidence and never runs for navigation, animations or technical details. See `docs/lenormand-methodology.md`, `docs/interpretation/`, and `docs/modernization/release-audit.md` for the methodology, editorial comparisons, quality report and release audit.

## License

MIT
