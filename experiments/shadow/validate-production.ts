import { readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { readInterpretationConfig } from "../../lib/interpretation/config";
import { INTERPRETATION_CONTEXT_VERSION } from "../../lib/interpretation/context";
import { generateInterpretation } from "../../lib/interpretation/service";
import {
  INTERPRETATION_PROMPT_VERSION,
  buildInterpretationPrompt,
} from "../../lib/interpretation/prompt";
import type { InterpretationRequest } from "../../lib/interpretation/types";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const config = readInterpretationConfig();
if (!config.enabled) throw new Error("DeepSeek is not configured for validation.");
const pricing = config.pricing;
const corpus = JSON.parse(
  readFileSync(resolve(root, "experiments/shadow/corpus.json"), "utf8"),
) as {
  id: string;
  spreadId: InterpretationRequest["spreadId"];
  question: string;
  originalQuestion?: string;
  cardIds: number[];
}[];

interface Usage {
  inputTokens: number;
  cachedInputTokens: number;
  uncachedInputTokens: number;
  outputTokens: number;
}

function cost(usage: Usage, multiplier: number): number {
  return (
    (usage.cachedInputTokens * pricing.cacheHitInputPerMillionUsd * multiplier +
      usage.uncachedInputTokens * pricing.cacheMissInputPerMillionUsd * multiplier +
      usage.outputTokens * pricing.outputPerMillionUsd * multiplier) /
    1_000_000
  );
}

function round(value: number, digits = 8): number {
  return Number(value.toFixed(digits));
}

interface ValidationRow {
  id: string;
  spreadId: string;
  question: string;
  cardIds: number[];
  status: "completed" | "failed";
  reason?: string;
  answer?: string;
  reading?: string;
  usage: Usage;
  costPeakUsd: number;
  costOffpeakUsd: number;
  latencyMs: number;
  cached: boolean;
}

async function runOne(
  input: InterpretationRequest & { id: string },
): Promise<ValidationRow> {
  const result = await generateInterpretation(input);
  if (!result.ok) {
    return {
      id: input.id,
      spreadId: input.spreadId,
      question: input.question,
      cardIds: input.cardIds,
      status: "failed",
      reason: result.reason,
      usage: result.usage,
      costPeakUsd: round(cost(result.usage, 1)),
      costOffpeakUsd: round(cost(result.usage, pricing.offPeakMultiplier)),
      latencyMs: result.meta.latencyMs,
      cached: result.usage.cachedInputTokens > 0,
    };
  }
  return {
    id: input.id,
    spreadId: input.spreadId,
    question: input.question,
    cardIds: input.cardIds,
    status: "completed",
    answer: result.value.answer,
    reading: result.value.reading,
    usage: result.value.usage,
    costPeakUsd: round(cost(result.value.usage, 1)),
    costOffpeakUsd: round(cost(result.value.usage, pricing.offPeakMultiplier)),
    latencyMs: result.value.meta.latencyMs,
    cached: result.value.usage.cachedInputTokens > 0,
  };
}

function summarize(rows: ValidationRow[]) {
  const avg = (fn: (row: ValidationRow) => number) =>
    rows.length ? rows.reduce((sum, row) => sum + fn(row), 0) / rows.length : 0;
  const peak = avg((row) => row.costPeakUsd);
  const offpeak = avg((row) => row.costOffpeakUsd);
  return {
    attempts: rows.length,
    completed: rows.filter((row) => row.status === "completed").length,
    failed: rows.filter((row) => row.status === "failed").length,
    avgInputTokens: Math.round(avg((row) => row.usage.inputTokens)),
    avgCachedInputTokens: Math.round(avg((row) => row.usage.cachedInputTokens)),
    avgUncachedInputTokens: Math.round(avg((row) => row.usage.uncachedInputTokens)),
    cachedInputShare: round(
      avg((row) => row.usage.inputTokens) > 0
        ? avg((row) => row.usage.cachedInputTokens) / avg((row) => row.usage.inputTokens)
        : 0,
      3,
    ),
    avgOutputTokens: Math.round(avg((row) => row.usage.outputTokens)),
    avgCostPeakUsd: round(peak, 10),
    avgCostOffpeakUsd: round(offpeak, 10),
    costPer10000PeakUsd: round(peak * 10_000, 4),
    costPer10000OffpeakUsd: round(offpeak * 10_000, 4),
  };
}

const multilingual: (InterpretationRequest & { id: string; expectedScript?: RegExp })[] = [
  { id: "nl", spreadId: "sentence-3", question: "Zal mijn relatie verbeteren?", cardIds: [24, 21, 33] },
  { id: "es", spreadId: "sentence-3", question: "¿Mejorará mi relación?", cardIds: [24, 21, 33] },
  { id: "de", spreadId: "sentence-3", question: "Wird sich meine Beziehung verbessern?", cardIds: [24, 21, 33] },
  { id: "fr", spreadId: "sentence-3", question: "Ma relation va-t-elle s'améliorer ?", cardIds: [24, 21, 33] },
  { id: "it", spreadId: "sentence-3", question: "La mia relazione migliorerà?", cardIds: [24, 21, 33] },
  { id: "pt", spreadId: "sentence-3", question: "Meu relacionamento vai melhorar?", cardIds: [24, 21, 33] },
  { id: "ja", spreadId: "sentence-3", question: "私の恋愛関係は改善しますか？", cardIds: [24, 21, 33], expectedScript: /[\u3040-\u30ff\u4e00-\u9faf]/ },
  { id: "ko", spreadId: "sentence-3", question: "제 관계가 좋아질까요?", cardIds: [24, 21, 33], expectedScript: /[\uac00-\ud7af]/ },
  { id: "ar", spreadId: "sentence-3", question: "هل ستتحسن علاقتي؟", cardIds: [24, 21, 33], expectedScript: /[\u0600-\u06ff]/ },
  { id: "tr", spreadId: "sentence-3", question: "İlişkim düzelecek mi?", cardIds: [24, 21, 33] },
];

async function main() {
  const sequential: ValidationRow[] = [];
  let firstRow: ValidationRow | null = null;
  for (const item of corpus) {
    const row = await runOne({
      id: item.id,
      spreadId: item.spreadId,
      question: item.question,
      originalQuestion: item.originalQuestion,
      cardIds: item.cardIds,
    });
    if (!firstRow) firstRow = row;
    sequential.push(row);
    console.log(
      `D ${row.id} (${row.spreadId}): ${row.status} ${row.usage.outputTokens} out, cached ${row.usage.cachedInputTokens}/${row.usage.inputTokens}`,
    );
  }

  const multilingualRows = await Promise.all(
    multilingual.map((item) =>
      runOne({
        id: `multilingual-${item.id}`,
        spreadId: item.spreadId,
        question: item.question,
        cardIds: item.cardIds,
      }),
    ),
  );
  const multilingualScriptChecks = multilingual.map((item, index) => ({
    id: item.id,
    passesScript: item.expectedScript
      ? item.expectedScript.test(
          `${multilingualRows[index]!.answer ?? ""} ${multilingualRows[index]!.reading ?? ""}`,
        )
      : true,
  }));

  const followUp = await runOne({
    id: "follow-up-validation",
    spreadId: "sentence-5",
    question: "What stands in the way?",
    originalQuestion: "Will my relationship improve?",
    cardIds: [24, 21, 33, 2, 25],
  });

  const bySpread: Record<string, unknown> = {};
  for (const spreadId of Array.from(new Set(corpus.map((item) => item.spreadId)))) {
    bySpread[spreadId] = summarize(sequential.filter((row) => row.spreadId === spreadId));
  }
  const allCompleted = [...sequential, ...multilingualRows, followUp];
  const report = {
    generatedAt: new Date().toISOString(),
    promptVersion: INTERPRETATION_PROMPT_VERSION,
    contextVersion: INTERPRETATION_CONTEXT_VERSION,
    model: config.model,
    modelConfig: {
      model: config.model,
      baseUrl: config.baseUrl,
      thinking: "disabled",
      temperature: 0,
    },
    pricing,
    firstCallCacheObservation: firstRow
      ? {
          cachedInputTokens: firstRow.usage.cachedInputTokens,
          inputTokens: firstRow.usage.inputTokens,
          note: "Live provider cache state is shared across runs and cannot be forced cold here; cold-cache accounting is exercised separately with mocked provider usage.",
        }
      : null,
    sequential: summarize(sequential),
    bySpread,
    multilingual: {
      summary: summarize(multilingualRows),
      scriptChecks: multilingualScriptChecks,
      rows: multilingualRows,
    },
    followUp: summarize([followUp]),
    overall: summarize(allCompleted),
    totalCostPeakUsd: round(allCompleted.reduce((sum, row) => sum + row.costPeakUsd, 0)),
    totalCostOffpeakUsd: round(allCompleted.reduce((sum, row) => sum + row.costOffpeakUsd, 0)),
    sequentialRows: sequential,
    followUpRow: followUp,
  };
  writeFileSync(
    resolve(root, "experiments/shadow/production-d-validation.json"),
    `${JSON.stringify(report, null, 2)}\n`,
  );

  const regressionIds = [
    "reg-a-mahican-why",
    "reg-b-happy-divorce",
    "reg-c-another-woman",
    "reg-d-divorce-restore",
  ];
  const packet = [
    "# Candidate D human-review packet — original regression cases",
    "",
    `Prompt: ${INTERPRETATION_PROMPT_VERSION} · Context: ${INTERPRETATION_CONTEXT_VERSION} · Model: ${config.model} · Generated: ${report.generatedAt}`,
    "",
  ];
  for (const id of regressionIds) {
    const item = corpus.find((entry) => entry.id === id)!;
    const row = sequential.find((entry) => entry.id === id)!;
    const prompt = buildInterpretationPrompt({
      spreadId: item.spreadId,
      question: item.question,
      originalQuestion: item.originalQuestion,
      cardIds: item.cardIds,
    });
    packet.push(
      `## ${id}`,
      "",
      `Question: ${item.question}`,
      "",
      "Native facts supplied to the model:",
      "",
      "```text",
      prompt.userPrompt,
      "```",
      "",
      `Answer: ${row.answer}`,
      "",
      `Explanation: ${row.reading}`,
      "",
      "Reviewer checklist (manual, not an automated pass): direct answer; faithful card cores; complete sequence; correct geometry/houses; natural language; no unsupported cause/fact; calibrated uncertainty.",
      "",
    );
  }
  writeFileSync(
    resolve(root, "experiments/shadow/review-d-packet.md"),
    `${packet.join("\n")}\n`,
  );
  console.log(
    JSON.stringify(
      {
        overall: report.overall,
        multilingualScriptChecks,
        totalCostPeakUsd: report.totalCostPeakUsd,
        totalCostOffpeakUsd: report.totalCostOffpeakUsd,
        firstCallCacheObservation: report.firstCallCacheObservation,
      },
      null,
      2,
    ),
  );
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
