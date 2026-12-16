/**
 * Deterministic release-quality audit for Lenormand Intelligence.
 * Checks question understanding, geometry, card/combination coverage, narrative quality,
 * editorial validation, token budgets, and export synchronization. Writes a JSON report.
 */
import { writeFileSync, mkdirSync } from "node:fs";
import { routeQuestion } from "@/lib/interpretation/question-router";
import { buildNativeReading } from "@/lib/interpretation/narrative";
import { buildSpreadFacts } from "@/lib/interpretation/structured-facts";
import { CARD_PROFILES } from "@/lib/interpretation/knowledge/cards";
import { KNOWLEDGE_BANK } from "@/lib/interpretation/knowledge/bank";
import { readEditorialConfig, estimateCostUsd } from "@/lib/editorial/config";
import { buildEditorialBrief } from "@/lib/editorial/brief";
import { validateEditorialResponse } from "@/lib/editorial/validation";
import { buildReadingPlainText, type ReadingExportData } from "@/lib/reading-export";
import { buildReadingPdf } from "@/lib/pdf/reading-pdf";

const MANDATORY_QUESTION =
  "How will communication and emotional closeness between Mahican and me develop over the coming weeks, particularly after her visit to Denmark?";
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
  record("mandatory-native-complete", mandatoryNative.plan.coverage.selected > 0 && mandatoryNative.missing.length === 0 && mandatoryNative.reading.length > 1000);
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

  const editorialConfig = readEditorialConfig();
  const brief = buildEditorialBrief(
    {
      question: MANDATORY_QUESTION,
      spreadId: "grand-tableau",
      cardIds: GT_FIXTURE,
      native: {
        answer: mandatoryNative.answer,
        reading: mandatoryNative.reading,
        direction: mandatoryNative.plan.direction,
        subjects: mandatoryNative.plan.analysis.subjects,
        intents: mandatoryNative.plan.analysis.intents,
        temporalContext: mandatoryNative.plan.analysis.temporalContext ?? null,
        timeframe: mandatoryNative.plan.analysis.timeframe ?? null,
      },
    },
    editorialConfig.maxInputTokens,
  );
  const targetCost = estimateCostUsd(brief.inputTokens, 160, editorialConfig.pricing);
  record("editorial-brief-budget", brief.withinBudget && brief.inputTokens <= 850, `${brief.inputTokens} input tokens`);
  record("editorial-output-limit", editorialConfig.maxOutputTokens <= 200, `${editorialConfig.maxOutputTokens} max output tokens`);
  record("editorial-cost-target", targetCost * 100 < 0.01, `$${(targetCost * 100).toFixed(6)} per 100 at configured rates`);
  record("editorial-brief-grounding", brief.user.includes(MANDATORY_QUESTION) && brief.user.includes("KEY RELATIONSHIPS") && brief.user.includes("NATIVE ANSWER") && brief.user.includes("NATIVE READING"));
  const smallBrief = buildEditorialBrief(
    {
      question: "Will communication improve?",
      spreadId: "sentence-3",
      cardIds: [27, 24, 33],
      native: {
        answer: "Yes, communication opens with warmth and a clear next step.",
        reading: "Letter opens with a written message, Heart brings warmth, and Key closes with an opening.",
      },
    },
    editorialConfig.maxInputTokens,
  );
  const invented = validateEditorialResponse(
    { answer: "The Tower decides the outcome here.", reading: "The spread opens with a clear message and closes with a decision." },
    smallBrief,
  );
  record("editorial-validation-rejects-undrawn-card", !invented.ok);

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
    editorial: {
      enabledByDefault: false,
      configuredEnabled: editorialConfig.enabled,
      model: editorialConfig.model,
      inputTokensMeasured: brief.inputTokens,
      maxInputTokens: editorialConfig.maxInputTokens,
      maxOutputTokens: editorialConfig.maxOutputTokens,
      estimatedCostPer100AtTarget: Number((targetCost * 100).toFixed(6)),
      liveProviderBenchmark: "Run `bun run benchmark:editorial` with BENCHMARK_LIVE=1 and a configured server-side key to record real provider usage.",
    },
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
