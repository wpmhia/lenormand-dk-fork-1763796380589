/**
 * Bounded live cost measurement for one complete question-based reading.
 * Each case includes both paid DeepSeek Flash calls (question understanding + plain-text
 * Answer polish) using actual provider cached/uncached/completion token usage and
 * peak/off-peak pricing. Writes an anonymized aggregate JSON report.
 */
import { writeFileSync, mkdirSync } from "node:fs";
import { buildNativeReading, buildNarrativeFindings } from "@/lib/interpretation/narrative";
import {
  readQuestionUnderstandingConfig,
  normalizeQuestionWithDeepSeek,
} from "@/lib/question-understanding-service";
import { generateResultsNarrative } from "@/lib/results-narrative-service";

const CASES = [
  "Will my relationship improve?",
  "Should I send him a message?",
  "Will I get the job?",
  "What should I do about my ex?",
  "Will my savings recover this year?",
  "Why does my partner feel distant after the argument?",
  "Should I move house or stay?",
  "Worden we gelukkig in Nederland?",
  "私たちはオランダで幸せになれますか？",
  "What stands in the way of my relationship improving?",
];
const CARDS = [24, 21, 33];

async function main() {
  const config = readQuestionUnderstandingConfig();
  if (!config.enabled) {
    console.error("DEEPSEEK_API_KEY is required for live cost measurement");
    process.exit(1);
  }
  const rows = [];
  for (const question of CASES) {
    const understanding = await normalizeQuestionWithDeepSeek({ question });
    const reading = await buildNativeReading({
      spreadId: "sentence-3",
      question,
      cardIds: CARDS,
      understanding: understanding.source === "ai" ? understanding : null,
    });
    const rewrite = await generateResultsNarrative({ question, findings: buildNarrativeFindings(reading) }, { config });
    rows.push({
      source: understanding.source,
      understanding: understanding.meta ?? null,
      rewrite: rewrite.meta,
      answerChars: reading.answer.length,
      rewriteChars: rewrite.answer?.length ?? 0,
    });
  }
  const sum = (fn: (row: (typeof rows)[number]) => number) => rows.reduce((total, row) => total + fn(row), 0);
  const cost = sum((row) => (row.understanding?.estimatedCostUsd ?? 0) + row.rewrite.estimatedCostUsd);
  const totalOutput = sum((row) => (row.understanding?.outputTokens ?? 0) + row.rewrite.outputTokens);
  const totalInput = sum((row) => (row.understanding?.inputTokens ?? 0) + row.rewrite.inputTokens);
  const cachedInput = sum((row) => (row.understanding?.cachedInputTokens ?? 0) + row.rewrite.cachedInputTokens);
  const report = {
    generatedAt: new Date().toISOString(),
    model: config.model,
    pricing: config.pricing,
    cases: rows.length,
    providerSuccesses: rows.filter((row) => row.source === "ai").length,
    combinedProviderCalls: sum((row) => (row.understanding?.providerCalled ? 1 : 0) + (row.rewrite.providerCalled ? 1 : 0)),
    tokens: {
      input: totalInput,
      cachedInput,
      uncachedInput: totalInput - cachedInput,
      output: totalOutput,
      questionOutput: sum((row) => row.understanding?.outputTokens ?? 0),
      rewriteOutput: sum((row) => row.rewrite.outputTokens),
      avgInputPerReading: Math.round(totalInput / rows.length),
      avgOutputPerReading: Math.round(totalOutput / rows.length),
      avgQuestionOutput: Math.round(sum((row) => row.understanding?.outputTokens ?? 0) / rows.length),
      avgRewriteOutput: Math.round(sum((row) => row.rewrite.outputTokens) / rows.length),
    },
    responseChars: {
      avgNativeAnswer: Math.round(sum((row) => row.answerChars) / rows.length),
      avgRewrite: Math.round(sum((row) => row.rewriteChars) / rows.length),
    },
    cost: {
      totalUsd: Number(cost.toFixed(8)),
      perReadingUsd: Number((cost / rows.length).toFixed(10)),
      per10000ReadingsUsd: Number(((cost / rows.length) * 10000).toFixed(4)),
    },
  };
  mkdirSync("docs/modernization", { recursive: true });
  writeFileSync("docs/modernization/cost-measurement.json", `${JSON.stringify(report, null, 2)}\n`);
  console.log(JSON.stringify(report, null, 2));
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
