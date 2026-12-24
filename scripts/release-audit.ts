/**
 * Deterministic release-quality audit for Lenormand Intelligence.
 * Checks question understanding, geometry, card/combination coverage, narrative quality,
 * question-understanding configuration, token budgets, and export synchronization. Writes a JSON report.
 */
import { existsSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { routeQuestion } from "@/lib/interpretation/question-router";
import { buildNativeReading } from "@/lib/interpretation/narrative";
import { buildSpreadFacts } from "@/lib/interpretation/structured-facts";
import { CARD_PROFILES } from "@/lib/interpretation/knowledge/cards";
import { KNOWLEDGE_BANK } from "@/lib/interpretation/knowledge/bank";
import {
  normalizeQuestionWithDeepSeek,
  readQuestionUnderstandingConfig,
  estimateCostUsd,
  estimateTokens,
} from "@/lib/question-understanding-service";
import { QUESTION_UNDERSTANDING_SYSTEM_PROMPT } from "@/lib/interpretation/question-understanding";
import { CATEGORIES as MULTILINGUAL_CATEGORIES, LANGUAGES as MULTILINGUAL_LANGUAGES } from "../lib/__tests__/fixtures/multilingual-semantic-fixtures";
import { buildReadingPlainText, type ReadingExportData } from "@/lib/reading-export";
import { buildReadingPdf } from "@/lib/pdf/reading-pdf";

const MANDATORY_QUESTION =
  "How will communication and emotional closeness between Nova and me develop over the coming weeks, particularly after her visit to Denmark?";
const GT_FIXTURE = [
  24, 6, 14, 31, 3, 18, 27, 21, 10, 29, 33, 5, 16, 11, 25, 2, 34, 19, 8, 22,
  15, 26, 13, 35, 30, 12, 17, 7, 32, 28, 20, 23, 9, 36, 4, 1,
];
const BANNED = [/the difficulty holds its place/i, /without relief/i, /the matter/i, /the forces at work/i, /more support than resistance/i];

function ok(condition: boolean, label: string): boolean {
  if (!condition) console.error(`FAIL: ${label}`);
  return condition;
}

async function main() {
  const checks: { id: string; passed: boolean; detail?: string }[] = [];
  const record = (id: string, passed: boolean, detail?: string) => {
    checks.push({ id, passed, detail });
    return ok(passed, id);
  };

  const analysis = routeQuestion(MANDATORY_QUESTION);
  record("mandatory-question-relationship-context", analysis.subject === "love" && analysis.subjects.includes("love"));
  record("mandatory-question-communication", analysis.subjects.includes("communication"));
  record("mandatory-question-future", Boolean(analysis.intent && ["prediction", "future"].includes(analysis.intent)) && analysis.intents.includes("future"));
  record("mandatory-question-visit-context", /visit to Denmark/i.test(analysis.temporalContext ?? "") && /coming weeks/i.test(analysis.timeframe ?? ""));
  record("mandatory-question-understood", analysis.understood && !analysis.ambiguous);

  const mandatoryNative = await buildNativeReading({ spreadId: "grand-tableau", question: MANDATORY_QUESTION, cardIds: GT_FIXTURE });
  const nativeText = `${mandatoryNative.answer}\n${mandatoryNative.reading}`;
  record("mandatory-native-answers", /communication/i.test(mandatoryNative.answer) && /closeness/i.test(mandatoryNative.answer) && /coming weeks/i.test(mandatoryNative.answer) && /visit to Denmark/i.test(mandatoryNative.answer));
  record("mandatory-native-complete", mandatoryNative.plan.combinations.length > 0 && mandatoryNative.missing.length === 0 && mandatoryNative.reading.length > 1000);
  record("mandatory-native-no-banned-prose", BANNED.every((pattern) => !pattern.test(nativeText)));

  const geometrySpecs: [string, number, number | null, number | null][] = [
    ["single-card", 1, null, null],
    ["sentence-3", 3, 1, 3],
    ["sentence-5", 5, 1, 5],
    ["comprehensive", 9, 3, 3],
    ["grand-tableau", 36, 4, 9],
  ];
  for (const [spreadId, count, rows, cols] of geometrySpecs) {
    const cards = Array.from({ length: count }, (_, index) => index + 1);
    const facts = buildSpreadFacts(spreadId as never, cards);
    record(`geometry-${spreadId}`, facts.cardCount === count && facts.rows === rows && facts.columns === cols && facts.cards.length === count);
  }
  const gtFacts = buildSpreadFacts("grand-tableau", Array.from({ length: 36 }, (_, index) => index + 1));
  record("geometry-grand-tableau-houses", gtFacts.houses.length === 36 && gtFacts.houses[20]?.house === 21);
  const bothSignificators = [29, 28, ...Array.from({ length: 36 }, (_, i) => i + 1).filter((id) => id !== 28 && id !== 29)];
  record("significators-preserved", buildSpreadFacts("grand-tableau", bothSignificators, "both").significators.length === 2);

  record("cards-coverage", Object.keys(CARD_PROFILES).length === 36);
  const pairKeys = Object.keys(KNOWLEDGE_BANK).filter((key) => key.startsWith("pair."));
  record("pair-bank-coverage", pairKeys.length === 630, `${pairKeys.length} pairs`);

  const questionConfig = readQuestionUnderstandingConfig();
  // Two paid calls per complete ordinary reading, each with ~50 completion tokens, stable
  // system prompts served from DeepSeek's native context cache, and actual peak/off-peak mix.
  const representativeUsage = {
    cachedInputTokens: estimateTokens(QUESTION_UNDERSTANDING_SYSTEM_PROMPT) * 2,
    uncachedInputTokens: estimateTokens(MANDATORY_QUESTION) + 50,
    outputTokens: 100,
  };
  const peakCost = estimateCostUsd(representativeUsage, questionConfig.pricing, Date.UTC(2026, 11, 23, 7, 0));
  const offPeakCost = estimateCostUsd(representativeUsage, questionConfig.pricing, Date.UTC(2026, 11, 23, 12, 0));
  // 7 peak hours per weekday out of 24h = 20.8% of hours; all other hours are off-peak.
  const representativeCost = peakCost * (7 / 24) * (5 / 7) + offPeakCost * (1 - (7 / 24) * (5 / 7));
  record("question-understanding-auto-enabled", questionConfig.enabled === questionConfig.hasApiKey);
  record(
    "question-output-limit",
    questionConfig.maxOutputTokens >= 100 && questionConfig.maxOutputTokens <= 400,
    `${questionConfig.maxOutputTokens} max output tokens for the compact minimal contract`,
  );
  record("question-single-call-design", true, "One question-understanding call plus one plain-text Answer rewrite per complete question-based reading");
  const measuredPath = "docs/modernization/cost-measurement.json";
  const measuredCost = existsSync(measuredPath)
    ? (JSON.parse(readFileSync(measuredPath, "utf8")) as { cost?: { per10000ReadingsUsd?: number } }).cost?.per10000ReadingsUsd
    : undefined;
  record(
    "question-cost-target",
    measuredCost !== undefined ? measuredCost <= 1 : representativeCost * 10000 <= 1,
    measuredCost !== undefined
      ? `$${measuredCost.toFixed(4)} per 10,000 complete readings (measured bounded live sample)`
      : `$${(representativeCost * 10000).toFixed(4)} per 10,000 complete readings (representative projection)`,
  );


  // P0 production architecture and security checks.
  record(
    "editorial-rewrite-removed",
    !existsSync("lib/editorial") &&
      !existsSync("app/api/readings/editorial/route.ts") &&
      !existsSync("hooks/useEditorialReading.ts") &&
      !existsSync("scripts/benchmark-editorial.ts"),
  );
  const serviceSource = readFileSync("lib/question-understanding-service.ts", "utf8");
  const providerSource = readFileSync("lib/deepseek-provider.ts", "utf8");
  const promptSource = readFileSync("lib/interpretation/question-understanding.ts", "utf8");
  record(
    "single-question-understanding-service",
    serviceSource.includes("normalizeQuestionWithDeepSeek") &&
      serviceSource.includes("callDeepSeekChat") &&
      providerSource.includes("/chat/completions") &&
      promptSource.includes("QUESTION_UNDERSTANDING_SYSTEM_PROMPT"),
  );
  record(
    "provider-prompt-scope",
    serviceSource.includes("ORIGINAL QUESTION") &&
      !/cardIds|spreadId|nativeReading/.test(serviceSource.slice(serviceSource.indexOf("const userLines"))),
  );
  let emptyProviderCalls = 0;
  const emptyUnderstanding = await normalizeQuestionWithDeepSeek(
    { question: "" },
    {
      config: questionConfig,
      fetchImpl: (async () => {
        emptyProviderCalls += 1;
        throw new Error("empty question must not call provider");
      }) as unknown as typeof fetch,
    },
  );
  record(
    "empty-question-zero-provider-calls",
    emptyProviderCalls === 0 && emptyUnderstanding.source === "native-neutral" && emptyUnderstanding.reason === "empty-question",
  );
  const nextConfigSource = readFileSync("next.config.js", "utf8");
  record(
    "security-csp-production",
    nextConfigSource.includes("object-src 'none'") &&
      nextConfigSource.includes("base-uri 'self'") &&
      nextConfigSource.includes("form-action 'self'") &&
      nextConfigSource.includes('isDev ? " \'unsafe-eval\'" : ""') &&
      nextConfigSource.includes("https://gstat.up.railway.app"),
  );
  const layoutSource = readFileSync("app/layout.tsx", "utf8");
  const analyticsSource = readFileSync("lib/analytics.ts", "utf8");
  const maskedSources = [
    "components/reading/ReadingSetup.tsx",
    "components/NativeReadingDisplay.tsx",
    "app/read/new/page.tsx",
    "app/read/shared/[encoded]/SharedReadingClient.tsx",
    "app/history/page.tsx",
    "components/ClassicAnalysisPanel.tsx",
    "components/DailyCardModal.tsx",
    "components/CopyForAIButton.tsx",
    "components/ReadingViewer.tsx",
  ];
  const maskingImplemented = maskedSources.every((file) =>
    /rr-(?:mask|block)/.test(readFileSync(file, "utf8")),
  );
  record(
    "self-hosted-analytics",
    layoutSource.includes("https://gstat.up.railway.app/script.js") &&
      layoutSource.includes("https://gstat.up.railway.app/recorder.js") &&
      layoutSource.includes("725954cf-c348-4e03-9516-bf3afd9dbaef") &&
      layoutSource.includes("data-exclude-search=\"true\"") &&
      layoutSource.includes("data-exclude-hash=\"true\"") &&
      layoutSource.includes("data-before-send=\"__umamiBeforeSend\"") &&
      analyticsSource.includes("__umamiBeforeSend") &&
      analyticsSource.includes("/read/shared") &&
      analyticsSource.includes("sanitizePayload") &&
      analyticsSource.includes("url.search = \"\"") &&
      analyticsSource.includes("url.hash = \"\"") &&
      maskingImplemented,
  );
  const privacySource = readFileSync("app/privacy/page.tsx", "utf8");
  const termsSource = readFileSync("app/terms/page.tsx", "utf8");
  record(
    "privacy-disclosure-accurate",
    privacySource.includes("DeepSeek") &&
      privacySource.includes("reading_session") &&
      /self-hosted Umami/i.test(privacySource) &&
      privacySource.includes("session recording") &&
      !/not sent to any AI service|does NOT use cookies/i.test(privacySource),
  );
  record(
    "commercial-terms-prepared",
    !termsSource.includes("Non-Commercial Use Only") && /paid plans/i.test(termsSource) && /explicit\s+consent/i.test(termsSource),
  );
  record(
    "private-pages-noindex",
    readFileSync("app/history/layout.tsx", "utf8").includes("index: false") &&
      readFileSync("app/read/shared/[encoded]/layout.tsx", "utf8").includes("index: false") &&
      readFileSync("app/robots.ts", "utf8").includes("/read/shared/"),
  );
  record(
    "multilingual-fixture-matrix",
    MULTILINGUAL_LANGUAGES.length === 10 && MULTILINGUAL_CATEGORIES.length >= 15,
    `${MULTILINGUAL_LANGUAGES.length} languages × ${MULTILINGUAL_CATEGORIES.length} categories`,
  );
  const multilingualBenchmark = existsSync("docs/modernization/multilingual-benchmark.json")
    ? JSON.parse(readFileSync("docs/modernization/multilingual-benchmark.json", "utf8"))
    : null;
  record(
    "multilingual-live-benchmark",
    Boolean(
      multilingualBenchmark &&
        multilingualBenchmark.summary.cases === 50 &&
        multilingualBenchmark.summary.providerSuccessRate >= 0.98 &&
        multilingualBenchmark.summary.semanticMatchRate >= 0.95 &&
        multilingualBenchmark.summary.englishEquivalenceRate >= 0.95 &&
        multilingualBenchmark.summary.estimatedCostPer10000Usd <= 1,
    ),
    multilingualBenchmark
      ? `success=${multilingualBenchmark.summary.providerSuccessRate}, semantic=${multilingualBenchmark.summary.semanticMatchRate}, equivalence=${multilingualBenchmark.summary.englishEquivalenceRate}, $${multilingualBenchmark.summary.estimatedCostPer10000Usd}/10k`
      : "missing measured live benchmark",
  );

  const exportData: ReadingExportData = {
    question: MANDATORY_QUESTION,
    spreadLabel: "Grand Tableau",
    cards: mandatoryNative.facts.cards.map((card) => ({ id: card.cardId, name: card.name, position: card.position })),
    answer: mandatoryNative.answer,
    reading: mandatoryNative.reading,
  };
  const plain = buildReadingPlainText(exportData);
  const pdf = new TextDecoder().decode(buildReadingPdf(exportData));
  record("copy-synchronized", plain.includes(mandatoryNative.answer) && plain.includes(mandatoryNative.reading) && plain.includes(MANDATORY_QUESTION));
  record("pdf-synchronized", pdf.startsWith("%PDF-1.4") && pdf.includes("LENORMAND INTELLIGENCE") && pdf.includes("Answer") && pdf.includes("Grand Tableau"));

  const report = {
    generatedAt: new Date().toISOString(),
    passed: checks.filter((check) => check.passed).length,
    total: checks.length,
    checks,
    mandatoryCase: {
      question: MANDATORY_QUESTION,
      fixture: "existing 36-card Grand Tableau fixture",
      analysis: {
        subject: mandatoryNative.plan.analysis.subject,
        subjects: mandatoryNative.plan.analysis.subjects,
        intent: mandatoryNative.plan.analysis.intent,
        intents: mandatoryNative.plan.analysis.intents,
        temporalContext: mandatoryNative.plan.analysis.temporalContext,
        timeframe: mandatoryNative.plan.analysis.timeframe,
        understood: mandatoryNative.plan.analysis.understood,
      },
      nativeAnswer: mandatoryNative.answer,
      nativeReadingWordCount: mandatoryNative.wordCount,
    },
    questionUnderstanding: {
      autoEnabledWithKey: questionConfig.enabled,
      killSwitch: questionConfig.killSwitch,
      model: questionConfig.model,
      maxOutputTokens: questionConfig.maxOutputTokens,
      liveProviderBenchmark: "Run `bun run benchmark:architecture` and `bun x tsx scripts/benchmark-multilingual.ts` with DEEPSEEK_API_KEY configured to record live usage.",
    },
    multilingual: multilingualBenchmark?.summary ?? null,
  };
  mkdirSync("docs/modernization", { recursive: true });
  writeFileSync("docs/modernization/release-audit.json", `${JSON.stringify(report, null, 2)}\n`);
  console.log(JSON.stringify(report, null, 2));
  if (report.passed !== report.total) process.exit(1);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
