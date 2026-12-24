# Lenormand Intelligence

A Lenormand card reading web application built with Next.js 15.5 and TypeScript. Native code supplies only the original question, drawn cards and exact spread facts, source-compared card cores, and the applicable method/geometry. For a question-based reading, one DeepSeek Flash call understands the question, interprets the spread and writes the Answer and Reading in the original question language. There is no second provider call, repair call, question-understanding cache or fallback interpretation engine.

Daily Card readings use local editorial content and call no provider. If the provider is unavailable, disabled or returns incomplete output, the UI shows a retryable error.

## Features

- 36 source-compared Lenormand card cores and exact spread geometry
- Single card, daily card, 3- and 5-card lines, Petit Tableau and Grand Tableau
- One DeepSeek interpretation call per question-based reading
- Answer and Reading in the user's original language
- Exact Grand Tableau houses, significators and grid facts
- Local history, shared readings, follow-ups and Copy for AI
- Learn modules, cards, flashcards, practice readings and the contextual pair reference bank
- Self-hosted Umami analytics and existing event tracking

## Tech Stack

- Next.js 15.5 (App Router), React 18.3.1, TypeScript
- Tailwind CSS + shadcn/ui
- Zod, react-markdown, Upstash Redis + Ratelimit, sharp

## Getting Started

### Prerequisites

- Node.js 18.18+ (or Bun)

### Installation

```bash
bun install
```

Copy `.env.example` to `.env` and set `DEEPSEEK_API_KEY` (legacy alias `DEEPSEEK_API` is supported). `INTERPRETATION_KILL_SWITCH=true` disables provider calls immediately and makes question-based readings return a retryable error. `QUESTION_UNDERSTANDING_KILL_SWITCH=true` and `DEEPSEEK_QUESTION_KILL_SWITCH=true` remain honoured as migration-safe disable aliases.

### Development

```bash
bun run dev
```

Open http://localhost:4000

## Scripts

- `bun run dev` — start the dev server
- `bun run build` — production build
- `bun run lint` — ESLint
- `bun run test -- --run` — unit and integration tests
- `bun run test:typecheck` / `bun run tsc --noEmit` — TypeScript checks
- `bun run test:e2e:smoke` — focused Chromium smoke run
- `bun run smoke:interpretation` — live one-call deployment smoke test
- `bun run smoke:deployment` — alias for the deployment smoke test

## Architecture

- `app/api/readings/interpretation/route.ts`: the single server route; validates request shape and maps failures to retryable errors.
- `lib/interpretation/service.ts`: performs exactly one provider call per successful reading; no repair or fallback call.
- `lib/interpretation/prompt.ts`: stable instructions, 36 card cores, and compact per-spread facts (positions, grid lines, houses, significators).
- `lib/interpretation/config.ts`: provider/model/pricing/timeout configuration and kill switch.
- `lib/interpretation/client.ts` + `hooks/useReading.ts`: browser client and reading/follow-up state.
- `lib/interpretation/structured-facts.ts`: deterministic native geometry only.
- `lib/interpretation/relation-graph.ts`, `knowledge/bank.ts`, `knowledge/houses.ts`, `pairs/*`: educational reference material for Learn; not inputs to production generation.
- `lib/copy-for-ai.ts`: local self-contained clipboard context; makes no network request.

See `docs/interpretation/architecture-decisions.md` for the current decisions, `docs/interpretation/quality-report.md` for validation evidence, and `experiments/shadow/migration-report.md` for the migration record.

## License

MIT
