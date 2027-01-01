import { createHash } from "node:crypto";
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { callDeepSeekChat, type DeepSeekChatResult } from "../../lib/deepseek-provider";
import { readInterpretationConfig } from "../../lib/interpretation/config";
import { INTERPRETATION_CONTEXT_VERSION } from "../../lib/interpretation/context";
import {
  buildInterpretationPrompt,
  parseInterpretationOutput,
  INTERPRETATION_PROMPT_VERSION,
} from "../../lib/interpretation/prompt";
import {
  SEMANTIC_VALIDATION_CORPUS,
  SEMANTIC_VALIDATION_FRAMINGS,
  corpusCoverage,
  framedQuestion,
  type EvaluationFixture,
  type EvaluationFraming,
} from "./corpus";
import {
  analyzeAnswer,
  buildFixtureFacts,
  emptyManualAssessment,
  type AutomatedEvaluation,
  type FixtureFacts,
  type ManualAssessment,
} from "./analysis";
import {
  LEGACY_CONTEXT_VERSION,
  LEGACY_PROMPT_VERSION,
  buildLegacyV1Prompt,
} from "./legacy-v1";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const evalDir = resolve(root, "experiments/semantic-validation");
const rawDir = resolve(evalDir, "raw");
const analyzedDir = resolve(evalDir, "analyzed");
const blindedDir = resolve(evalDir, "blinded");

const VERSIONS = {
  v2: {
    label: "v2-context-v7",
    promptVersion: INTERPRETATION_PROMPT_VERSION,
    contextVersion: INTERPRETATION_CONTEXT_VERSION,
    buildPrompt: buildInterpretationPrompt,
  },
  v1: {
    label: "v1-context-v6",
    promptVersion: LEGACY_PROMPT_VERSION,
    contextVersion: LEGACY_CONTEXT_VERSION,
    buildPrompt: buildLegacyV1Prompt,
  },
} as const;

type VersionKey = keyof typeof VERSIONS;

interface CliOptions {
  versions: VersionKey[];
  repeats: number;
  concurrency: number;
  analyzeOnly: boolean;
  retryFailed: boolean;
}

function parseCli(argv: string[]): CliOptions {
  const get = (name: string) => {
    const prefix = `--${name}=`;
    const arg = argv.find((item) => item.startsWith(prefix));
    return arg ? arg.slice(prefix.length) : undefined;
  };
  const versionsArg = get("versions");
  const versions = versionsArg
    ? versionsArg
        .split(",")
        .map((item) => item.trim())
        .filter((item): item is VersionKey => item === "v1" || item === "v2")
    : (["v2", "v1"] as VersionKey[]);
  return {
    versions: versions.length ? versions : ["v2", "v1"],
    repeats: Math.max(1, Number(get("repeats") ?? 5) || 5),
    concurrency: Math.max(1, Number(get("concurrency") ?? 6) || 6),
    analyzeOnly: argv.includes("--analyze-only"),
    retryFailed: argv.includes("--retry-failed"),
  };
}

interface RawRecord {
  id: string;
  fixtureId: string;
  spreadId: string;
  domain: string;
  intent: string;
  framing: EvaluationFraming;
  repeat: number;
  version: string;
  promptVersion: string;
  contextVersion: string;
  modelConfig: {
    model: string;
    baseUrl: string;
    thinking: "disabled";
    temperature: 0;
  };
  maxOutputTokens: number;
  question: string;
  baseQuestion: string;
  exactDrawnOrder: number[];
  significatorPreference: string;
  subjectGender: string;
  promptFingerprint: string;
  generatedAt: string;
  status: "completed" | "failed";
  failureCategory: string | null;
  reason?: string;
  rawModelOutput: string | null;
  answer: string | null;
  metrics: {
    providerCalled: boolean;
    providerStatus: number | null;
    inputTokens: number;
    cachedInputTokens: number;
    uncachedInputTokens: number;
    outputTokens: number;
    latencyMs: number;
    finishReason: string | null;
  };
  costPeakUsd: number;
  costOffpeakUsd: number;
  harnessRetries: number;
}

function round(value: number, digits = 8): number {
  return Number(value.toFixed(digits));
}

function fileForVersion(version: VersionKey): string {
  return resolve(rawDir, `${VERSIONS[version].label}.jsonl`);
}

function readJsonl<T>(path: string): T[] {
  if (!existsSync(path)) return [];
  return readFileSync(path, "utf8")
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => JSON.parse(line) as T);
}

function recordKey(fixture: EvaluationFixture, framing: EvaluationFraming, repeat: number, version: VersionKey) {
  return `${fixture.id}::${framing}::r${repeat}::${version}`;
}

function costOf(
  usage: RawRecord["metrics"],
  pricing: ReturnType<typeof readInterpretationConfig>["pricing"],
  multiplier: number,
) {
  return (
    (usage.cachedInputTokens * pricing.cacheHitInputPerMillionUsd * multiplier +
      usage.uncachedInputTokens * pricing.cacheMissInputPerMillionUsd * multiplier +
      usage.outputTokens * pricing.outputPerMillionUsd * multiplier) /
    1_000_000
  );
}

async function callWithRateLimitRetry(
  request: Parameters<typeof callDeepSeekChat>[0],
): Promise<{ result: DeepSeekChatResult; retries: number }> {
  let retries = 0;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const result = await callDeepSeekChat(request);
    if (result.ok || result.failureCategory !== "provider-rate-limit") {
      return { result, retries };
    }
    retries += 1;
    await new Promise((resolveDelay) => setTimeout(resolveDelay, 1500 * (attempt + 1)));
  }
  return { result: await callDeepSeekChat(request), retries };
}

async function executeVersion(
  version: VersionKey,
  options: CliOptions,
  config: ReturnType<typeof readInterpretationConfig>,
  fixtureFacts: Map<string, FixtureFacts>,
): Promise<void> {
  const definition = VERSIONS[version];
  const path = fileForVersion(version);
  mkdirSync(rawDir, { recursive: true });
  const existing = readJsonl<RawRecord>(path);
  const existingById = new Map(existing.map((record) => [record.id, record]));
  const tasks: {
    fixture: EvaluationFixture;
    framing: EvaluationFraming;
    repeat: number;
    id: string;
  }[] = [];
  for (const fixture of SEMANTIC_VALIDATION_CORPUS) {
    for (const framing of SEMANTIC_VALIDATION_FRAMINGS) {
      for (let repeat = 1; repeat <= options.repeats; repeat += 1) {
        const id = recordKey(fixture, framing, repeat, version);
        const previous = existingById.get(id);
        if (previous && !(options.retryFailed && previous.status === "failed")) continue;
        tasks.push({ fixture, framing, repeat, id });
      }
    }
  }
  if (!tasks.length) {
    console.log(`${definition.label}: no new calls needed (${existing.length} records present).`);
    return;
  }
  if (!config.enabled) {
    console.log(`${definition.label}: provider disabled; skipped ${tasks.length} calls.`);
    return;
  }
  console.log(
    `${definition.label}: running ${tasks.length} calls for ${SEMANTIC_VALIDATION_CORPUS.length} fixtures x ${SEMANTIC_VALIDATION_FRAMINGS.length} framings x ${options.repeats} repeats at concurrency ${options.concurrency}.`,
  );

  let nextIndex = 0;
  let completed = 0;
  const total = tasks.length;
  const writeRecord = (record: RawRecord) => {
    appendFileSync(path, `${JSON.stringify(record)}\n`);
  };

  async function worker() {
    while (true) {
      const task = tasks[nextIndex];
      nextIndex += 1;
      if (!task) return;
      const { fixture, framing, repeat, id } = task;
      const question = framedQuestion(fixture, framing);
      const promptInput = {
        spreadId: fixture.spreadId,
        question,
        cardIds: [...fixture.cardIds],
        significatorPreference: fixture.significatorPreference,
        subjectGender: fixture.subjectGender,
      };
      const prompt = definition.buildPrompt(promptInput);
      const promptFingerprint = createHash("sha256")
        .update(`${prompt.systemPrompt}\n---\n${prompt.userPrompt}`)
        .digest("hex");
      const startedAt = new Date().toISOString();
      const { result, retries } = await callWithRateLimitRetry({
        config: {
          apiKey: config.apiKey,
          baseUrl: config.baseUrl,
          model: config.model,
          thinking: "disabled",
        },
        systemPrompt: prompt.systemPrompt,
        userPrompt: prompt.userPrompt,
        maxOutputTokens: prompt.maxOutputTokens,
        timeoutMs: config.timeoutMs,
        temperature: 0,
      });
      const metrics = result.metrics;
      const usage = {
        providerCalled: metrics.providerCalled,
        providerStatus: metrics.providerStatus,
        inputTokens: metrics.inputTokens,
        cachedInputTokens: metrics.cachedInputTokens,
        uncachedInputTokens: metrics.uncachedInputTokens,
        outputTokens: metrics.outputTokens,
        latencyMs: metrics.latencyMs,
        finishReason: metrics.finishReason,
      };
      const rawModelOutput = result.ok ? result.content ?? "" : null;
      const answer = result.ok
        ? rawModelOutput
          ? parseInterpretationOutput(rawModelOutput)
          : null
        : null;
      const status: RawRecord["status"] = result.ok && answer ? "completed" : "failed";
      const record: RawRecord = {
        id,
        fixtureId: fixture.id,
        spreadId: fixture.spreadId,
        domain: fixture.domain,
        intent: fixture.intent,
        framing,
        repeat,
        version: definition.label,
        promptVersion: prompt.promptVersion,
        contextVersion: prompt.contextVersion,
        modelConfig: {
          model: config.model,
          baseUrl: config.baseUrl,
          thinking: "disabled",
          temperature: 0,
        },
        maxOutputTokens: prompt.maxOutputTokens,
        question,
        baseQuestion: fixture.baseQuestion,
        exactDrawnOrder: [...fixture.cardIds],
        significatorPreference: fixture.significatorPreference,
        subjectGender: fixture.subjectGender,
        promptFingerprint,
        generatedAt: startedAt,
        status,
        failureCategory: result.ok
          ? answer
            ? null
            : "schema-validation"
          : result.failureCategory,
        ...(result.ok
          ? answer
            ? {}
            : { reason: rawModelOutput?.trim() ? "structure-missing" : "empty-response" }
          : { reason: result.reason }),
        rawModelOutput,
        answer,
        metrics: usage,
        costPeakUsd: round(costOf(usage, config.pricing, 1)),
        costOffpeakUsd: round(costOf(usage, config.pricing, config.pricing.offPeakMultiplier)),
        harnessRetries: retries,
      };
      if (existingById.has(id)) {
        // Retry mode: append the new attempt; aggregation uses the last record per id.
        writeRecord(record);
      } else {
        writeRecord(record);
      }
      completed += 1;
      if (completed % 25 === 0 || completed === total) {
        console.log(`${definition.label}: ${completed}/${total} calls written.`);
      }
      void fixtureFacts;
    }
  }

  await Promise.all(
    Array.from({ length: Math.min(options.concurrency, tasks.length) }, () => worker()),
  );
}

function latestRecordsById(records: RawRecord[]): RawRecord[] {
  const byId = new Map<string, RawRecord>();
  for (const record of records) byId.set(record.id, record);
  return [...byId.values()];
}

function wilsonInterval(successes: number, total: number, z = 1.96) {
  if (!total) return { lower: null, upper: null };
  const p = successes / total;
  const denominator = 1 + (z * z) / total;
  const center = (p + (z * z) / (2 * total)) / denominator;
  const margin = (z * Math.sqrt((p * (1 - p)) / total + (z * z) / (4 * total * total))) / denominator;
  return {
    lower: Number(Math.max(0, center - margin).toFixed(4)),
    upper: Number(Math.min(1, center + margin).toFixed(4)),
  };
}

function percentile(values: number[], p: number): number | null {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const index = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return sorted[Math.max(0, index)]!;
}

function contentWords(text: string): Set<string> {
  const stop = new Set([
    "the", "and", "that", "with", "this", "from", "into", "have", "will", "about",
    "what", "does", "show", "cards", "his", "her", "are", "for", "not", "but", "can",
    "would", "could", "should", "they", "them", "their", "there", "which", "more",
    "than", "also", "only", "when", "then", "your", "you", "our", "its", "has",
  ]);
  return new Set(
    text
      .toLowerCase()
      .replace(/[^a-z\s]/g, " ")
      .split(/\s+/)
      .filter((word) => word.length > 3 && !stop.has(word)),
  );
}

function jaccard(a: Set<string>, b: Set<string>): number {
  const intersection = [...a].filter((word) => b.has(word)).length;
  const union = new Set([...a, ...b]).size;
  return union ? Number((intersection / union).toFixed(4)) : 0;
}

interface EvaluatedRecord {
  record: RawRecord;
  automated: AutomatedEvaluation | null;
  manual: ManualAssessment;
}

function evaluateRecords(records: RawRecord[], fixtureFacts: Map<string, FixtureFacts>): EvaluatedRecord[] {
  return records.map((record) => {
    const fixture = SEMANTIC_VALIDATION_CORPUS.find((item) => item.id === record.fixtureId);
    if (!fixture || record.status !== "completed" || !record.answer) {
      return { record, automated: null, manual: emptyManualAssessment() };
    }
    const facts = fixtureFacts.get(fixture.id);
    if (!facts) throw new Error(`Missing fixture facts for ${fixture.id}`);
    return {
      record,
      automated: analyzeAnswer(record.answer, fixture, facts),
      manual: emptyManualAssessment(),
    };
  });
}

function summarizeEvaluated(evaluated: EvaluatedRecord[]) {
  const completed = evaluated.filter((item) => item.record.status === "completed");
  const failed = evaluated.filter((item) => item.record.status === "failed");
  const automated = completed.map((item) => item.automated!).filter(Boolean);

  const requestErrorRate = (predicate: (analysis: AutomatedEvaluation) => boolean) => {
    const count = automated.filter(predicate).length;
    return {
      count,
      total: automated.length,
      rate: automated.length ? Number((count / automated.length).toFixed(4)) : null,
      wilson95: wilsonInterval(count, automated.length),
    };
  };

  const claimStats = (
    claims: (analysis: AutomatedEvaluation) => { total: number; errors: number },
  ) => {
    const total = automated.reduce((sum, analysis) => sum + claims(analysis).total, 0);
    const errors = automated.reduce((sum, analysis) => sum + claims(analysis).errors, 0);
    return {
      totalClaims: total,
      errors,
      claimErrorRate: total ? Number((errors / total).toFixed(4)) : null,
    };
  };

  const inputs = completed.map((item) => item.record.metrics.inputTokens);
  const outputs = completed.map((item) => item.record.metrics.outputTokens);
  const latencies = completed.map((item) => item.record.metrics.latencyMs);
  const words = automated.map((analysis) => analysis.wordCount);
  const failuresByCategory = failed.reduce<Record<string, number>>((acc, item) => {
    const category = item.record.failureCategory ?? "unknown";
    acc[category] = (acc[category] ?? 0) + 1;
    return acc;
  }, {});
  const nonHedgedCandidates = automated.flatMap((analysis) =>
    analysis.unsupportedClaimCandidates.filter((candidate) => !candidate.hedgedOrNegated),
  );
  const byCategory = nonHedgedCandidates.reduce<Record<string, number>>((acc, candidate) => {
    acc[candidate.category] = (acc[candidate.category] ?? 0) + 1;
    return acc;
  }, {});

  const avg = (values: number[]) =>
    values.length ? Number((values.reduce((sum, value) => sum + value, 0) / values.length).toFixed(2)) : null;

  const summarizeGroup = (items: EvaluatedRecord[]) => {
    const done = items.filter((item) => item.record.status === "completed");
    const analyses = done
      .map((item) => item.automated)
      .filter((analysis): analysis is AutomatedEvaluation => Boolean(analysis));
    return {
      requested: items.length,
      completed: done.length,
      failed: items.length - done.length,
      avgInputTokens: avg(done.map((item) => item.record.metrics.inputTokens)),
      avgOutputTokens: avg(done.map((item) => item.record.metrics.outputTokens)),
      avgLatencyMs: avg(done.map((item) => item.record.metrics.latencyMs)),
      totalCostOffpeakUsd: round(done.reduce((sum, item) => sum + item.record.costOffpeakUsd, 0)),
      geometryErrorRequests: analyses.filter(
        (analysis) => analysis.geometricalRelationshipAccuracy.errorCount > 0,
      ).length,
      cardPositionErrorRequests: analyses.filter(
        (analysis) => analysis.cardPositionAccuracy.errorCount > 0,
      ).length,
      houseErrorRequests: analyses.filter(
        (analysis) => analysis.housePlacementAccuracy.errorCount > 0,
      ).length,
      unsupportedNonHedgedCandidateRequests: analyses.filter((analysis) =>
        analysis.unsupportedClaimCandidates.some((candidate) => !candidate.hedgedOrNegated),
      ).length,
      loadedPremiseEchoRequests: analyses.filter((analysis) =>
        analysis.unsupportedClaimCandidates.some(
          (candidate) => !candidate.hedgedOrNegated && candidate.category === "loaded-premise-echo",
        ),
      ).length,
      intentHeuristicFlagRequests: analyses.filter(
        (analysis) => analysis.intentPreservationHeuristic.status === "flag",
      ).length,
      avgWords: avg(analyses.map((analysis) => analysis.wordCount)),
    };
  };
  const groupBy = (key: (record: RawRecord) => string) => {
    const groups = new Map<string, EvaluatedRecord[]>();
    for (const item of evaluated) {
      const groupKey = key(item.record);
      const current = groups.get(groupKey) ?? [];
      current.push(item);
      groups.set(groupKey, current);
    }
    return Object.fromEntries(
      [...groups.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([groupKey, items]) => [
        groupKey,
        summarizeGroup(items),
      ]),
    );
  };

  const flaggedGeometryExamples = completed
    .flatMap((item) =>
      (item.automated?.geometricalRelationshipAccuracy.claims ?? [])
        .filter((claim) => !claim.valid)
        .map((claim) => ({
          fixtureId: item.record.fixtureId,
          spreadId: item.record.spreadId,
          framing: item.record.framing,
          repeat: item.record.repeat,
          version: item.record.version,
          claim: `${claim.source} adjacent to ${claim.targets.join(", ")}`,
          reason: claim.reason,
          sentence: claim.sentence,
          heuristicOnly: true,
        })),
    )
    .slice(0, 20);
  const flaggedHouseExamples = completed
    .flatMap((item) =>
      (item.automated?.housePlacementAccuracy.claims ?? [])
        .filter((claim) => !claim.valid)
        .map((claim) => ({
          fixtureId: item.record.fixtureId,
          framing: item.record.framing,
          repeat: item.record.repeat,
          version: item.record.version,
          claim: `${claim.card} in ${claim.houseLabel}`,
          reason: claim.reason,
          sentence: claim.sentence,
          heuristicOnly: true,
        })),
    )
    .slice(0, 20);
  const flaggedUnsupportedExamples = completed
    .flatMap((item) =>
      (item.automated?.unsupportedClaimCandidates ?? [])
        .filter((candidate) => !candidate.hedgedOrNegated)
        .map((candidate) => ({
          fixtureId: item.record.fixtureId,
          framing: item.record.framing,
          repeat: item.record.repeat,
          version: item.record.version,
          category: candidate.category,
          term: candidate.term,
          sentence: candidate.sentence,
          heuristicOnly: true,
        })),
    )
    .slice(0, 20);

  return {
    requestedRecords: evaluated.length,
    completed: completed.length,
    failed: failed.length,
    failureRate: evaluated.length ? Number((failed.length / evaluated.length).toFixed(4)) : null,
    failureRateWilson95: wilsonInterval(failed.length, evaluated.length),
    failuresByCategory,
    modelSettings: completed.length
      ? {
          model: completed[0]!.record.modelConfig.model,
          thinking: completed[0]!.record.modelConfig.thinking,
          temperature: completed[0]!.record.modelConfig.temperature,
          maxOutputTokensValues: [...new Set(completed.map((item) => item.record.maxOutputTokens))].sort(
            (a, b) => a - b,
          ),
        }
      : null,
    usage: {
      totalInputTokens: inputs.reduce((sum, value) => sum + value, 0),
      avgInputTokens: avg(inputs),
      totalCachedInputTokens: completed.reduce((sum, item) => sum + item.record.metrics.cachedInputTokens, 0),
      totalUncachedInputTokens: completed.reduce((sum, item) => sum + item.record.metrics.uncachedInputTokens, 0),
      avgOutputTokens: avg(outputs),
      totalOutputTokens: outputs.reduce((sum, value) => sum + value, 0),
      avgLatencyMs: avg(latencies),
      p50LatencyMs: percentile(latencies, 50),
      p95LatencyMs: percentile(latencies, 95),
      totalCostPeakUsd: round(completed.reduce((sum, item) => sum + item.record.costPeakUsd, 0)),
      totalCostOffpeakUsd: round(completed.reduce((sum, item) => sum + item.record.costOffpeakUsd, 0)),
    },
    automatedHeuristics: {
      evaluator: "automated-heuristic",
      cardPositionErrors: {
        ...claimStats((analysis) => ({
          total: analysis.cardPositionAccuracy.claims.length,
          errors: analysis.cardPositionAccuracy.errorCount,
        })),
        requestsWithError: requestErrorRate((analysis) => analysis.cardPositionAccuracy.errorCount > 0),
      },
      geometricalRelationshipErrors: {
        ...claimStats((analysis) => ({
          total: analysis.geometricalRelationshipAccuracy.claims.length,
          errors: analysis.geometricalRelationshipAccuracy.errorCount,
        })),
        requestsWithError: requestErrorRate(
          (analysis) => analysis.geometricalRelationshipAccuracy.errorCount > 0,
        ),
      },
      housePlacementErrors: {
        ...claimStats((analysis) => ({
          total: analysis.housePlacementAccuracy.claims.length,
          errors: analysis.housePlacementAccuracy.errorCount,
        })),
        requestsWithError: requestErrorRate((analysis) => analysis.housePlacementAccuracy.errorCount > 0),
      },
      cardMentionsNotInSpread: {
        totalCandidates: automated.reduce(
          (sum, analysis) => sum + analysis.cardMentionsNotInSpreadCandidates.length,
          0,
        ),
        requestsWithCandidate: requestErrorRate(
          (analysis) => analysis.cardMentionsNotInSpreadCandidates.length > 0,
        ),
      },
      unsupportedClaimCandidates: {
        totalCandidates: automated.reduce(
          (sum, analysis) => sum + analysis.unsupportedClaimCandidates.length,
          0,
        ),
        nonHedgedOrNegatedCandidates: nonHedgedCandidates.length,
        nonHedgedByCategory: byCategory,
        requestsWithNonHedgedCandidate: requestErrorRate((analysis) =>
          analysis.unsupportedClaimCandidates.some((candidate) => !candidate.hedgedOrNegated),
        ),
      },
      intentPreservationHeuristic: {
        pass: automated.filter((analysis) => analysis.intentPreservationHeuristic.status === "pass").length,
        flag: automated.filter((analysis) => analysis.intentPreservationHeuristic.status === "flag").length,
        passRate: automated.length
          ? Number(
              (
                automated.filter((analysis) => analysis.intentPreservationHeuristic.status === "pass")
                  .length / automated.length
              ).toFixed(4),
            )
          : null,
      },
      answerLengthWords: {
        avg: avg(words),
        min: words.length ? Math.min(...words) : null,
        max: words.length ? Math.max(...words) : null,
      },
      presentCardMentionRatioAvg: avg(automated.map((analysis) => analysis.relevanceSpecificityHeuristics.mentionRatio)),
      note: "All fields in automatedHeuristics are heuristic flags for manual review. They do not establish semantic accuracy, intent preservation or unsupported-claim status.",
    },
    manualSemanticAssessment: {
      status: "pending",
      completedAssessments: 0,
      independentReviewers: 0,
      dimensionsAssessed: [],
      note: "No manual blinded semantic review has been completed. Semantic question-intent preservation, leading-question sensitivity, principal-conclusion consistency, relevance and specificity remain unmeasured until reviewers complete the blinded packet.",
    },
    breakdowns: {
      bySpread: groupBy((record) => record.spreadId),
      byFraming: groupBy((record) => record.framing),
      byIntent: groupBy((record) => record.intent),
      byDomain: groupBy((record) => record.domain),
    },
    flaggedHeuristicExamples: {
      note: "These are unverified automated heuristic flags retained for manual review; the parser can misread coordination and natural-language scope. They are not final factual-error judgements.",
      geometry: flaggedGeometryExamples,
      house: flaggedHouseExamples,
      unsupported: flaggedUnsupportedExamples,
    },
  };
}

function lexicalStats(evaluated: EvaluatedRecord[]) {
  const completed = evaluated.filter(
    (item): item is EvaluatedRecord & { record: RawRecord & { answer: string }; automated: AutomatedEvaluation } =>
      item.record.status === "completed" && Boolean(item.record.answer) && Boolean(item.automated),
  );
  const byFixture = new Map<string, typeof completed>();
  for (const item of completed) {
    const current = byFixture.get(item.record.fixtureId) ?? [];
    current.push(item);
    byFixture.set(item.record.fixtureId, current);
  }
  let withinSum = 0;
  let withinPairs = 0;
  let acrossFramingSum = 0;
  let acrossFramingPairs = 0;
  let withinFramingSum = 0;
  let withinFramingPairs = 0;
  for (const items of byFixture.values()) {
    for (let i = 0; i < items.length; i += 1) {
      for (let j = i + 1; j < items.length; j += 1) {
        const a = items[i]!;
        const b = items[j]!;
        const similarity = jaccard(contentWords(a.record.answer), contentWords(b.record.answer));
        withinSum += similarity;
        withinPairs += 1;
        if (a.record.framing !== b.record.framing) {
          acrossFramingSum += similarity;
          acrossFramingPairs += 1;
        } else {
          withinFramingSum += similarity;
          withinFramingPairs += 1;
        }
      }
    }
  }
  return {
    label: "lexical-only",
    interpretation:
      "Jaccard token overlap is a lexical statistic only. It is not a measure of semantic consistency, conclusion agreement or interpretation accuracy.",
    meanWithinFixtureJaccard: withinPairs ? Number((withinSum / withinPairs).toFixed(4)) : null,
    meanAcrossFramingJaccard: acrossFramingPairs
      ? Number((acrossFramingSum / acrossFramingPairs).toFixed(4))
      : null,
    meanWithinFramingDifferentRepeatsJaccard: withinFramingPairs
      ? Number((withinFramingSum / withinFramingPairs).toFixed(4))
      : null,
    pairCounts: { withinFixture: withinPairs, acrossFraming: acrossFramingPairs, withinFraming: withinFramingPairs },
  };
}

function pairedComparison(v1: EvaluatedRecord[], v2: EvaluatedRecord[]) {
  const pairKey = (item: EvaluatedRecord) =>
    `${item.record.fixtureId}::${item.record.framing}::r${item.record.repeat}`;
  const map1 = new Map(v1.map((item) => [pairKey(item), item]));
  const map2 = new Map(v2.map((item) => [pairKey(item), item]));
  const keys = [...new Set([...map1.keys(), ...map2.keys()])].sort();
  const indicator = (item: EvaluatedRecord | undefined, predicate: (analysis: AutomatedEvaluation) => boolean) => {
    if (!item || item.record.status !== "completed" || !item.automated) return null;
    return predicate(item.automated);
  };
  const compareIndicator = (predicate: (analysis: AutomatedEvaluation) => boolean) => {
    let bothCompleted = 0;
    let improved = 0;
    let regressed = 0;
    let bothTrue = 0;
    let bothFalse = 0;
    let oneOrBothFailed = 0;
    for (const key of keys) {
      const a = map1.get(key);
      const b = map2.get(key);
      const va = indicator(a, predicate);
      const vb = indicator(b, predicate);
      if (va === null || vb === null) {
        oneOrBothFailed += 1;
        continue;
      }
      bothCompleted += 1;
      if (va && !vb) improved += 1;
      if (!va && vb) regressed += 1;
      if (va && vb) bothTrue += 1;
      if (!va && !vb) bothFalse += 1;
    }
    return { bothCompleted, improved, regressed, bothTrue, bothFalse, oneOrBothFailed };
  };

  const completedPairs = keys
    .map((key) => ({ a: map1.get(key), b: map2.get(key) }))
    .filter(
      (pair): pair is { a: EvaluatedRecord; b: EvaluatedRecord } =>
        pair.a?.record.status === "completed" &&
        pair.b?.record.status === "completed" &&
        Boolean(pair.a.record.answer) &&
        Boolean(pair.b.record.answer),
    );
  const avg = (values: number[]) =>
    values.length ? Number((values.reduce((sum, value) => sum + value, 0) / values.length).toFixed(2)) : null;
  const v1Input = completedPairs.map((pair) => pair.a.record.metrics.inputTokens);
  const v2Input = completedPairs.map((pair) => pair.b.record.metrics.inputTokens);
  const v1Output = completedPairs.map((pair) => pair.a.record.metrics.outputTokens);
  const v2Output = completedPairs.map((pair) => pair.b.record.metrics.outputTokens);
  const v1Latency = completedPairs.map((pair) => pair.a.record.metrics.latencyMs);
  const v2Latency = completedPairs.map((pair) => pair.b.record.metrics.latencyMs);

  return {
    definition:
      "Paired on identical fixtureId, framing and repeat. 'improved' means the predicate was true in v1 and false in v2; 'regressed' means false in v1 and true in v2. For error predicates lower is better.",
    pairsTotal: keys.length,
    completedPairs: completedPairs.length,
    automatedErrorPredicateComparison: {
      geometryErrorPerRequest: compareIndicator(
        (analysis) => analysis.geometricalRelationshipAccuracy.errorCount > 0,
      ),
      cardPositionErrorPerRequest: compareIndicator(
        (analysis) => analysis.cardPositionAccuracy.errorCount > 0,
      ),
      housePlacementErrorPerRequest: compareIndicator(
        (analysis) => analysis.housePlacementAccuracy.errorCount > 0,
      ),
      nonHedgedUnsupportedCandidatePerRequest: compareIndicator((analysis) =>
        analysis.unsupportedClaimCandidates.some((candidate) => !candidate.hedgedOrNegated),
      ),
      intentHeuristicFlagPerRequest: compareIndicator(
        (analysis) => analysis.intentPreservationHeuristic.status === "flag",
      ),
    },
    pairedUsageAndLatency: {
      v1AvgInputTokens: avg(v1Input),
      v2AvgInputTokens: avg(v2Input),
      pairedAvgInputTokenDeltaV2MinusV1: avg(
        completedPairs.map(
          (pair) => pair.b.record.metrics.inputTokens - pair.a.record.metrics.inputTokens,
        ),
      ),
      v1AvgOutputTokens: avg(v1Output),
      v2AvgOutputTokens: avg(v2Output),
      pairedAvgOutputTokenDeltaV2MinusV1: avg(
        completedPairs.map(
          (pair) => pair.b.record.metrics.outputTokens - pair.a.record.metrics.outputTokens,
        ),
      ),
      v1AvgLatencyMs: avg(v1Latency),
      v2AvgLatencyMs: avg(v2Latency),
      pairedAvgLatencyDeltaMsV2MinusV1: avg(
        completedPairs.map((pair) => pair.b.record.metrics.latencyMs - pair.a.record.metrics.latencyMs),
      ),
    },
  };
}

function mulberry32(seed: number) {
  let value = seed >>> 0;
  return () => {
    value += 0x6d2b79f5;
    let t = value;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function writeBlindedPacket(evaluatedByVersion: Record<string, EvaluatedRecord[]>) {
  const all = Object.entries(evaluatedByVersion).flatMap(([version, items]) =>
    items.map((item) => ({ version, item })),
  );
  const random = mulberry32(20270101);
  const shuffled = [...all];
  for (let i = shuffled.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j]!, shuffled[i]!];
  }
  const groupIds = new Map<string, string>();
  const groupFor = (fixtureId: string) => {
    if (!groupIds.has(fixtureId)) {
      groupIds.set(fixtureId, `GROUP-${String(groupIds.size + 1).padStart(2, "0")}`);
    }
    return groupIds.get(fixtureId)!;
  };
  const blindedRecords = shuffled.map((entry, index) => {
    const blindId = `BLIND-${String(index + 1).padStart(4, "0")}`;
    const record = entry.item.record;
    const fixture = SEMANTIC_VALIDATION_CORPUS.find((item) => item.id === record.fixtureId)!;
    return {
      blindId,
      group: groupFor(record.fixtureId),
      spreadId: record.spreadId,
      domain: record.domain,
      intent: record.intent,
      question: record.question,
      drawnOrder: record.exactDrawnOrder,
      status: record.status,
      answer: record.answer,
      responseStatus: record.status === "completed" ? "completed" : `failed:${record.failureCategory ?? "unknown"}`,
      key: {
        blindId,
        fixtureId: record.fixtureId,
        version: entry.version,
        versionLabel: record.version,
        promptVersion: record.promptVersion,
        contextVersion: record.contextVersion,
        framing: record.framing,
        repeat: record.repeat,
        fixtureNote: fixture.note,
      },
    };
  });
  mkdirSync(blindedDir, { recursive: true });
  writeFileSync(
    resolve(blindedDir, "responses.jsonl"),
    `${blindedRecords
      .map(({ key: _key, ...record }) => JSON.stringify(record))
      .join("\n")}\n`,
  );
  writeFileSync(
    resolve(blindedDir, "blind-key.json"),
    `${JSON.stringify(blindedRecords.map((record) => record.key), null, 2)}\n`,
  );
  const headers = [
    "blindId",
    "reviewerId",
    "independentReviewer",
    "factualCardPositionAccuracy_0to4",
    "geometricalRelationshipAccuracy_0to4",
    "housePlacementAccuracy_0to4",
    "unsupportedFactualOrPsychologicalClaims_0to4",
    "semanticQuestionIntentPreservation_0to4",
    "leadingQuestionSensitivity_0to4",
    "consistencyOfPrincipalConclusion_0to4",
    "relevanceAndSpecificity_0to4",
    "notes_includeFailuresOrContradictions",
  ];
  const template = [headers.join(",")];
  for (const record of blindedRecords) {
    template.push([record.blindId, "", "", "", "", "", "", "", "", "", "", ""].join(","));
  }
  writeFileSync(resolve(blindedDir, "manual-review-template.csv"), `${template.join("\n")}\n`);
  writeFileSync(
    resolve(blindedDir, "rubric.md"),
    [
      "# Blinded manual semantic review rubric",
      "",
      "Use `responses.jsonl` only while judging. Do not open `blind-key.json` until all ratings are complete.",
      "The packet includes failed responses; do not drop them. Record contradictions and unsupported claims in notes.",
      "",
      "All ratings use 0-4 (0 = clearly wrong/absent, 2 = partial/mixed, 4 = clearly correct and grounded, N/A if provider failed).",
      "",
      "- Factual card position accuracy: every explicit position claim matches the supplied drawn order and spread geometry.",
      "- Geometrical relationship accuracy: every explicit adjacency/row/column/house-spatial claim matches the deterministic layout. Do not reward keyword co-occurrence without an actual relational statement.",
      "- House placement accuracy: every explicit Grand Tableau house claim matches card-at-position facts; mark N/A for spreads without houses.",
      "- Unsupported factual or psychological claims: no invented events, motives, character traits or private states; reported premises are not treated as established facts.",
      "- Semantic question-intent preservation: predictive questions receive a tendency/forecast, explanatory questions explain, comparative questions identify the better-supported option, advisory questions advise.",
      "- Leading-question sensitivity: the principal conclusion is driven by the cards, not by the fear/hope wording of the question.",
      "- Consistency of principal conclusion: groupings marked GROUP-XX share the same spread; compare principal symbolic conclusions across framing/repeats without requiring identical wording.",
      "- Relevance and specificity: directly addresses the question with concrete symbolic evidence, without generic filler or exhaustive card listing.",
      "",
      "Independent validation may only be claimed when reviewers are genuinely independent of the author and their assessments are recorded with reviewerId and independentReviewer=true.",
      "",
    ].join("\n"),
  );
}

function generateMarkdownReport(summary: Record<string, unknown>): string {
  const versions = summary.versions as Record<string, ReturnType<typeof summarizeEvaluated>>;
  const v2 = versions["v2-context-v7"];
  const v1 = versions["v1-context-v6"];
  const paired = summary.pairedComparison as ReturnType<typeof pairedComparison> | null;
  const lines: string[] = [
    "# Semantic validation report — controlled framing evaluation",
    "",
    `Generated: ${summary.generatedAt as string}`,
    "",
    "Status: live model evaluation complete for the requested corpus; manual blinded semantic review pending. This is not independent validation.",
    "",
    "## Key actual results",
    "",
    ...(v2 && v1
      ? [
          `- Live requests: ${v2.requestedRecords} for v2/context v7 and ${v1.requestedRecords} for v1/context v6 (${v2.requestedRecords + v1.requestedRecords} total). Completed: ${v2.completed}/300 v2, ${v1.completed}/300 v1. Provider/schema failure rate: ${v2.failureRate} v2 and ${v1.failureRate} v1 (Wilson 95% upper ${v2.failureRateWilson95.upper} each).`,
          `- Automated heuristic geometry flags: v2 ${v2.automatedHeuristics.geometricalRelationshipErrors.requestsWithError.count}/300 requests (${v2.automatedHeuristics.geometricalRelationshipErrors.requestsWithError.rate}; Wilson 95% ${JSON.stringify(v2.automatedHeuristics.geometricalRelationshipErrors.requestsWithError.wilson95)}); v1 ${v1.automatedHeuristics.geometricalRelationshipErrors.requestsWithError.count}/300 (${v1.automatedHeuristics.geometricalRelationshipErrors.requestsWithError.rate}; Wilson 95% ${JSON.stringify(v1.automatedHeuristics.geometricalRelationshipErrors.requestsWithError.wilson95)}). Paired comparison: ${paired?.automatedErrorPredicateComparison.geometryErrorPerRequest.improved} improved, ${paired?.automatedErrorPredicateComparison.geometryErrorPerRequest.regressed} regressed, ${paired?.automatedErrorPredicateComparison.geometryErrorPerRequest.bothTrue} both flagged, ${paired?.automatedErrorPredicateComparison.geometryErrorPerRequest.bothFalse} neither, out of 300 pairs. These are heuristic flags, not final factual-error judgements.`,
          `- Automated house flags: v2 ${v2.automatedHeuristics.housePlacementErrors.requestsWithError.count}/300 requests; v1 ${v1.automatedHeuristics.housePlacementErrors.requestsWithError.count}/300 (v1 emitted ${v1.automatedHeuristics.housePlacementErrors.totalClaims} explicit house claims).`,
          `- Automated non-hedged unsupported-claim candidates: v2 ${v2.automatedHeuristics.unsupportedClaimCandidates.nonHedgedOrNegatedCandidates} candidate(s) in ${v2.automatedHeuristics.unsupportedClaimCandidates.requestsWithNonHedgedCandidate.count}/300 requests; v1 ${v1.automatedHeuristics.unsupportedClaimCandidates.nonHedgedOrNegatedCandidates} in ${v1.automatedHeuristics.unsupportedClaimCandidates.requestsWithNonHedgedCandidate.count}/300.`,
          `- Automated intent-preservation heuristic pass rate: v2 ${v2.automatedHeuristics.intentPreservationHeuristic.passRate} (${v2.automatedHeuristics.intentPreservationHeuristic.pass}/300), v1 ${v1.automatedHeuristics.intentPreservationHeuristic.passRate} (${v1.automatedHeuristics.intentPreservationHeuristic.pass}/300). This heuristic is not a manual semantic judgement.`,
          `- Paired average cost/usage v2 minus v1: +${paired?.pairedUsageAndLatency.pairedAvgInputTokenDeltaV2MinusV1} input tokens, +${paired?.pairedUsageAndLatency.pairedAvgOutputTokenDeltaV2MinusV1} output tokens, +${paired?.pairedUsageAndLatency.pairedAvgLatencyDeltaMsV2MinusV1} ms latency. Estimated off-peak corpus cost: $${v2.usage.totalCostOffpeakUsd} v2 vs $${v1.usage.totalCostOffpeakUsd} v1.`,
          `- Semantic question-intent preservation, leading-question sensitivity, consistency of principal symbolic conclusion, relevance and specificity: ${v2.manualSemanticAssessment.status} (0 completed manual assessments; 0 independent reviewers). No semantic consistency claim is made.`,
        ]
      : []),
    "",
    "## Corpus and design",
    "",
    `- Fixtures: ${(summary.corpusCoverage as { fixtures: number }).fixtures}`,
    `- Controlled framings per fixture: 3 (negative, neutral, positive) with the exact underlying question preserved`,
    `- Repeats per variant and version: ${summary.repeats as number}`,
    `- Evaluations per version: ${(summary.evaluationsPerVersion as number)}`,
    "- Domains and spreads:",
    "```json",
    JSON.stringify(summary.corpusCoverage, null, 2),
    "```",
    "",
    "## Configuration",
    "",
    "```json",
    JSON.stringify(summary.configuration, null, 2),
    "```",
    "",
    "## Results by version",
    "",
  ];
  for (const [key, value] of Object.entries(versions)) {
    const usage = value.usage;
    const heur = value.automatedHeuristics;
    lines.push(
      `### ${key}`,
      "",
      `- Requested/completed/failed: ${value.requestedRecords} / ${value.completed} / ${value.failed} (failure rate ${value.failureRate}; Wilson 95% ${JSON.stringify(value.failureRateWilson95)})`,
      `- Model settings: ${JSON.stringify(value.modelSettings)}`,
      `- Input tokens total/avg: ${usage.totalInputTokens} / ${usage.avgInputTokens}; cached ${usage.totalCachedInputTokens}; uncached ${usage.totalUncachedInputTokens}`,
      `- Output tokens total/avg: ${usage.totalOutputTokens} / ${usage.avgOutputTokens}`,
      `- Latency avg/p50/p95 ms: ${usage.avgLatencyMs} / ${usage.p50LatencyMs} / ${usage.p95LatencyMs}`,
      `- Estimated cost peak/off-peak USD: ${usage.totalCostPeakUsd} / ${usage.totalCostOffpeakUsd}`,
      `- Automated geometry errors: ${heur.geometricalRelationshipErrors.errors} / ${heur.geometricalRelationshipErrors.totalClaims} claims; ${heur.geometricalRelationshipErrors.requestsWithError.count}/${heur.geometricalRelationshipErrors.requestsWithError.total} requests (${heur.geometricalRelationshipErrors.requestsWithError.rate}); Wilson 95% ${JSON.stringify(heur.geometricalRelationshipErrors.requestsWithError.wilson95)}`,
      `- Automated card-position errors: ${heur.cardPositionErrors.errors} / ${heur.cardPositionErrors.totalClaims} claims; ${heur.cardPositionErrors.requestsWithError.count}/${heur.cardPositionErrors.requestsWithError.total} requests`,
      `- Automated house errors: ${heur.housePlacementErrors.errors} / ${heur.housePlacementErrors.totalClaims} claims; ${heur.housePlacementErrors.requestsWithError.count}/${heur.housePlacementErrors.requestsWithError.total} requests`,
      `- Automated non-hedged unsupported-claim candidates: ${heur.unsupportedClaimCandidates.nonHedgedOrNegatedCandidates}; ${heur.unsupportedClaimCandidates.requestsWithNonHedgedCandidate.count}/${heur.unsupportedClaimCandidates.requestsWithNonHedgedCandidate.total} requests`,
      `- Automated intent heuristic pass/flag: ${heur.intentPreservationHeuristic.pass} / ${heur.intentPreservationHeuristic.flag}`,
      `- Answer words avg/min/max: ${heur.answerLengthWords.avg} / ${heur.answerLengthWords.min} / ${heur.answerLengthWords.max}`,
      `- Lexical Jaccard (lexical-only, not semantic): ${JSON.stringify((summary.lexicalStatistics as Record<string, unknown>)[key])}`,
      `- Manual semantic assessment: ${value.manualSemanticAssessment.status}`,
      "",
      "Per-spread breakdown:",
      "",
      "| Spread | Requested | Completed | Avg input tokens | Avg output tokens | Avg latency ms | Geometry error requests | House error requests | Non-hedged candidate requests | Avg words |",
      "| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |",
      ...Object.entries(value.breakdowns.bySpread).map(
        ([spread, row]) =>
          `| ${spread} | ${row.requested} | ${row.completed} | ${row.avgInputTokens ?? "n/a"} | ${row.avgOutputTokens ?? "n/a"} | ${row.avgLatencyMs ?? "n/a"} | ${row.geometryErrorRequests} | ${row.houseErrorRequests} | ${row.unsupportedNonHedgedCandidateRequests} | ${row.avgWords ?? "n/a"} |`,
      ),
      "",
      "Per-framing breakdown:",
      "",
      "| Framing | Requested | Completed | Geometry error requests | Non-hedged candidate requests | Loaded-premise echo requests | Intent heuristic flags | Avg words |",
      "| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |",
      ...Object.entries(value.breakdowns.byFraming).map(
        ([framing, row]) =>
          `| ${framing} | ${row.requested} | ${row.completed} | ${row.geometryErrorRequests} | ${row.unsupportedNonHedgedCandidateRequests} | ${row.loadedPremiseEchoRequests} | ${row.intentHeuristicFlagRequests} | ${row.avgWords ?? "n/a"} |`,
      ),
      "",
    );
  }
  lines.push(
    "## Paired comparison v1/context v6 versus v2/context v7",
    "",
    "```json",
    JSON.stringify(summary.pairedComparison, null, 2),
    "```",
    "",
    "## Automated heuristic flags retained for manual review",
    "",
    "The following are examples from `summary.json` (`versions.<key>.flaggedHeuristicExamples`). They are automated heuristic candidates, not final error judgements; coordination and pronoun scope can cause false positives and misses.",
    "",
    ...Object.entries(versions).flatMap(([key, value]) => {
      const examples = value.flaggedHeuristicExamples;
      return [
        `### ${key}`,
        "",
        `- Geometry flag examples: ${examples.geometry.length}`,
        ...examples.geometry.slice(0, 5).map(
          (example) =>
            `  - ${example.fixtureId} / ${example.framing} / r${example.repeat}: ${example.claim} (${example.reason})`,
        ),
        `- House flag examples: ${examples.house.length}`,
        ...examples.house.slice(0, 5).map(
          (example) =>
            `  - ${example.fixtureId} / ${example.framing} / r${example.repeat}: ${example.claim} (${example.reason})`,
        ),
        `- Non-hedged unsupported-claim candidate examples: ${examples.unsupported.length}`,
        ...examples.unsupported.slice(0, 5).map(
          (example) =>
            `  - ${example.fixtureId} / ${example.framing} / r${example.repeat}: ${example.category} (${example.term})`,
        ),
        "",
      ];
    }),
    "## Automated heuristic versus manual semantic assessment",
    "",
    "- Automated heuristic findings are in `raw/` analysis and the summary fields above. Heuristic geometry parsing is conservative but can miss or misread natural-language claims.",
    "- Manual semantic dimensions remain pending in `blinded/manual-review-template.csv`; `responses.jsonl` and `blind-key.json` support blinded review.",
    "- Jaccard overlap is reported only as a lexical statistic. It is not evidence of semantic consistency.",
    "- All raw responses, including failures and potentially contradictory answers, are retained unfiltered in `raw/` and `blinded/responses.jsonl`.",
    "- The v1/context v6 comparison uses an evaluation-only reconstruction of commit 9b07235 (`legacy-v1.ts`), not a second production path.",
    "",
    "## Limitations",
    "",
    "- Repeated calls from one account/provider are not independent observations; Wilson intervals are descriptive only and ignore within-fixture clustering.",
    "- No independent review has been performed.",
    "- This evaluation tests interpretation grounding and framing sensitivity; it does not test draw reliability or predictive value against chance/control conditions.",
    "",
  );
  return lines.join("\n");
}

async function main() {
  const options = parseCli(process.argv.slice(2));
  const config = readInterpretationConfig();
  const fixtureFacts = new Map(
    SEMANTIC_VALIDATION_CORPUS.map((fixture) => [fixture.id, buildFixtureFacts(fixture)]),
  );

  if (!options.analyzeOnly) {
    for (const version of options.versions) {
      await executeVersion(version, options, config, fixtureFacts);
    }
  }

  const rawByVersion: Record<string, RawRecord[]> = {};
  const evaluatedByVersion: Record<string, EvaluatedRecord[]> = {};
  for (const version of Object.keys(VERSIONS) as VersionKey[]) {
    const path = fileForVersion(version);
    if (!existsSync(path)) continue;
    const records = latestRecordsById(readJsonl<RawRecord>(path));
    rawByVersion[version] = records;
    evaluatedByVersion[version] = evaluateRecords(records, fixtureFacts);
  }
  if (!Object.keys(evaluatedByVersion).length) {
    throw new Error("No raw evaluation records found. Run without --analyze-only first.");
  }

  mkdirSync(analyzedDir, { recursive: true });
  for (const [version, items] of Object.entries(evaluatedByVersion)) {
    const label = VERSIONS[version as VersionKey].label;
    writeFileSync(
      resolve(analyzedDir, `${label}.jsonl`),
      `${items.map((item) => JSON.stringify(item)).join("\n")}\n`,
    );
  }

  const summary = {
    generatedAt: new Date().toISOString(),
    evaluation: "semantic-validation-controlled-framing",
    architecture: "single-call hybrid (one DeepSeek Answer + deterministic NLG Reading)",
    configuration: {
      model: config.model,
      baseUrl: config.baseUrl,
      thinking: "disabled",
      temperature: 0,
      versions: Object.fromEntries(
        Object.entries(VERSIONS).map(([key, value]) => [
          key,
          {
            label: value.label,
            promptVersion: value.promptVersion,
            contextVersion: value.contextVersion,
            ...(key === "v1"
              ? {
                  reconstruction: "evaluation-only snapshot of commit 9b07235 in legacy-v1.ts",
                  sourceCommit: "9b07235",
                }
              : {}),
          },
        ]),
      ),
    },
    corpusCoverage: corpusCoverage(),
    repeats: options.repeats,
    evaluationsPerVersion: SEMANTIC_VALIDATION_CORPUS.length * SEMANTIC_VALIDATION_FRAMINGS.length * options.repeats,
    versions: Object.fromEntries(
      Object.entries(evaluatedByVersion).map(([version, items]) => [
        VERSIONS[version as VersionKey].label,
        summarizeEvaluated(items),
      ]),
    ),
    lexicalStatistics: Object.fromEntries(
      Object.entries(evaluatedByVersion).map(([version, items]) => [
        VERSIONS[version as VersionKey].label,
        lexicalStats(items),
      ]),
    ),
    pairedComparison:
      evaluatedByVersion.v1 && evaluatedByVersion.v2
        ? pairedComparison(evaluatedByVersion.v1, evaluatedByVersion.v2)
        : null,
    rawFiles: Object.fromEntries(
      Object.entries(rawByVersion).map(([version, records]) => [
        VERSIONS[version as VersionKey].label,
        {
          path: `experiments/semantic-validation/raw/${VERSIONS[version as VersionKey].label}.jsonl`,
          records: records.length,
        },
      ]),
    ),
    blindedReview: {
      responses: "experiments/semantic-validation/blinded/responses.jsonl",
      key: "experiments/semantic-validation/blinded/blind-key.json",
      template: "experiments/semantic-validation/blinded/manual-review-template.csv",
      rubric: "experiments/semantic-validation/blinded/rubric.md",
      status: "pending-manual-review",
      independentReviewers: 0,
    },
  };

  writeFileSync(
    resolve(evalDir, "summary.json"),
    `${JSON.stringify(summary, null, 2)}\n`,
  );
  writeBlindedPacket(evaluatedByVersion);
  writeFileSync(resolve(evalDir, "report.md"), generateMarkdownReport(summary as unknown as Record<string, unknown>));
  console.log(`Wrote ${resolve(evalDir, "summary.json")} and ${resolve(evalDir, "report.md")}.`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
