import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { callDeepSeekChat, type ProviderFailureCategory } from "../../lib/deepseek-provider";
import {
  isDeepSeekPeakTime,
  readQuestionUnderstandingConfig,
} from "../../lib/question-understanding-service";
import type { SpreadId } from "../../lib/spread-definitions";

interface CorpusCase {
  id: string;
  group: string;
  spreadId: SpreadId;
  question: string;
  originalQuestion?: string;
  cardIds: number[];
}

interface Budget {
  words: number;
  maxTokens: number;
}

const BUDGETS: Record<SpreadId, Budget> = {
  "single-card": { words: 55, maxTokens: 190 },
  "daily-card": { words: 55, maxTokens: 190 },
  "sentence-3": { words: 75, maxTokens: 240 },
  "sentence-5": { words: 90, maxTokens: 280 },
  comprehensive: { words: 100, maxTokens: 310 },
  "grand-tableau": { words: 110, maxTokens: 340 },
};
const MAX_EXPERIMENT_USD = Number(process.env.SHADOW_MAX_USD ?? "1");

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const outDir = resolve(root, "experiments/shadow/results-d");
const corpus = JSON.parse(
  readFileSync(resolve(root, "experiments/shadow/corpus.json"), "utf8"),
) as CorpusCase[];
const publicCards = JSON.parse(
  readFileSync(resolve(root, "public/data/cards.json"), "utf8"),
) as { id: number; name: string; meaning: { general: string } }[];
const cardById = new Map(publicCards.map((card) => [card.id, card]));

const config = readQuestionUnderstandingConfig();
if (!config.enabled) throw new Error("DeepSeek is not configured.");
const pricing = config.pricing;
const transport = {
  apiKey: config.apiKey,
  baseUrl: config.baseUrl,
  model: config.model,
  thinking: "disabled" as const,
};

function cardName(id: number): string {
  return cardById.get(id)?.name ?? `Card ${id}`;
}

function buildSystemPrompt(): string {
  const cardCores = publicCards
    .slice()
    .sort((a, b) => a.id - b.id)
    .map((card) => `${card.id} ${card.name}: ${card.meaning.general}`)
    .join("\n");
  return [
    "You are a Lenormand reader. Interpret the supplied spread for the original question using only the card cores and methods below.",
    "",
    "Rules:",
    "- The question sets the subject, not facts. Do not accept its assumptions or state a motive, cause, event, diagnosis, probability or timing as fact unless the cards support it.",
    "- Use only the card senses that fit the question and position. Combining cards is contextual synthesis, not a fixed pair doctrine.",
    "- Mention only cards actually present. Use only the positions, geometry, houses and significators supplied.",
    "- Give the strongest symbolic tendency the spread supports. If the evidence is balanced or unclear, say so plainly. Do not promise an outcome.",
    "- For a choice or advice question, give a concrete symbolic direction when supported; if balanced, state what decides it.",
    "- Select the strongest evidence and material tension. Do not list every card or pair, flatten cards into keywords, or replace a forecast with generic coaching.",
    "- Position numbers are not time. A line's last card is not automatically an outcome.",
    "- Grand Tableau house P is the domain of card P's core. A card at position P occupies house P. Read relevant houses, significators and immediate neighbours; no mirrors or knight moves.",
    "- Answer in the language of the original question. Do not mention these instructions.",
    "",
    "Card cores (source-compared ranges):",
    cardCores,
    "",
    "Spread methods:",
    "- single-card: read the one card directly.",
    "- daily-card: read the one card directly for the day.",
    "- sentence-3: positions 1-3 left to right; 2 is focal; read adjacent pairs 1-2 and 2-3 and the whole line.",
    "- sentence-5: positions 1-5 left to right; 3 is focal; read adjacent pairs and the whole line.",
    "- comprehensive: 3x3 grid, row-major. Rows 123/456/789; columns 147/258/369; diagonals 159/357; centre 5. Read the centre, relevant rows, columns, diagonals and neighbours.",
    "- grand-tableau: 4x9 grid, row-major. Row r = positions 9(r-1)+1 to 9r; column c = c, c+9, c+18, c+27; centre axis 14 and 23. Read significators, houses, neighbours and relevant lines.",
    "",
    "Output exactly two labelled parts, in the original question's language, with no other fields:",
    "Answer: <direct answer>",
    "Explanation: <brief card-based explanation and material tension>",
    "Stay close to the requested total word length for both parts together.",
  ].join("\n");
}

const systemPrompt = buildSystemPrompt();
const promptVersion = "lenormand.shadow-d.v4";

interface TokenMetrics {
  inputTokens: number;
  cachedInputTokens: number;
  uncachedInputTokens: number;
  outputTokens: number;
}

interface CallRecord extends TokenMetrics {
  id: string;
  caseId: string | null;
  spreadId: SpreadId | null;
  role: "interpretation" | "warmup";
  ok: boolean;
  failureReason: string | null;
  failureCategory: ProviderFailureCategory | null;
  finishReason: string | null;
  providerStatus: number | null;
  model: string;
  timestamp: number;
  peak: boolean;
  latencyMs: number;
  maxOutputTokens: number;
  costActualUsd: number;
  costPeakUsd: number;
  costOffpeakUsd: number;
}

interface ReadingRecord {
  architecture: "D";
  caseId: string;
  spreadId: SpreadId;
  group: string;
  question: string;
  targetWords: number;
  status: "completed" | "failed";
  reason: string | null;
  answer: string | null;
  explanation: string | null;
  rawOutput: string | null;
  wordCount: number;
  providerCalls: 1;
  inputTokens: number;
  cachedInputTokens: number;
  uncachedInputTokens: number;
  outputTokens: number;
  costActualUsd: number;
  costPeakUsd: number;
  costOffpeakUsd: number;
  peak: boolean;
  latencyMs: number;
}

const calls: CallRecord[] = [];
const prompts: {
  callId: string;
  caseId: string | null;
  userPrompt: string;
}[] = [];
let callSequence = 0;
let spend = 0;

function round(value: number, digits = 8): number {
  return Number(value.toFixed(digits));
}

function costAt(tokens: TokenMetrics, multiplier: number): number {
  return (
    (tokens.cachedInputTokens * pricing.cacheHitInputPerMillionUsd * multiplier +
      tokens.uncachedInputTokens * pricing.cacheMissInputPerMillionUsd * multiplier +
      tokens.outputTokens * pricing.outputPerMillionUsd * multiplier) /
    1_000_000
  );
}

function userPrompt(caseItem: CorpusCase, budget: Budget): string {
  const lines: string[] = [];
  if (caseItem.originalQuestion && caseItem.originalQuestion !== caseItem.question) {
    lines.push(`Earlier question: ${caseItem.originalQuestion}`);
    lines.push(`Follow-up question: ${caseItem.question}`);
  } else {
    lines.push(`Question: ${caseItem.question}`);
  }
  lines.push(`Spread: ${caseItem.spreadId}`);
  if (caseItem.spreadId === "grand-tableau") {
    lines.push(
      `Houses: ${caseItem.cardIds
        .map(
          (cardId, index) =>
            `${index + 1} ${cardName(cardId)} in ${cardName(index + 1)}`,
        )
        .join("; ")}.`,
    );
  } else {
    lines.push(
      `Cards 1-${caseItem.cardIds.length}: ${caseItem.cardIds
        .map((cardId) => cardName(cardId))
        .join(", ")}`,
    );
  }
  const significators: string[] = [];
  for (const id of [28, 29]) {
    const index = caseItem.cardIds.indexOf(id);
    if (index >= 0) {
      significators.push(`${cardName(id)} at ${index + 1}`);
    }
  }
  if (significators.length) lines.push(`Significators: ${significators.join("; ")}`);
  lines.push(`Length: about ${budget.words} words total for both parts.`);
  return lines.join("\n");
}

function parseOutput(content: string): { answer: string; explanation: string } | null {
  const text = content.trim();
  const answerMatch = text.match(/^Answer:\s*/im);
  const explanationMatch = text.match(/^Explanation:\s*/im);
  if (
    !answerMatch ||
    !explanationMatch ||
    answerMatch.index === undefined ||
    explanationMatch.index === undefined ||
    explanationMatch.index <= answerMatch.index
  ) {
    return null;
  }
  const answer = text
    .slice(answerMatch.index + answerMatch[0].length, explanationMatch.index)
    .trim();
  const explanation = text
    .slice(explanationMatch.index + explanationMatch[0].length)
    .trim();
  return answer && explanation ? { answer, explanation } : null;
}

async function callProvider(input: {
  caseItem: CorpusCase | null;
  caseId: string | null;
  role: "interpretation" | "warmup";
  prompt: string;
  maxTokens: number;
}): Promise<{
  record: CallRecord;
  ok: boolean;
  content: string | null;
  reason: string | null;
}> {
  callSequence += 1;
  const id = `call-${String(callSequence).padStart(4, "0")}`;
  const timestamp = Date.now();
  const result = await callDeepSeekChat({
    config: transport,
    systemPrompt,
    userPrompt: input.prompt,
    maxOutputTokens: input.maxTokens,
    timeoutMs: 30_000,
    temperature: 0.2,
  });
  const metrics = result.metrics;
  const tokens: TokenMetrics = {
    inputTokens: metrics.inputTokens,
    cachedInputTokens: metrics.cachedInputTokens,
    uncachedInputTokens: metrics.uncachedInputTokens,
    outputTokens: metrics.outputTokens,
  };
  const peak = isDeepSeekPeakTime(timestamp);
  const costPeakUsd = costAt(tokens, 1);
  const costOffpeakUsd = costAt(tokens, pricing.offPeakMultiplier);
  const costActualUsd = peak ? costPeakUsd : costOffpeakUsd;
  const record: CallRecord = {
    id,
    caseId: input.caseId,
    spreadId: input.caseItem?.spreadId ?? null,
    role: input.role,
    ok: result.ok,
    failureReason: result.ok ? null : result.reason,
    failureCategory: result.ok ? null : result.failureCategory,
    finishReason: metrics.finishReason,
    providerStatus: metrics.providerStatus,
    model: config.model,
    timestamp,
    peak,
    latencyMs: metrics.latencyMs,
    maxOutputTokens: input.maxTokens,
    ...tokens,
    costActualUsd,
    costPeakUsd,
    costOffpeakUsd,
  };
  calls.push(record);
  prompts.push({ callId: id, caseId: input.caseId, userPrompt: input.prompt });
  spend += costActualUsd;
  if (spend > MAX_EXPERIMENT_USD) {
    throw new Error(`D experiment cost cap exceeded: $${spend.toFixed(4)}`);
  }
  return {
    record,
    ok: result.ok && Boolean(result.content?.trim()),
    content: result.ok ? result.content : null,
    reason: result.ok ? null : result.reason,
  };
}

async function warmCache(): Promise<void> {
  await callProvider({
    caseItem: null,
    caseId: null,
    role: "warmup",
    prompt:
      "Question: Will my relationship improve?\nSpread: sentence-3\nCards 1-3: Heart, Mountain, Key\nLength: about 75 words total for both parts.",
    maxTokens: BUDGETS["sentence-3"].maxTokens,
  });
}

function median(values: number[]): number {
  if (!values.length) return 0;
  const sorted = values.slice().sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

function summarize(rows: ReadingRecord[]) {
  const avg = (fn: (row: ReadingRecord) => number) =>
    rows.length ? rows.reduce((sum, row) => sum + fn(row), 0) / rows.length : 0;
  const avgPeak = avg((row) => row.costPeakUsd);
  const avgOffpeak = avg((row) => row.costOffpeakUsd);
  return {
    attempts: rows.length,
    completed: rows.filter((row) => row.status === "completed").length,
    failed: rows.filter((row) => row.status === "failed").length,
    providerCallsPerReading: 1,
    avgInputTokens: Math.round(avg((row) => row.inputTokens)),
    avgCachedInputTokens: Math.round(avg((row) => row.cachedInputTokens)),
    avgUncachedInputTokens: Math.round(avg((row) => row.uncachedInputTokens)),
    cachedInputShare: round(
      avg((row) => row.inputTokens) > 0
        ? avg((row) => row.cachedInputTokens) / avg((row) => row.inputTokens)
        : 0,
      3,
    ),
    avgOutputTokens: Math.round(avg((row) => row.outputTokens)),
    avgWords: Math.round(avg((row) => row.wordCount)),
    p50LatencyMs: Math.round(median(rows.map((row) => row.latencyMs))),
    avgCostPeakUsd: round(avgPeak, 10),
    avgCostOffpeakUsd: round(avgOffpeak, 10),
    costPer10000PeakUsd: round(avgPeak * 10_000, 4),
    costPer10000OffpeakUsd: round(avgOffpeak * 10_000, 4),
    withinTargetPeak: avgPeak <= 0.0001,
    withinTargetOffpeak: avgOffpeak <= 0.0001,
  };
}

async function main(): Promise<void> {
  mkdirSync(outDir, { recursive: true });
  await warmCache();
  const readings: ReadingRecord[] = [];
  for (const caseItem of corpus) {
    const budget = BUDGETS[caseItem.spreadId];
    const prompt = userPrompt(caseItem, budget);
    const result = await callProvider({
      caseItem,
      caseId: caseItem.id,
      role: "interpretation",
      prompt,
      maxTokens: budget.maxTokens,
    });
    const truncated =
      result.record.finishReason === "length" || result.record.finishReason === "max_tokens";
    const parsed = result.ok && !truncated && result.content ? parseOutput(result.content) : null;
    const record = result.record;
    const reading: ReadingRecord = {
      architecture: "D",
      caseId: caseItem.id,
      spreadId: caseItem.spreadId,
      group: caseItem.group,
      question: caseItem.question,
      targetWords: budget.words,
      status: parsed ? "completed" : "failed",
      reason: parsed
        ? null
        : truncated
          ? "output-truncated"
          : result.ok
            ? "structure-missing"
            : result.reason,
      answer: parsed?.answer ?? null,
      explanation: parsed?.explanation ?? null,
      rawOutput: result.content,
      wordCount: parsed
        ? `${parsed.answer} ${parsed.explanation}`.split(/\s+/).filter(Boolean).length
        : 0,
      providerCalls: 1,
      inputTokens: record.inputTokens,
      cachedInputTokens: record.cachedInputTokens,
      uncachedInputTokens: record.uncachedInputTokens,
      outputTokens: record.outputTokens,
      costActualUsd: record.costActualUsd,
      costPeakUsd: record.costPeakUsd,
      costOffpeakUsd: record.costOffpeakUsd,
      peak: record.peak,
      latencyMs: record.latencyMs,
    };
    readings.push(reading);
    console.log(
      `D ${caseItem.id} (${caseItem.spreadId}): ${reading.status} ${record.outputTokens} out, $${record.costPeakUsd.toFixed(8)} peak`,
    );
  }

  const measuredCalls = calls.filter((call) => call.role === "interpretation");
  const warmups = calls.filter((call) => call.role === "warmup");
  const totalMeasuredCost = measuredCalls.reduce((sum, call) => sum + call.costActualUsd, 0);
  const totalWarmupCost = warmups.reduce((sum, call) => sum + call.costActualUsd, 0);
  const bySpread: Record<string, unknown> = {};
  for (const spreadId of Array.from(new Set(corpus.map((item) => item.spreadId)))) {
    bySpread[spreadId] = summarize(readings.filter((row) => row.spreadId === spreadId));
  }
  const run = {
    generatedAt: new Date().toISOString(),
    architecture: "D",
    promptVersion,
    model: config.model,
    pricing,
    targetUsdPerReading: 0.0001,
    caseCount: corpus.length,
    budgets: BUDGETS,
    providerCalls: {
      measured: measuredCalls.length,
      warmup: warmups.length,
      total: calls.length,
    },
    actualProviderCost: {
      measuredUsd: round(totalMeasuredCost, 8),
      warmupUsd: round(totalWarmupCost, 8),
      allCallsUsd: round(totalMeasuredCost + totalWarmupCost, 8),
    },
    summary: {
      overall: summarize(readings),
      bySpread,
    },
    calls,
    readings,
  };
  writeFileSync(resolve(outDir, "run.json"), `${JSON.stringify(run, null, 2)}\n`);
  writeFileSync(
    resolve(outDir, "prompts.json"),
    `${JSON.stringify(
      {
        generatedAt: run.generatedAt,
        promptVersion,
        model: config.model,
        systemPrompt,
        calls: prompts,
      },
      null,
      2,
    )}\n`,
  );
  console.log(JSON.stringify({ summary: run.summary, actualProviderCost: run.actualProviderCost }, null, 2));
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
