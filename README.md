# Lenormand Intelligence

A Lenormand card reading web application built with Next.js 14 and TypeScript. Readings are generated locally in the browser: no external language model, no API key and no per-reading inference cost.

## Features

- 36 Lenormand cards with traditional meanings and a 630-pair knowledge bank
- Single card, daily card, three-card and five-card lines, Petit Tableau and Grand Tableau
- Locally trained English NLP.js question understanding (life domain + intent)
- Context-sensitive card and combination semantics across life domains
- Whole-spread narrative planner and natural-language realisation
- Follow-up questions on the same cards and optional Copy for AI
- Learning modules and responsive light/dark themes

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

No API keys or model-provider environment variables are required for interpretation.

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

## Architecture

Question understanding, contextual card/combination semantics, whole-spread synthesis and narrative realisation live under `lib/nlu/` and `lib/interpretation/`. The trained model is stored in `lib/nlu/model.json` and loaded lazily. Runtime execution is deterministic, offline and free of external inference services. See `docs/lenormand-methodology.md` and `docs/interpretation/` for the methodology, editorial comparisons and quality report.

## License

MIT
