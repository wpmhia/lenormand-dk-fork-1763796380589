/**
 * Editorial budget benchmark. Measures the actual compact brief token count for representative
 * spreads and, when BENCHMARK_LIVE=1 with a configured key, records real DeepSeek usage, latency
 * and validation outcomes. Offline mode never calls a provider.
 */
import { buildNativeReading } from "@/lib/interpretation/narrative";
import { readEditorialConfig, estimateCostUsd, editorialStatus } from "@/lib/editorial/config";
import { buildEditorialBrief } from "@/lib/editorial/brief";
import { enhanceReadingWithEditorial } from "@/lib/editorial/service";
import { getEditorialMetrics, resetEditorialMetrics } from "@/lib/editorial/metrics";
import { resetEditorialCache } from "@/lib/editorial/cache";
import { writeFileSync, mkdirSync } from "node:fs";

const MANDATORY_QUESTION =
  "How will communication and emotional closeness between Mahican and me develop over the coming weeks, particularly after her visit to Denmark?";

const CASES: { id: string; question: string; spreadId: "sentence-3" | "sentence-5" | "comprehensive" | "grand-tableau"; cardIds: number[] }[] = [
  {
    id: "mandatory-grand-tableau",
    question: MANDATORY_QUESTION,
    spreadId: "grand-tableau",
    cardIds: [
      24, 6, 14, 31, 3, 18, 27, 21, 10, 29, 33, 5, 16, 11, 25, 2, 34, 19, 8, 22,
      15, 26, 13, 35, 30, 12, 17, 7, 32, 28, 20, 23, 9, 36, 4, 1,
    ],
  },
  { id: "relationship-3", question: "Will my relationship improve?", spreadId: "sentence-3", cardIds: [24, 21, 33] },
  { id: "communication-5", question: "Should I send him a message?", spreadId: "sentence-5", cardIds: [27, 6, 21, 12, 31] },
  { id: "petit-tableau-9", question: "Will my relationship improve?", spreadId: "comprehensive", cardIds: [6, 29, 16, 2, 5, 28, 27, 34, 11] },
];

async function main() {
  // Load local .env for script runs (Node 20.12+/22); never log the values.
  try {
    const loadEnvFile = (process as unknown as { loadEnvFile?: (path?: string) => void }).loadEnvFile;
    loadEnvFile?.(".env");
  } catch {
    // Environment may already be provided by the shell and no .env may exist.
  }
  const config = readEditorialConfig();
  const live = process.env.BENCHMARK_LIVE === "1" && config.enabled;
  const results = [];
  resetEditorialMetrics();
  resetEditorialCache();

  for (const item of CASES) {
    const native = await buildNativeReading({ spreadId: item.spreadId, question: item.question, cardIds: item.cardIds });
    const brief = buildEditorialBrief(
      {
        question: item.question,
        spreadId: item.spreadId,
        cardIds: item.cardIds,
        native: {
          answer: native.answer,
          reading: native.reading,
          direction: native.plan.direction,
          subjects: native.plan.analysis.subjects,
          intents: native.plan.analysis.intents,
          temporalContext: native.plan.analysis.temporalContext ?? null,
          timeframe: native.plan.analysis.timeframe ?? null,
        },
      },
      config.maxInputTokens,
    );
    const estimatedOutputTokens = Math.min(config.maxOutputTokens, 160);
    const estimatedCostAtTarget = estimateCostUsd(brief.inputTokens, estimatedOutputTokens, config.pricing);
    let liveResult:
      | {
          enhanced: boolean;
          cached: boolean;
          fallback: boolean;
          reason?: string;
          inputTokens?: number;
          outputTokens?: number;
          latencyMs?: number;
          estimatedCostUsd?: number;
          validationIssues?: string[];
        }
      | null = null;

    if (live) {
      const editorial = await enhanceReadingWithEditorial({
        question: item.question,
        spreadId: item.spreadId,
        cardIds: item.cardIds,
        native: {
          answer: native.answer,
          reading: native.reading,
          direction: native.plan.direction,
          subjects: native.plan.analysis.subjects,
          intents: native.plan.analysis.intents,
          temporalContext: native.plan.analysis.temporalContext ?? null,
          timeframe: native.plan.analysis.timeframe ?? null,
        },
      });
      liveResult = {
        enhanced: editorial.enhanced,
        cached: editorial.cached,
        fallback: editorial.fallback,
        reason: editorial.reason,
        inputTokens: editorial.meta?.inputTokens,
        outputTokens: editorial.meta?.outputTokens,
        latencyMs: editorial.meta?.latencyMs,
        estimatedCostUsd: editorial.meta?.estimatedCostUsd,
        validationIssues: editorial.issues,
      };
    }

    results.push({
      id: item.id,
      spreadId: item.spreadId,
      cardCount: item.cardIds.length,
      nativeAnswerWords: native.answer.split(/\s+/).filter(Boolean).length,
      nativeReadingWords: native.wordCount,
      briefInputTokens: brief.inputTokens,
      briefWithinBudget: brief.withinBudget,
      maxOutputTokens: config.maxOutputTokens,
      targetOutputTokens: 160,
      estimatedCostUsdAtTarget: Number(estimatedCostAtTarget.toFixed(8)),
      estimatedCostPer100Readings: Number((estimatedCostAtTarget * 100).toFixed(6)),
      live: liveResult,
    });
  }

  const measured = results.map((result) => result.briefInputTokens);
  const report = {
    generatedAt: new Date().toISOString(),
    mode: live ? "live-provider" : "offline-brief-measurement",
    note: live
      ? "Provider token usage, latency and validation recorded from live DeepSeek responses."
      : "No live provider call was made in this run. Input tokens are measured from the exact compact brief; output and cost use the configured target budget.",
    status: editorialStatus(config),
    pricingNote:
      "Cost uses the configurable per-million-token rates in EDITORIAL_AI_INPUT_USD_PER_MILLION and EDITORIAL_AI_OUTPUT_USD_PER_MILLION. Update them to the billed rates for your provider account before relying on the dollar figure.",
    inputTokens: {
      min: Math.min(...measured),
      max: Math.max(...measured),
      average: Math.round(measured.reduce((sum, value) => sum + value, 0) / measured.length),
      hardCap: 850,
    },
    cases: results,
    liveMetrics: live ? getEditorialMetrics() : null,
  };

  const outDir = "docs/modernization";
  mkdirSync(outDir, { recursive: true });
  writeFileSync(`${outDir}/editorial-benchmark.json`, `${JSON.stringify(report, null, 2)}\n`);
  console.log(JSON.stringify(report, null, 2));
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
