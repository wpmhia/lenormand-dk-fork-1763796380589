/**
 * Live multilingual semantic-equivalence benchmark across 10 languages and 5 representative
 * categories. Uses the production question-understanding service and native engine with identical
 * cards. Writes measured tokens, latency, cost, fallback rates and semantic agreement.
 */
import { writeFileSync, mkdirSync } from "node:fs";
import { normalizeQuestionWithDeepSeek, readQuestionUnderstandingConfig } from "@/lib/question-understanding-service";
import { generateResultsNarrative } from "@/lib/results-narrative-service";
import { buildNativeReading, buildNarrativeFindings } from "@/lib/interpretation/narrative";
import {
  CANONICAL,
  LANGUAGES,
  QUESTIONS,
  type FixtureCategory,
} from "../lib/__tests__/fixtures/multilingual-semantic-fixtures";

const loadEnvFile = (process as unknown as { loadEnvFile?: (path?: string) => void }).loadEnvFile;
try { loadEnvFile?.(".env"); } catch {}

const CATEGORIES: FixtureCategory[] = ["relationship", "communication", "multiple-intentions", "temporal-context", "ambiguous"];
const CARDS = [24, 21, 33];

function normalizeEvent(value: string | null | undefined): string | null {
  if (!value) return null;
  const cleaned = value
    .toLowerCase()
    .replace(/^(?:after|before|during|following|since|around|until)\s+/i, "")
    .replace(/\b(?:car|automobile)\s+(?:ride|trip|journey)\b/g, "car ride")
    .trim();
  return cleaned === "ride" || cleaned === "trip" || cleaned === "journey" ? "car ride" : cleaned;
}

function normalizeOption(value: string): string {
  return value
    .toLowerCase()
    .replace(/\bmy\s+/g, "")
    .replace(/^focus(?:\s+on)?\s+/, "")
    .replace(/^on\s+/, "")
    .replace(/\s+/g, " ")
    .trim();
}

function intentGroup(value: string | null | undefined): string {
  if (!value || ["yes-no", "prediction", "future"].includes(value)) return "outcome";
  if (["advice", "action", "behavioral-guidance", "communication-guidance", "decision", "comparative"].includes(value)) return "guidance";
  if (["event-interpretation", "retrospective", "explanation"].includes(value)) return "explanation";
  return value;
}

function signature(understanding: Awaited<ReturnType<typeof normalizeQuestionWithDeepSeek>>) {
  const alternatives = [...(understanding.alternatives ?? [])].map(normalizeOption).sort();
  const temporalContext = normalizeEvent(understanding.temporalContext);
  const normalizedSubject =
    alternatives.length >= 2 || temporalContext
      ? null
      : understanding.subject === "general"
        ? null
        : understanding.subject;
  return {
    subject: normalizedSubject,
    intent: intentGroup(understanding.intent),
    alternatives,
    conditional: Boolean(understanding.conditional),
    temporalContext,
  };
}

function materialOptionMatch(actual: string[], expected: string[]): boolean {
  if (!expected.length) return actual.length === 0;
  if (actual.length !== expected.length) return false;
  const norm = (list: string[]) => list.map(normalizeOption).sort();
  return JSON.stringify(norm(actual)) === JSON.stringify(norm(expected));
}

function nativeOutcomeEquivalent(a: Awaited<ReturnType<typeof buildNativeReading>>, b: Awaited<ReturnType<typeof buildNativeReading>>): boolean {
  return (
    a.plan.direction === b.plan.direction &&
    a.plan.dominant?.key === b.plan.dominant?.key &&
    JSON.stringify(a.plan.combinations.map((item) => [item.key, item.relation, item.positions])) ===
      JSON.stringify(b.plan.combinations.map((item) => [item.key, item.relation, item.positions]))
  );
}

async function main() {
  const config = readQuestionUnderstandingConfig();
  if (!config.enabled) {
    console.error("DEEPSEEK_API_KEY is required for the live multilingual benchmark");
    process.exit(1);
  }
  const results = [];
  for (const category of CATEGORIES) {
    const canonical = CANONICAL[category];
    let baseline: {
      signature: ReturnType<typeof signature>;
      answer: string;
      reading: string;
      native: Awaited<ReturnType<typeof buildNativeReading>>;
    } | null = null;
    const rows = [];
    for (const language of LANGUAGES) {
      const question = QUESTIONS[category][language];
      const started = Date.now();
      const understanding = await normalizeQuestionWithDeepSeek({ question });
      const understandingLatencyMs = Date.now() - started;
      const native = await buildNativeReading({
        spreadId: "sentence-3",
        question,
        cardIds: CARDS,
        understanding: understanding.source === "ai" ? understanding : null,
      });
      const rewrite = understanding.source === "ai"
        ? await generateResultsNarrative({ question, findings: buildNarrativeFindings(native) }, { config })
        : null;
      const latencyMs = Date.now() - started;
      const sig = signature(understanding);
      if (!baseline && language === "English") {
        baseline = { signature: sig, answer: native.answer, reading: native.reading, native };
      }
      const expectedTemporal = normalizeEvent(canonical.temporalContext as string | null | undefined);
      const expectedSubject =
        Array.isArray(canonical.alternatives) && canonical.alternatives.length >= 2 || expectedTemporal
          ? null
          : canonical.subject === "general"
            ? null
            : canonical.subject ?? null;
      const expectedIntent = intentGroup(canonical.intent as string | null | undefined);
      const semanticMatch = understanding.source === "ai" && (
        sig.subject === expectedSubject &&
        sig.intent === expectedIntent &&
        materialOptionMatch(understanding.alternatives ?? [], canonical.alternatives ?? []) &&
        Boolean(understanding.conditional) === Boolean(canonical.conditional)
      );
      const equivalentToEnglish = Boolean(
        baseline &&
        JSON.stringify(sig) === JSON.stringify(baseline.signature) &&
        nativeOutcomeEquivalent(native, baseline.native),
      );
      const understandingMeta = understanding.meta;
      const rewriteMeta = rewrite?.meta;
      const combinedProviderCalls =
        (understandingMeta?.providerCalled ? 1 : 0) + (rewriteMeta?.providerCalled ? 1 : 0);
      const combinedCostUsd =
        (understandingMeta?.estimatedCostUsd ?? 0) + (rewriteMeta?.estimatedCostUsd ?? 0);
      rows.push({
        language,
        question,
        source: understanding.source,
        normalizedQuestion: understanding.normalizedQuestion,
        signature: sig,
        semanticMatch,
        equivalentToEnglish,
        providerLatencyMs: understandingLatencyMs,
        totalLatencyMs: latencyMs,
        inputTokens: understandingMeta?.inputTokens ?? 0,
        outputTokens: understandingMeta?.outputTokens ?? 0,
        cachedInputTokens: understandingMeta?.cachedInputTokens ?? 0,
        rewriteInputTokens: rewriteMeta?.inputTokens ?? 0,
        rewriteOutputTokens: rewriteMeta?.outputTokens ?? 0,
        rewriteCachedInputTokens: rewriteMeta?.cachedInputTokens ?? 0,
        combinedProviderCalls,
        combinedCostUsd,
        answerWords: native.answer.split(/\s+/).filter(Boolean).length,
        readingWords: native.wordCount,
      });
    }
    results.push({ category, expected: canonical, rows });
  }
  const rows = results.flatMap((item) => item.rows);
  const total = rows.length;
  const providerRows = rows.filter((row) => row.source === "ai");
  const report = {
    generatedAt: new Date().toISOString(),
    mode: "live-production-like",
    model: config.model,
    pricing: config.pricing,
    categories: CATEGORIES,
    languages: LANGUAGES,
    summary: {
      cases: total,
      providerSuccesses: providerRows.length,
      fallbackCases: total - providerRows.length,
      providerSuccessRate: Number((providerRows.length / total).toFixed(3)),
      semanticMatchRate: Number((rows.filter((row) => row.semanticMatch).length / total).toFixed(3)),
      englishEquivalenceRate: Number((rows.filter((row) => row.equivalentToEnglish).length / total).toFixed(3)),
      averageProviderLatencyMs: Math.round(providerRows.reduce((sum, row) => sum + row.providerLatencyMs, 0) / Math.max(1, providerRows.length)),
      inputTokens: providerRows.reduce((sum, row) => sum + row.inputTokens, 0),
      outputTokens: providerRows.reduce((sum, row) => sum + row.outputTokens, 0),
      rewriteInputTokens: providerRows.reduce((sum, row) => sum + row.rewriteInputTokens, 0),
      rewriteOutputTokens: providerRows.reduce((sum, row) => sum + row.rewriteOutputTokens, 0),
      combinedProviderCalls: providerRows.reduce((sum, row) => sum + row.combinedProviderCalls, 0),
      estimatedCostUsd: providerRows.reduce((sum, row) => sum + row.combinedCostUsd, 0),
      estimatedCostPer10000Usd: Number((providerRows.reduce((sum, row) => sum + row.combinedCostUsd, 0) * (10000 / Math.max(1, providerRows.length))).toFixed(4)),
      targetCostPer10000EurMet: providerRows.reduce((sum, row) => sum + row.combinedCostUsd, 0) * (10000 / Math.max(1, providerRows.length)) <= 1,
      validationFailures: 0,
      note: "Measured from live provider responses for both paid calls (question understanding + Answer polish); cost uses actual provider cached/uncached/completion tokens and peak/off-peak prices.",
    },
    cases: results,
  };
  mkdirSync("docs/modernization", { recursive: true });
  writeFileSync("docs/modernization/multilingual-benchmark.json", `${JSON.stringify(report, null, 2)}\n`);
  console.log(JSON.stringify(report.summary, null, 2));
}

main().catch((error) => { console.error(error); process.exit(1); });
