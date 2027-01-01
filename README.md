# Lenormand Intelligence

A Lenormand card reading web application built with Next.js 15.5 and TypeScript. The interface, DeepSeek Answer and deterministic NLG Reading are English-only. The original question may be written in any language and is preserved in history/Copy for AI. One concise DeepSeek Flash call understands the question and returns an English Answer; native deterministic NLG builds the English Reading from spread geometry, card cores, significators and houses. There is no second provider call, language detection, translation, repair call, question-understanding cache or fallback engine.

Daily Card readings use local editorial content and call no provider. If the provider is unavailable, disabled or returns incomplete output, the UI shows a retryable error.

## Features

- 36 source-compared Lenormand card cores and exact spread geometry
- Single card, daily card, 3- and 5-card lines, Petit Tableau and Grand Tableau
- One concise DeepSeek English Answer call per question-based reading
- English DeepSeek Answer + deterministic English NLG Reading
- Exact Grand Tableau houses, significators and grid facts
- Local history, shared readings, follow-ups and Copy for AI
- Public MCP server at `/api/mcp` exposing the same native interpretation engine to external AI assistants
- MCP landing page at `/mcp`, official Registry manifest in `server.json`
- Learn modules, cards, flashcards, practice readings and the contextual pair reference bank
- Self-hosted Umami analytics and existing event tracking

## Tech Stack

- Next.js 15.5 (App Router), React 18.3.1, TypeScript
- Official Model Context Protocol TypeScript SDK (Streamable HTTP, stateless)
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
- `bun run eval:semantic` — live semantic regression run on the audited Grand Tableau fixture

## Architecture

- `app/api/readings/interpretation/route.ts`: the single server route; validates request shape and maps failures to retryable errors.
- `app/api/mcp/route.ts` + `lib/mcp/*`: stateless Streamable HTTP MCP endpoint and four thin tools over the existing native engine. No DeepSeek or other paid LLM call is made on this path.
- `lib/interpretation/service.ts`: one provider call for the concise English Answer, then local deterministic Reading generation; no repair/fallback call.
- `lib/interpretation/context.ts`: evidence context with exact positions, named valid adjacencies, distinct houses and combination notes for every valid adjacency (context version `lenormand.context.v7`).
- `lib/interpretation/principles.ts`: shared interpretation standard for Answer, follow-ups and Copy for AI.
- `lib/interpretation/prompt.ts`: proportionate English Answer prompt (prompt version `lenormand.hybrid.v2`).
- `lib/interpretation/nlg.ts`: deterministic English NLG Reading from native facts and traditional knowledge.
- `lib/interpretation/config.ts`: provider/model/pricing/timeout configuration and kill switch.
- `lib/interpretation/client.ts` + `hooks/useReading.ts`: browser client and reading/follow-up state.
- `lib/interpretation/structured-facts.ts`: deterministic native geometry only.
- `lib/interpretation/knowledge/bank.ts`, `knowledge/houses.ts`, `knowledge/pairs/*`: application-authored contextual evidence used by prompts and Learn; `relation-graph.ts` remains study support.
- `experiments/semantic-regression/`: deterministic fixture, live framing runner and recorded audit report.
- `lib/copy-for-ai.ts`: local self-contained clipboard context; makes no network request.
- `app/mcp/page.tsx`: public MCP landing page and generated tool reference.

See `docs/interpretation/architecture-decisions.md` for the current decisions, `docs/interpretation/quality-report.md` for validation evidence, and `experiments/shadow/migration-report.md` for the migration record.

## License

MIT
