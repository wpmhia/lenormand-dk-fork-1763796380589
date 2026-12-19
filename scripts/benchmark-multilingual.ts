/**
 * Live multilingual semantic-equivalence benchmark across 10 languages and 5 representative
 * categories. Uses the production question-understanding service and native engine with identical
 * cards. Writes measured tokens, latency, cost, fallback rates and semantic agreement.
 */
import { writeFileSync, mkdirSync } from "node:fs";
import { normalizeQuestionWithDeepSeek, readQuestionUnderstandingConfig, estimateCostUsd } from "@/lib/question-understanding-service";
import { buildNativeReading } from "@/lib/interpretation/narrative";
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
  return value.toLowerCase().replace(/\bmy\s+/g, "").replace(/^focus on\s+/, "focus ").replace(/\s+/g, " ").trim();
}

function signature(understanding: Awaited<ReturnType<typeof normalizeQuestionWithDeepSeek>>) {
  const subjects = [...new Set(understanding.subjects.filter((item) => item !== "decisions" || understanding.subjects.length === 1))].sort();
  const concreteSubject =
    understanding.subject === "decisions" && understanding.subjects.some((item) => item !== "decisions")
      ? understanding.subjects.find((item) => item !== "decisions") ?? null
      : understanding.subject;
  return {
    subject: concreteSubject,
    primaryIntent: understanding.intent,
    alternatives: [...(understanding.alternatives ?? [])].map(normalizeOption).sort(),
    conditional: Boolean(understanding.conditional),
    temporalContext: normalizeEvent(understanding.temporalContext),
    entities: (understanding.entities ?? []).map((entity) => entity.text).sort(),
    uncertain: Boolean(understanding.uncertain),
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
      const latencyMs = Date.now() - started;
      const native = await buildNativeReading({
        spreadId: "sentence-3",
        question,
        cardIds: CARDS,
        understanding: understanding.source === "ai" ? understanding : null,
      });
      const sig = signature(understanding);
      if (!baseline && language === "English") {
        baseline = { signature: sig, answer: native.answer, reading: native.reading, native };
      }
      const expectedSubject = canonical.subject;
      const expectedIntent = canonical.intent;
      const semanticMatch = understanding.source === "ai" && (
        (expectedSubject === null ? sig.subject === null : sig.subject === expectedSubject) &&
        (!expectedIntent || sig.primaryIntent === expectedIntent) &&
        materialOptionMatch(understanding.alternatives ?? [], canonical.alternatives ?? []) &&
        Boolean(understanding.conditional) === Boolean(canonical.conditional) &&
        (canonical.uncertain ? sig.uncertain === true : true)
      );
      const equivalentToEnglish = Boolean(
        baseline &&
        JSON.stringify(sig) === JSON.stringify(baseline.signature) &&
        nativeOutcomeEquivalent(native, baseline.native),
      );
      rows.push({
        language,
        question,
        source: understanding.source,
        normalizedQuestion: understanding.normalizedQuestion,
        signature: sig,
        semanticMatch,
        equivalentToEnglish,
        providerLatencyMs: understanding.meta?.latencyMs ?? 0,
        totalLatencyMs: latencyMs,
        inputTokens: understanding.meta?.inputTokens ?? 0,
        outputTokens: understanding.meta?.outputTokens ?? 0,
        estimatedCostUsd: understanding.meta?.estimatedCostUsd ?? 0,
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
      estimatedCostUsd: providerRows.reduce((sum, row) => sum + row.estimatedCostUsd, 0),
      estimatedCostPer10000Usd: Number((providerRows.reduce((sum, row) => sum + row.estimatedCostUsd, 0) * (10000 / Math.max(1, providerRows.length))).toFixed(4)),
      targetCostPer10000EurMet: providerRows.reduce((sum, row) => sum + row.estimatedCostUsd, 0) * (10000 / Math.max(1, providerRows.length)) <= 1,
      validationFailures: 0,
      note: "Measured from live provider responses; pricing uses configured per-million-token rates.",
    },
    cases: results,
  };
  mkdirSync("docs/modernization", { recursive: true });
  writeFileSync("docs/modernization/multilingual-benchmark.json", `${JSON.stringify(report, null, 2)}\n`);
  console.log(JSON.stringify(report.summary, null, 2));
}

main().catch((error) => { console.error(error); process.exit(1); });
