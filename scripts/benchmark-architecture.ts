/**
 * Architecture benchmark: compares the previous pipeline (captured in
 * docs/modernization/architecture-baseline.json) with the simplified
 * DeepSeek-question-context + native-engine/NLG pipeline on identical questions and spreads.
 *
 * Offline mode reads the captured baseline and runs the new native pipeline without a provider.
 * Live mode (DEEPSEEK_API_KEY configured) makes one question-understanding call per case and
 * records actual tokens, latency and cost. Writes JSON and Markdown reports.
 */
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { buildNativeReading, buildNarrativeFindings } from "@/lib/interpretation/narrative";
import { readQuestionUnderstandingConfig, normalizeQuestionWithDeepSeek } from "@/lib/question-understanding-service";
import { generateResultsNarrative } from "@/lib/results-narrative-service";
import { CARD_PROFILES } from "@/lib/interpretation/knowledge/cards";
import { SUBJECT_PHRASES } from "@/lib/interpretation/knowledge/answers";
import type { SpreadId } from "@/lib/spread-definitions";

const loadEnvFile = (process as unknown as { loadEnvFile?: (path?: string) => void }).loadEnvFile;
try { loadEnvFile?.(".env"); } catch {}

const BASELINE_PATH = "docs/modernization/architecture-baseline.json";
const OUTPUT_JSON = "docs/modernization/architecture-benchmark.json";
const OUTPUT_MD = "docs/modernization/architecture-benchmark.md";

const GT = [24,6,14,31,3,18,27,21,10,29,33,5,16,11,25,2,34,19,8,22,15,26,13,35,30,12,17,7,32,28,20,23,9,36,4,1];
const CASES: { id: string; language: string; question: string; spreadId: SpreadId; cardIds: number[] }[] = [
  { id: "relationship-en", language: "en", question: "Will my relationship improve?", spreadId: "sentence-3", cardIds: [24, 21, 33] },
  { id: "communication-en", language: "en", question: "Should I send him a message?", spreadId: "sentence-5", cardIds: [27, 6, 21, 12, 31] },
  { id: "mandatory-gt-en", language: "en", question: "How will communication and emotional closeness between Nova and me develop over the coming weeks, particularly after her visit to Denmark?", spreadId: "grand-tableau", cardIds: GT },
  { id: "dutch", language: "nl", question: "Worden we gelukkig in Nederland?", spreadId: "sentence-5", cardIds: [36, 32, 26, 6, 21] },
  { id: "japanese", language: "ja", question: "私たちはオランダで幸せになれますか？", spreadId: "sentence-5", cardIds: [36, 32, 26, 6, 21] },
  { id: "conditional-en", language: "en", question: "What happens if I wait a month before deciding?", spreadId: "sentence-3", cardIds: [21, 23, 36] },
  { id: "ambiguous-en", language: "en", question: "Will it work out?", spreadId: "sentence-3", cardIds: [2, 31, 33] },
  { id: "career-en", language: "en", question: "Will my career improve?", spreadId: "sentence-5", cardIds: [14, 19, 16, 35, 31] },
];

const BANNED = [/the matter/i, /the forces at work/i, /more support than resistance/i, /the difficulty holds its place/i, /without relief/i];
const CARD_NAMES = Object.values(CARD_PROFILES).map((profile) => profile.name);

interface OutputShape { answer: string; reading: string; }

function cardNameHits(text: string, cardIds: number[]): string[] {
  const drawn = new Set(cardIds.map((id) => CARD_PROFILES[id]!.name));
  return CARD_NAMES.filter((name) => new RegExp(`\\b${name}\\b`).test(text) && !drawn.has(name));
}

function quality(caseItem: (typeof CASES)[number], output: OutputShape, terms: string[]) {
  const full = `${output.answer}\n${output.reading}`;
  const lower = full.toLowerCase();
  const matchedTerms = terms.filter((term) => term && lower.includes(term.toLowerCase()));
  const relevance = terms.length ? matchedTerms.length / terms.length : 1;
  const undrawn = cardNameHits(full, caseItem.cardIds);
  const answerWords = output.answer.split(/\s+/).filter(Boolean).length;
  const readingWords = output.reading.split(/\s+/).filter(Boolean).length;
  const banned = BANNED.filter((pattern) => pattern.test(full)).map((p) => p.source);
  return {
    relevance,
    matchedTerms,
    missingTerms: terms.filter((term) => !matchedTerms.includes(term)),
    traditionalCorrectness: undrawn.length === 0,
    undrawnCardNames: undrawn,
    answerWords,
    readingWords,
    bannedPatterns: banned,
    narrativePassed: banned.length === 0 && answerWords >= 25 && readingWords >= 100,
  };
}

async function main() {
  const config = readQuestionUnderstandingConfig();
  const live = config.enabled;
  const baseline = existsSync(BASELINE_PATH)
    ? JSON.parse(readFileSync(BASELINE_PATH, "utf8"))
    : null;

  const results = [];
  for (const item of CASES) {
    const started = Date.now();
    let providerCalled = false;
    let inputTokens = 0;
    let outputTokens = 0;
    let providerLatencyMs = 0;
    let cost = 0;
    let understanding = null as Awaited<ReturnType<typeof normalizeQuestionWithDeepSeek>> | null;
    if (live) {
      understanding = await normalizeQuestionWithDeepSeek({ question: item.question });
      providerCalled = understanding.meta?.providerCalled === true;
      inputTokens = understanding.meta?.inputTokens ?? 0;
      outputTokens = understanding.meta?.outputTokens ?? 0;
      providerLatencyMs = understanding.meta?.latencyMs ?? 0;
      cost = understanding.meta?.estimatedCostUsd ?? 0;
    }
    const nativeStarted = Date.now();
    const reading = await buildNativeReading({
      spreadId: item.spreadId,
      question: item.question,
      cardIds: item.cardIds,
      understanding: understanding?.source === "ai" ? understanding : null,
    });
    let rewriteCalled = false;
    if (live && understanding?.source === "ai") {
      const rewrite = await generateResultsNarrative({ question: item.question, findings: buildNarrativeFindings(reading) }, { config });
      rewriteCalled = rewrite.meta.providerCalled;
      inputTokens += rewrite.meta.inputTokens;
      outputTokens += rewrite.meta.outputTokens;
      providerLatencyMs += rewrite.meta.latencyMs;
      cost += rewrite.meta.estimatedCostUsd;
    }
    const nativeLatencyMs = Date.now() - nativeStarted;
    const totalLatencyMs = Date.now() - started;

    const subjectPhrase = reading.plan.analysis.subject && reading.plan.analysis.subject !== "general"
      ? SUBJECT_PHRASES[reading.plan.analysis.subject]
      : null;
    const terms = [
      subjectPhrase,
      reading.plan.analysis.temporalContext,
      reading.plan.analysis.timeframe,
      ...(reading.plan.analysis.alternatives ?? []),
    ].filter((term): term is string => Boolean(term));
    if (item.id === "ambiguous-en") terms.push("picture", "rephras");

    const baseCase = baseline?.cases?.find((entry: { id: string }) => entry.id === item.id);
    const newQuality = quality(item, { answer: reading.answer, reading: reading.reading }, terms);
    const oldDefaultQuality = baseCase ? quality(item, baseCase.oldDefault, terms) : null;
    const oldEditorialQuality = baseCase ? quality(item, baseCase.oldEditorial, terms) : null;

    results.push({
      id: item.id,
      language: item.language,
      spreadId: item.spreadId,
      cardCount: item.cardIds.length,
      new: {
        providerCalls: (providerCalled ? 1 : 0) + (rewriteCalled ? 1 : 0),
        inputTokens,
        outputTokens,
        providerLatencyMs,
        nativeLatencyMs,
        totalLatencyMs,
        estimatedCostUsd: cost,
        understandingSource: understanding?.source ?? "native-only",
        analysis: {
          subject: reading.plan.analysis.subject,
          intent: reading.plan.analysis.intent,
          temporalContext: reading.plan.analysis.temporalContext,
          timeframe: reading.plan.analysis.timeframe,
          alternatives: reading.plan.analysis.alternatives,
          negation: reading.plan.analysis.negation,
          conditional: reading.plan.analysis.conditional,
          stakes: reading.plan.analysis.stakes,
        },
        answer: reading.answer,
        reading: reading.reading,
        quality: newQuality,
      },
      oldDefault: baseCase ? {
        providerCalls: baseCase.oldDefault.providerCalls,
        totalLatencyMs: baseCase.oldDefault.totalLatencyMs,
        answer: baseCase.oldDefault.answer,
        reading: baseCase.oldDefault.reading,
        quality: oldDefaultQuality,
      } : null,
      oldEditorial: baseCase ? {
        providerCalls: baseCase.oldEditorial.providerCalls,
        inputTokens: baseCase.oldEditorial.inputTokens,
        outputTokens: baseCase.oldEditorial.outputTokens,
        totalLatencyMs: baseCase.oldEditorial.totalLatencyMs,
        estimatedCostUsd: baseCase.oldEditorial.estimatedCostUsd,
        answer: baseCase.oldEditorial.answer,
        reading: baseCase.oldEditorial.reading,
        quality: oldEditorialQuality,
      } : null,
    });
  }

  const avg = (values: number[]) => values.length ? values.reduce((a, b) => a + b, 0) / values.length : 0;
  const aggregate = (pickCalls: (r: (typeof results)[number]) => number, pickLatency: (r: (typeof results)[number]) => number, pickCost: (r: (typeof results)[number]) => number, pickQuality: (r: (typeof results)[number]) => typeof r.new.quality | null) => {
    const costs = results.map(pickCost);
    return {
      averageProviderCalls: avg(results.map(pickCalls)),
      totalProviderCallsFor8Cases: results.reduce((sum, r) => sum + pickCalls(r), 0),
      averageLatencyMs: Math.round(avg(results.map(pickLatency))),
      averageCostPerReadingUsd: avg(costs),
      costPer10000ReadingsUsd: Number((avg(costs) * 10000).toFixed(4)),
      averageRelevance: Number(avg(results.map((r) => pickQuality(r)?.relevance ?? 0)).toFixed(3)),
      averageTraditionalCorrectness: Number(avg(results.map((r) => (pickQuality(r)?.traditionalCorrectness ? 1 : 0))).toFixed(3)),
      averageNarrativePassRate: Number(avg(results.map((r) => (pickQuality(r)?.narrativePassed ? 1 : 0))).toFixed(3)),
    };
  };

  const report = {
    generatedAt: new Date().toISOString(),
    mode: live ? "live-provider-new-vs-captured-baseline" : "offline-new-vs-captured-baseline",
    model: config.model,
    pricing: config.pricing,
    baselineSource: BASELINE_PATH,
    cases: results,
    summary: {
      newSimplified: aggregate(
        (r) => r.new.providerCalls,
        (r) => r.new.totalLatencyMs,
        (r) => r.new.estimatedCostUsd,
        (r) => r.new.quality,
      ),
      oldDefault: aggregate(
        (r) => r.oldDefault?.providerCalls ?? 0,
        (r) => r.oldDefault?.totalLatencyMs ?? 0,
        () => 0,
        (r) => r.oldDefault?.quality ?? null,
      ),
      oldEditorialEnabled: aggregate(
        (r) => r.oldEditorial?.providerCalls ?? 0,
        (r) => r.oldEditorial?.totalLatencyMs ?? 0,
        (r) => r.oldEditorial?.estimatedCostUsd ?? 0,
        (r) => r.oldEditorial?.quality ?? null,
      ),
    },
  };
  mkdirSync("docs/modernization", { recursive: true });
  writeFileSync(OUTPUT_JSON, `${JSON.stringify(report, null, 2)}\n`);

  const s = report.summary;
  const lines = [
    "# Simplified architecture benchmark",
    "",
    `Generated: ${report.generatedAt}`,
    `Mode: **${report.mode}** (model: \`${report.model}\`)`,
    "",
    "Identical questions, spreads and card order were used for all three pipelines.",
    "",
    "| Pipeline | Provider calls / 8 cases | Avg latency | Avg relevance | Traditional correctness | Narrative pass | Cost / 10,000 readings |",
    "| --- | ---: | ---: | ---: | ---: | ---: | ---: |",
    `| Old default (native + hybrid routing, editorial off) | ${s.oldDefault.totalProviderCallsFor8Cases} | ${s.oldDefault.averageLatencyMs} ms | ${s.oldDefault.averageRelevance} | ${s.oldDefault.averageTraditionalCorrectness} | ${s.oldDefault.averageNarrativePassRate} | $${s.oldDefault.costPer10000ReadingsUsd.toFixed(2)} |`,
    `| Old editorial-enabled (understanding + rewrite) | ${s.oldEditorialEnabled.totalProviderCallsFor8Cases} | ${s.oldEditorialEnabled.averageLatencyMs} ms | ${s.oldEditorialEnabled.averageRelevance} | ${s.oldEditorialEnabled.averageTraditionalCorrectness} | ${s.oldEditorialEnabled.averageNarrativePassRate} | $${s.oldEditorialEnabled.costPer10000ReadingsUsd.toFixed(2)} |`,
    `| New simplified (question understanding + Answer polish + native NLG) | ${s.newSimplified.totalProviderCallsFor8Cases} | ${s.newSimplified.averageLatencyMs} ms | ${s.newSimplified.averageRelevance} | ${s.newSimplified.averageTraditionalCorrectness} | ${s.newSimplified.averageNarrativePassRate} | $${s.newSimplified.costPer10000ReadingsUsd.toFixed(2)} |`,
    "",
    "Relevance = fraction of the structured question terms (subject phrase, temporal context, timeframe, alternatives) present in the answer. Traditional correctness = all visible card names correspond to drawn cards. Narrative pass = no banned generic prose and minimum answer/reading length.",
    "",
    "## Per-case results",
    "",
    "| Case | New calls | New latency | New relevance | Old default relevance | Old editorial relevance | Old editorial calls |",
    "| --- | ---: | ---: | ---: | ---: | ---: | ---: |",
    ...results.map((r) => `| ${r.id} | ${r.new.providerCalls} | ${r.new.totalLatencyMs} ms | ${r.new.quality.relevance.toFixed(2)} | ${r.oldDefault?.quality?.relevance?.toFixed(2) ?? "-"} | ${r.oldEditorial?.quality?.relevance?.toFixed(2) ?? "-"} | ${r.oldEditorial?.providerCalls ?? "-"} |`),
    "",
  ];
  writeFileSync(OUTPUT_MD, `${lines.join("\n")}\n`);
  console.log(JSON.stringify({ mode: report.mode, summary: s }, null, 2));
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
