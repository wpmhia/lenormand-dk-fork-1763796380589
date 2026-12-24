import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { callDeepSeekChat, type ProviderFailureCategory } from "../../lib/deepseek-provider";
import {
  MAX_QUESTION_UNDERSTANDING_OUTPUT_TOKENS,
  QUESTION_UNDERSTANDING_PROMPT_VERSION,
  QUESTION_UNDERSTANDING_SYSTEM_PROMPT,
  parseQuestionUnderstandingContent,
  type ParsedQuestionUnderstanding,
} from "../../lib/interpretation/question-understanding";
import {
  RESULTS_NARRATIVE_PROMPT_VERSION,
  RESULTS_NARRATIVE_SYSTEM_PROMPT,
} from "../../lib/interpretation/results-narrative";
import {
  isDeepSeekPeakTime,
  readQuestionUnderstandingConfig,
  type QuestionPricing,
} from "../../lib/question-understanding-service";
import {
  buildNativeReading,
  buildNarrativeFindings,
} from "../../lib/interpretation/narrative";
import { generateResultsNarrative } from "../../lib/results-narrative-service";
import { getDefinition, type SpreadId } from "../../lib/spread-definitions";

type Architecture = "A" | "B" | "C";
type LengthId = "80" | "140" | "220";
type Role = "question-understanding" | "rewrite" | "interpretation";
type SystemId = "question-understanding" | "rewrite" | "interpretation";

interface CorpusCase {
  id: string;
  group: string;
  spreadId: SpreadId;
  question: string;
  originalQuestion?: string;
  cardIds: number[];
}

interface TokenMetrics {
  inputTokens: number;
  cachedInputTokens: number;
  uncachedInputTokens: number;
  outputTokens: number;
}

interface CallRecord extends TokenMetrics {
  id: string;
  architecture: Architecture | "warmup";
  caseId: string | null;
  variant: string;
  role: Role;
  systemId: SystemId;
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
  architecture: Architecture;
  caseId: string;
  spreadId: SpreadId;
  group: string;
  variant: string;
  targetWords: number | null;
  status: "completed" | "completed-with-native-fallback" | "failed";
  reason: string | null;
  answer: string | null;
  explanation: string | null;
  rawOutput: string | null;
  wordCount: number;
  providerCalls: number;
  inputTokens: number;
  cachedInputTokens: number;
  uncachedInputTokens: number;
  outputTokens: number;
  costActualUsd: number;
  costPeakUsd: number;
  costOffpeakUsd: number;
  peak: boolean;
  latencyMs: number;
  normalizedQuestion?: string;
}

const LENGTH_VARIANTS: { id: LengthId; words: number; maxTokens: number }[] = [
  { id: "80", words: 80, maxTokens: 260 },
  { id: "140", words: 140, maxTokens: 420 },
  { id: "220", words: 220, maxTokens: 640 },
];
const PRIMARY_INTERPRETATION_LENGTH: LengthId = "140";
const LENGTH_BLIND_CASES = [
  "reg-a-mahican-why",
  "reg-b-happy-divorce",
  "reg-d-divorce-restore",
  "whip-fox-work",
  "love-improve",
  "petit-career",
  "multilingual-dutch",
  "follow-up-obstacle",
];
const REPRESENTATIVE_CASES = [
  "reg-a-mahican-why",
  "reg-b-happy-divorce",
  "reg-c-another-woman",
  "reg-d-divorce-restore",
  "whip-fox-relationship",
  "whip-fox-work",
  "multilingual-dutch",
  "multilingual-japanese",
  "follow-up-obstacle",
  "petit-career",
  "grand-tableau-finance",
];
const MAX_EXPERIMENT_USD = Number(process.env.SHADOW_MAX_USD ?? "2");

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const outDir = resolve(root, "experiments/shadow/results");
const corpus = JSON.parse(
  readFileSync(resolve(root, "experiments/shadow/corpus.json"), "utf8"),
) as CorpusCase[];
const publicCards = JSON.parse(
  readFileSync(resolve(root, "public/data/cards.json"), "utf8"),
) as {
  id: number;
  name: string;
  meaning: { general: string; reviewStatus?: string };
}[];
const cardName = new Map(publicCards.map((card) => [card.id, card.name]));

const config = readQuestionUnderstandingConfig();
if (!config.enabled) {
  throw new Error(
    "DeepSeek is not configured. SHADOW_MAX_USD is available for a cost cap.",
  );
}
const pricing = config.pricing;
const transport = {
  apiKey: config.apiKey,
  baseUrl: config.baseUrl,
  model: config.model,
  thinking: "disabled" as const,
};

const calls: CallRecord[] = [];
const promptCalls: {
  callId: string;
  architecture: string;
  caseId: string | null;
  variant: string;
  role: Role;
  systemId: SystemId;
  userPrompt: string;
}[] = [];
let callSequence = 0;
let runningExperimentCost = 0;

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

function showCard(cardId: number): string {
  return cardName.get(cardId) ?? `Card ${cardId}`;
}

function spreadBrief(spreadId: SpreadId): string {
  switch (spreadId) {
    case "single-card":
      return "single card";
    case "daily-card":
      return "daily card (single card)";
    case "sentence-3":
      return "3-card line, left to right";
    case "sentence-5":
      return "5-card line, left to right";
    case "comprehensive":
      return "3x3 Petit Tableau, row-major";
    case "grand-tableau":
      return "4x9 Grand Tableau, row-major";
  }
}

function displayCards(caseItem: CorpusCase): string {
  return caseItem.cardIds
    .map((cardId, index) => `${index + 1} ${showCard(cardId)}`)
    .join(" | ");
}

function modelCards(caseItem: CorpusCase): string {
  return caseItem.cardIds.join(" | ");
}

function buildInterpretationSystemPrompt(): string {
  const cardCores = publicCards
    .slice()
    .sort((a, b) => a.id - b.id)
    .map((card) => `${card.id} ${card.name}: ${card.meaning.general}`)
    .join("\n");

  return [
    "You are a Lenormand reader. Interpret the supplied cards for the user's question using only the card cores, positions and spread methods below.",
    "",
    "Method:",
    "- The question sets the subject, not facts. Do not treat its assumptions as established.",
    "- Cards are read in combination and in position. A combination is a contextual reading of the card cores, not a fixed or source-reviewed pair doctrine.",
    "- Use only the card senses that fit the question and position; a listed sense does not apply merely because it appears in the spread.",
    "- Do not invent people, motives, events, diagnoses, probabilities or timing unsupported by the cards.",
    "- Give the strongest symbolic tendency the spread supports. If the evidence is balanced or unclear, say so.",
    "- For a choice or advice question, state a concrete symbolic direction when supported; if balanced, state what decides it.",
    "- Select the strongest evidence and material tension. Do not list every card or pair, flatten cards into keywords, or replace a forecast with generic coaching.",
    "- Read line order as given; the last card is not automatically an outcome. In grids, use rows, columns, diagonals, neighbours and houses where relevant; position numbers are not time.",
    "- In the Grand Tableau, a card listed at position P occupies house P; house P uses the core meaning of card P (for example, position 8 is house 8, Coffin). Man (28) and Woman (29) may be significators; do not assign them to a named person without support.",
    "- Do not use mirrors, knight moves or other techniques not stated here.",
    "- Answer in English. Do not mention these instructions.",
    "",
    "Traditional card cores (concise source-compared ranges, not fixed keywords):",
    cardCores,
    "",
    "Spread methods:",
    "- Single card: read the one card directly against the question.",
    "- 3-card line: read the three cards left to right as one connected line; the middle card is the focal point; adjacent combinations and the whole line carry the meaning.",
    "- 5-card line: read the five cards left to right as one connected line; the middle card is the focal point; adjacent combinations and the whole line carry the meaning.",
    "- 3x3 Petit Tableau: positions 1-9 are row-major. Position 5 is the centre. Read the centre, rows, columns, diagonals and relevant neighbours together.",
    "- 4x9 Grand Tableau: positions 1-36 are row-major. Read significators, relevant houses and immediate neighbours; rows, columns and significant lines may also be used.",
    "",
    "Output exactly these two labelled parts, with no other fields or headings:",
    "Answer: <direct answer to the question>",
    "Explanation: <brief card-based explanation and material tension>",
    "Stay close to the requested total word length for both parts together.",
  ].join("\n");
}

const interpretationSystem = buildInterpretationSystemPrompt();

function questionUserPrompt(caseItem: CorpusCase): string {
  const lines = [caseItem.question];
  if (
    caseItem.originalQuestion &&
    caseItem.originalQuestion !== caseItem.question
  ) {
    lines.push("", "Earlier question:", caseItem.originalQuestion);
  }
  return lines.join("\n");
}

async function providerCall(input: {
  architecture: Architecture | "warmup";
  caseItem: CorpusCase | null;
  caseId: string | null;
  variant: string;
  role: Role;
  systemId: SystemId;
  systemPrompt: string;
  userPrompt: string;
  maxOutputTokens: number;
  timeoutMs: number;
  temperature: number;
  jsonObjectMode?: boolean;
}): Promise<{
  record: CallRecord;
  ok: boolean;
  content: string | null;
  failureReason: string | null;
  finishReason: string | null;
}> {
  callSequence += 1;
  const id = `call-${String(callSequence).padStart(4, "0")}`;
  const timestamp = Date.now();
  const result = await callDeepSeekChat({
    config: transport,
    systemPrompt: input.systemPrompt,
    userPrompt: input.userPrompt,
    maxOutputTokens: input.maxOutputTokens,
    timeoutMs: input.timeoutMs,
    temperature: input.temperature,
    jsonObjectMode: input.jsonObjectMode,
    now: () => Date.now(),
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
    architecture: input.architecture,
    caseId: input.caseId,
    variant: input.variant,
    role: input.role,
    systemId: input.systemId,
    ok: result.ok,
    failureReason: result.ok ? null : result.reason,
    failureCategory: result.ok ? null : result.failureCategory,
    finishReason: metrics.finishReason,
    providerStatus: metrics.providerStatus,
    model: config.model,
    timestamp,
    peak,
    latencyMs: metrics.latencyMs,
    maxOutputTokens: input.maxOutputTokens,
    ...tokens,
    costActualUsd,
    costPeakUsd,
    costOffpeakUsd,
  };
  calls.push(record);
  promptCalls.push({
    callId: id,
    architecture: input.architecture,
    caseId: input.caseId,
    variant: input.variant,
    role: input.role,
    systemId: input.systemId,
    userPrompt: input.userPrompt,
  });
  runningExperimentCost += costActualUsd;
  if (runningExperimentCost > MAX_EXPERIMENT_USD) {
    throw new Error(
      `Experiment cost cap exceeded: $${runningExperimentCost.toFixed(4)} > $${MAX_EXPERIMENT_USD}`,
    );
  }
  return {
    record,
    ok: result.ok && Boolean(result.content?.trim()),
    content: result.ok ? result.content : null,
    failureReason: result.ok ? null : result.reason,
    finishReason: result.ok ? metrics.finishReason : null,
  };
}

function callToTokens(records: CallRecord[]): TokenMetrics {
  return records.reduce(
    (sum, record) => ({
      inputTokens: sum.inputTokens + record.inputTokens,
      cachedInputTokens: sum.cachedInputTokens + record.cachedInputTokens,
      uncachedInputTokens: sum.uncachedInputTokens + record.uncachedInputTokens,
      outputTokens: sum.outputTokens + record.outputTokens,
    }),
    { inputTokens: 0, cachedInputTokens: 0, uncachedInputTokens: 0, outputTokens: 0 },
  );
}

function readingCost(records: CallRecord[]): {
  tokens: TokenMetrics;
  costActualUsd: number;
  costPeakUsd: number;
  costOffpeakUsd: number;
  latencyMs: number;
} {
  return {
    tokens: callToTokens(records),
    costActualUsd: records.reduce((sum, record) => sum + record.costActualUsd, 0),
    costPeakUsd: records.reduce((sum, record) => sum + record.costPeakUsd, 0),
    costOffpeakUsd: records.reduce((sum, record) => sum + record.costOffpeakUsd, 0),
    latencyMs: records.reduce((sum, record) => sum + record.latencyMs, 0),
  };
}

async function callQuestionUnderstanding(
  caseItem: CorpusCase,
  architecture: Architecture,
  variant: string,
): Promise<{
  parsed: ParsedQuestionUnderstanding | null;
  record: CallRecord;
  failureReason: string | null;
}> {
  const call = await providerCall({
    architecture,
    caseItem,
    caseId: caseItem.id,
    variant,
    role: "question-understanding",
    systemId: "question-understanding",
    systemPrompt: QUESTION_UNDERSTANDING_SYSTEM_PROMPT,
    userPrompt: questionUserPrompt(caseItem),
    maxOutputTokens: Math.min(
      config.maxOutputTokens,
      MAX_QUESTION_UNDERSTANDING_OUTPUT_TOKENS,
    ),
    timeoutMs: config.timeoutMs,
    temperature: 0,
  });
  if (!call.ok || !call.content) {
    return { parsed: null, record: call.record, failureReason: call.failureReason ?? "empty-response" };
  }
  if (call.finishReason === "length" || call.finishReason === "max_tokens") {
    return {
      parsed: null,
      record: call.record,
      failureReason: "output-truncated",
    };
  }
  const parsed = parseQuestionUnderstandingContent(call.content, caseItem.question);
  return {
    parsed,
    record: call.record,
    failureReason: parsed ? null : "schema-validation",
  };
}

function parseInterpretationOutput(content: string): {
  answer: string;
  explanation: string;
} | null {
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
  const answerStart = answerMatch.index + answerMatch[0].length;
  const answer = text.slice(answerStart, explanationMatch.index).trim();
  const explanation = text
    .slice(explanationMatch.index + explanationMatch[0].length)
    .trim();
  if (!answer || !explanation) return null;
  return { answer, explanation };
}

function interpretationUserPrompt(input: {
  architecture: "B" | "C";
  caseItem: CorpusCase;
  words: number;
  normalizedQuestion?: string;
  outcome?: string | null;
  options?: string[];
}): string {
  const { caseItem } = input;
  const lines: string[] = [];
  if (caseItem.originalQuestion && caseItem.originalQuestion !== caseItem.question) {
    lines.push(`Earlier question: ${caseItem.originalQuestion}`);
    if (input.architecture === "B") {
      lines.push(`Follow-up question: ${input.normalizedQuestion ?? caseItem.question}`);
    } else {
      lines.push(`Follow-up question: ${caseItem.question}`);
    }
  } else if (input.architecture === "B") {
    lines.push(`Question: ${input.normalizedQuestion ?? caseItem.question}`);
  } else {
    lines.push(`Question: ${caseItem.question}`);
  }
  if (input.architecture === "B") {
    if (input.outcome) lines.push(`Asked outcome or action: ${input.outcome}`);
    if (input.options?.length) {
      lines.push(`Options: ${input.options.join(" | ")}`);
    }
  }
  lines.push(`Spread: ${spreadBrief(caseItem.spreadId)}`);
  lines.push(`Cards in position order (IDs): ${modelCards(caseItem)}`);
  lines.push(`Length: about ${input.words} words total for both parts.`);
  return lines.join("\n");
}

async function runInterpretation(input: {
  architecture: "B" | "C";
  caseItem: CorpusCase;
  length: (typeof LENGTH_VARIANTS)[number];
  normalizedQuestion?: string;
  outcome?: string | null;
  options?: string[];
}): Promise<{
  record: CallRecord;
  parsed: { answer: string; explanation: string } | null;
  rawOutput: string | null;
  failureReason: string | null;
}> {
  const userPrompt = interpretationUserPrompt({
    architecture: input.architecture,
    caseItem: input.caseItem,
    words: input.length.words,
    normalizedQuestion: input.normalizedQuestion,
    outcome: input.outcome,
    options: input.options,
  });
  const call = await providerCall({
    architecture: input.architecture,
    caseItem: input.caseItem,
    caseId: input.caseItem.id,
    variant: input.length.id,
    role: "interpretation",
    systemId: "interpretation",
    systemPrompt: interpretationSystem,
    userPrompt,
    maxOutputTokens: input.length.maxTokens,
    timeoutMs: 30_000,
    temperature: 0.2,
  });
  if (!call.ok || !call.content) {
    return {
      record: call.record,
      parsed: null,
      rawOutput: call.content,
      failureReason: call.failureReason ?? "empty-response",
    };
  }
  if (call.finishReason === "length" || call.finishReason === "max_tokens") {
    return {
      record: call.record,
      parsed: null,
      rawOutput: call.content,
      failureReason: "output-truncated",
    };
  }
  const parsed = parseInterpretationOutput(call.content);
  return {
    record: call.record,
    parsed,
    rawOutput: call.content,
    failureReason: parsed ? null : "structure-missing",
  };
}

function countWords(text: string | null): number {
  return text ? text.split(/\s+/).filter(Boolean).length : 0;
}

function makeReading(input: {
  architecture: Architecture;
  caseItem: CorpusCase;
  variant: string;
  targetWords: number | null;
  status: ReadingRecord["status"];
  reason: string | null;
  answer: string | null;
  explanation: string | null;
  rawOutput: string | null;
  records: CallRecord[];
  normalizedQuestion?: string;
}): ReadingRecord {
  const costs = readingCost(input.records);
  return {
    architecture: input.architecture,
    caseId: input.caseItem.id,
    spreadId: input.caseItem.spreadId,
    group: input.caseItem.group,
    variant: input.variant,
    targetWords: input.targetWords,
    status: input.status,
    reason: input.reason,
    answer: input.answer,
    explanation: input.explanation,
    rawOutput: input.rawOutput,
    wordCount: countWords(
      [input.answer, input.explanation].filter(Boolean).join(" "),
    ),
    providerCalls: input.records.length,
    ...costs.tokens,
    costActualUsd: costs.costActualUsd,
    costPeakUsd: costs.costPeakUsd,
    costOffpeakUsd: costs.costOffpeakUsd,
    peak: input.records.some((record) => record.peak),
    latencyMs: costs.latencyMs,
    ...(input.normalizedQuestion
      ? { normalizedQuestion: input.normalizedQuestion }
      : {}),
  };
}

async function runArchitectureA(caseItem: CorpusCase): Promise<ReadingRecord> {
  const question = await callQuestionUnderstanding(caseItem, "A", "production");
  if (!question.parsed) {
    return makeReading({
      architecture: "A",
      caseItem,
      variant: "production",
      targetWords: null,
      status: "failed",
      reason: `question-understanding: ${question.failureReason}`,
      answer: null,
      explanation: null,
      rawOutput: null,
      records: [question.record],
    });
  }
  const understanding = {
    ...question.parsed,
    source: "ai" as const,
  };
  const native = await buildNativeReading({
    spreadId: caseItem.spreadId,
    question: caseItem.question,
    originalQuestion: caseItem.originalQuestion,
    cardIds: caseItem.cardIds,
    understanding,
  });
  const findings = buildNarrativeFindings(native);
  const rewrite = await generateResultsNarrative(
    { question: caseItem.question, findings },
    { config, timeoutMs: 30_000 },
  );
  const rewriteRecord: CallRecord = {
    id: `service-${String(callSequence + 1).padStart(4, "0")}`,
    architecture: "A",
    caseId: caseItem.id,
    variant: "production",
    role: "rewrite",
    systemId: "rewrite",
    ok: rewrite.source === "ai" && Boolean(rewrite.answer),
    failureReason: rewrite.reason ?? null,
    failureCategory: null,
    finishReason: null,
    providerStatus: null,
    model: rewrite.meta.model,
    timestamp: Date.now(),
    peak: rewrite.meta.peakPeriod,
    latencyMs: rewrite.meta.latencyMs,
    maxOutputTokens: 160,
    inputTokens: rewrite.meta.inputTokens,
    cachedInputTokens: rewrite.meta.cachedInputTokens,
    uncachedInputTokens: rewrite.meta.uncachedInputTokens,
    outputTokens: rewrite.meta.outputTokens,
    costActualUsd: rewrite.meta.estimatedCostUsd,
    costPeakUsd: costAt(
      {
        inputTokens: rewrite.meta.inputTokens,
        cachedInputTokens: rewrite.meta.cachedInputTokens,
        uncachedInputTokens: rewrite.meta.uncachedInputTokens,
        outputTokens: rewrite.meta.outputTokens,
      },
      1,
    ),
    costOffpeakUsd: costAt(
      {
        inputTokens: rewrite.meta.inputTokens,
        cachedInputTokens: rewrite.meta.cachedInputTokens,
        uncachedInputTokens: rewrite.meta.uncachedInputTokens,
        outputTokens: rewrite.meta.outputTokens,
      },
      pricing.offPeakMultiplier,
    ),
  };
  callSequence += 1;
  calls.push(rewriteRecord);
  promptCalls.push({
    callId: rewriteRecord.id,
    architecture: "A",
    caseId: caseItem.id,
    variant: "production",
    role: "rewrite",
    systemId: "rewrite",
    userPrompt: `Question: ${caseItem.question}\nFindings: ${findings}`,
  });
  runningExperimentCost += rewrite.meta.estimatedCostUsd;
  if (runningExperimentCost > MAX_EXPERIMENT_USD) {
    throw new Error(
      `Experiment cost cap exceeded: $${runningExperimentCost.toFixed(4)} > $${MAX_EXPERIMENT_USD}`,
    );
  }
  return makeReading({
    architecture: "A",
    caseItem,
    variant: "production",
    targetWords: null,
    status: rewrite.source === "ai" ? "completed" : "completed-with-native-fallback",
    reason: rewrite.source === "ai" ? null : rewrite.reason ?? "rewrite-fallback",
    answer: rewrite.answer ?? native.answer,
    explanation: native.reading,
    rawOutput: native.answer,
    records: [question.record, rewriteRecord],
    normalizedQuestion: understanding.normalizedQuestion,
  });
}

async function runArchitectureB(
  caseItem: CorpusCase,
  length: (typeof LENGTH_VARIANTS)[number],
): Promise<ReadingRecord> {
  const question = await callQuestionUnderstanding(caseItem, "B", length.id);
  if (!question.parsed) {
    return makeReading({
      architecture: "B",
      caseItem,
      variant: length.id,
      targetWords: length.words,
      status: "failed",
      reason: `question-understanding: ${question.failureReason}`,
      answer: null,
      explanation: null,
      rawOutput: null,
      records: [question.record],
    });
  }
  const interpretation = await runInterpretation({
    architecture: "B",
    caseItem,
    length,
    normalizedQuestion: question.parsed.normalizedQuestion,
    outcome: question.parsed.outcome,
    options: question.parsed.options,
  });
  return makeReading({
    architecture: "B",
    caseItem,
    variant: length.id,
    targetWords: length.words,
    status: interpretation.parsed ? "completed" : "failed",
    reason: interpretation.failureReason,
    answer: interpretation.parsed?.answer ?? null,
    explanation: interpretation.parsed?.explanation ?? null,
    rawOutput: interpretation.rawOutput,
    records: [question.record, interpretation.record],
    normalizedQuestion: question.parsed.normalizedQuestion,
  });
}

async function runArchitectureC(
  caseItem: CorpusCase,
  length: (typeof LENGTH_VARIANTS)[number],
): Promise<ReadingRecord> {
  const interpretation = await runInterpretation({
    architecture: "C",
    caseItem,
    length,
  });
  return makeReading({
    architecture: "C",
    caseItem,
    variant: length.id,
    targetWords: length.words,
    status: interpretation.parsed ? "completed" : "failed",
    reason: interpretation.failureReason,
    answer: interpretation.parsed?.answer ?? null,
    explanation: interpretation.parsed?.explanation ?? null,
    rawOutput: interpretation.rawOutput,
    records: [interpretation.record],
  });
}

async function warmCaches(): Promise<void> {
  const caseItem = corpus[0]!;
  await providerCall({
    architecture: "warmup",
    caseItem,
    caseId: null,
    variant: "warmup",
    role: "question-understanding",
    systemId: "question-understanding",
    systemPrompt: QUESTION_UNDERSTANDING_SYSTEM_PROMPT,
    userPrompt: "Will my relationship improve?",
    maxOutputTokens: MAX_QUESTION_UNDERSTANDING_OUTPUT_TOKENS,
    timeoutMs: config.timeoutMs,
    temperature: 0,
  });
  await providerCall({
    architecture: "warmup",
    caseItem,
    caseId: null,
    variant: "warmup",
    role: "rewrite",
    systemId: "rewrite",
    systemPrompt: RESULTS_NARRATIVE_SYSTEM_PROMPT,
    userPrompt: "Question: Will my relationship improve?\nFindings: The cards suggest a cautious opening.",
    maxOutputTokens: 160,
    timeoutMs: 30_000,
    temperature: 0.25,
  });
  await providerCall({
    architecture: "warmup",
    caseItem,
    caseId: null,
    variant: "warmup",
    role: "interpretation",
    systemId: "interpretation",
    systemPrompt: interpretationSystem,
    userPrompt:
      "Question: Will my relationship improve?\nSpread: 3-card line, left to right\nCards in position order (IDs): 24 | 21 | 33\nLength: about 140 words total for both parts.",
    maxOutputTokens: 420,
    timeoutMs: 30_000,
    temperature: 0.2,
  });
}

function median(values: number[]): number {
  if (!values.length) return 0;
  const sorted = values.slice().sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

function summarize(rows: ReadingRecord[]): Record<string, unknown> {
  const completed = rows.filter(
    (row) => row.status === "completed" || row.status === "completed-with-native-fallback",
  );
  const avg = (selector: (row: ReadingRecord) => number, source = rows) =>
    source.length
      ? source.reduce((sum, row) => sum + selector(row), 0) / source.length
      : 0;
  const avgActual = avg((row) => row.costActualUsd, completed);
  const avgPeak = avg((row) => row.costPeakUsd, completed);
  const avgOffpeak = avg((row) => row.costOffpeakUsd, completed);
  return {
    readings: rows.length,
    completed: completed.length,
    failed: rows.length - completed.length,
    failedAttemptCostPeakUsd: round(
      rows
        .filter(
          (row) =>
            row.status !== "completed" &&
            row.status !== "completed-with-native-fallback",
        )
        .reduce((sum, row) => sum + row.costPeakUsd, 0),
      10,
    ),
    providerCallsPerReading: round(avg((row) => row.providerCalls, completed), 2),
    avgInputTokens: Math.round(avg((row) => row.inputTokens, completed)),
    avgCachedInputTokens: Math.round(avg((row) => row.cachedInputTokens, completed)),
    avgUncachedInputTokens: Math.round(avg((row) => row.uncachedInputTokens, completed)),
    cachedInputShare: round(
      avg((row) => row.inputTokens, completed) > 0
        ? avg((row) => row.cachedInputTokens, completed) /
            avg((row) => row.inputTokens, completed)
        : 0,
      3,
    ),
    avgOutputTokens: Math.round(avg((row) => row.outputTokens, completed)),
    avgWords: Math.round(avg((row) => row.wordCount, completed)),
    p50LatencyMs: Math.round(median(completed.map((row) => row.latencyMs))),
    avgCostActualUsd: round(avgActual, 10),
    avgCostPeakUsd: round(avgPeak, 10),
    avgCostOffpeakUsd: round(avgOffpeak, 10),
    costPer10000ActualUsd: round(avgActual * 10_000, 4),
    costPer10000PeakUsd: round(avgPeak * 10_000, 4),
    costPer10000OffpeakUsd: round(avgOffpeak * 10_000, 4),
    withinTargetPeak: avgPeak <= 0.0001,
    withinTargetOffpeak: avgOffpeak <= 0.0001,
  };
}

function makeSummaries(readings: ReadingRecord[]) {
  const measured = readings;
  const keys = Array.from(
    new Set(measured.map((row) => `${row.architecture}/${row.variant}`)),
  );
  const overall: Record<string, unknown> = {};
  for (const key of keys) {
    overall[key] = summarize(measured.filter((row) => `${row.architecture}/${row.variant}` === key));
  }
  const bySpread: Record<string, Record<string, unknown>> = {};
  for (const spread of Array.from(new Set(measured.map((row) => row.spreadId)))) {
    bySpread[spread] = {};
    for (const key of keys) {
      const rows = measured.filter(
        (row) => row.spreadId === spread && `${row.architecture}/${row.variant}` === key,
      );
      if (rows.length) bySpread[spread]![key] = summarize(rows);
    }
  }
  return { overall, bySpread };
}

function outputText(reading: ReadingRecord): string {
  if (!reading.answer || !reading.explanation) {
    return `[no completed reading: ${reading.reason ?? reading.status}]`;
  }
  return `Answer: ${reading.answer}\n\nExplanation: ${reading.explanation}`;
}

function blindId(reading: ReadingRecord): string {
  return createHash("sha256")
    .update(
      `lenormand-shadow-v1:${reading.caseId}:${reading.architecture}:${reading.variant}`,
    )
    .digest("hex")
    .slice(0, 10);
}

function orderBlind<T extends { blindId: string }>(items: T[]): T[] {
  return items
    .slice()
    .sort((a, b) =>
      createHash("sha256")
        .update(`order:${a.blindId}`)
        .digest("hex")
        .localeCompare(createHash("sha256").update(`order:${b.blindId}`).digest("hex")),
    );
}

function renderBlindSet(input: {
  title: string;
  instruction: string;
  readings: ReadingRecord[];
  includeCaseMeta: boolean;
}): string {
  const caseOrder = corpus.filter((item) =>
    input.readings.some((reading) => reading.caseId === item.id),
  );
  const parts = [
    `# ${input.title}`,
    "",
    input.instruction,
    "",
    "Score each text from 1 (poor) to 5 (excellent): directness, question fidelity, traditional card fidelity, spread fidelity, coherence and appropriate uncertainty. For unsupported claims, 1 means many unsupported claims and 5 means none. Rank the texts within each case from 1 (best) to the number of texts (worst).",
    "",
  ];
  for (const caseItem of caseOrder) {
    const items = input.readings
      .filter((reading) => reading.caseId === caseItem.id)
      .map((reading) => ({ ...reading, blindId: blindId(reading) }));
    parts.push(`## ${caseItem.id}`, "");
    if (input.includeCaseMeta) {
      parts.push(`Question: ${caseItem.question}`, "");
      if (caseItem.originalQuestion) {
        parts.push(`Earlier question: ${caseItem.originalQuestion}`, "");
      }
      parts.push(
        `Spread: ${spreadBrief(caseItem.spreadId)}`,
        `Cards: ${displayCards(caseItem)}`,
        "",
      );
    }
    for (const item of orderBlind(items)) {
      parts.push(`### ${item.blindId}`, "", outputText(item), "");
    }
  }
  return `${parts.join("\n")}\n`;
}

function writeBlindMaterial(readings: ReadingRecord[]): void {
  const blindDir = resolve(outDir, "blind");
  mkdirSync(blindDir, { recursive: true });

  const primary = readings.filter(
    (reading) =>
      (reading.architecture === "A" && reading.variant === "production") ||
      ((reading.architecture === "B" || reading.architecture === "C") &&
        reading.variant === PRIMARY_INTERPRETATION_LENGTH),
  );
  const primaryMarkdown = renderBlindSet({
    title: "Blinded primary evaluation — architectures A/B/C",
    instruction:
      "Three anonymous complete readings are shown for each case in random order. Architecture labels are withheld. Record scores in primary-ratings.csv and do not open blind-key.json until scoring is complete.",
    readings: primary,
    includeCaseMeta: true,
  });
  writeFileSync(resolve(blindDir, "primary.md"), primaryMarkdown);

  const primaryRatingRows = [
    "blind_id,case_id,directness,question_fidelity,traditional_card_fidelity,spread_fidelity,coherence,unsupported_claims,appropriate_uncertainty,rank_within_case,notes",
    ...primary
      .map((reading) => ({ id: blindId(reading), caseId: reading.caseId }))
      .sort((a, b) => a.caseId.localeCompare(b.caseId) || a.id.localeCompare(b.id))
      .map((item) => `${item.id},${item.caseId},,,,,,,,,`),
  ];
  writeFileSync(
    resolve(blindDir, "primary-ratings.csv"),
    primaryRatingRows.join("\n"),
  );

  const lengthRows = readings.filter(
    (reading) =>
      (reading.architecture === "B" || reading.architecture === "C") &&
      LENGTH_BLIND_CASES.includes(reading.caseId),
  );
  const lengthMarkdown = renderBlindSet({
    title: "Blinded length trade-off — 80 / 140 / 220 words",
    instruction:
      "Six anonymous texts are shown for each selected case: the two model architectures at three requested total lengths, in random order. The 140-word texts also appear in primary.md with the same blind IDs; reuse those scores if already recorded. Record the remaining scores in length-ratings.csv and do not open blind-key.json until scoring is complete.",
    readings: lengthRows,
    includeCaseMeta: true,
  });
  writeFileSync(resolve(blindDir, "length.md"), lengthMarkdown);

  const lengthRatingRows = [
    "blind_id,case_id,directness,question_fidelity,traditional_card_fidelity,spread_fidelity,coherence,unsupported_claims,appropriate_uncertainty,rank_within_case,notes",
    ...lengthRows
      .map((reading) => ({ id: blindId(reading), caseId: reading.caseId }))
      .sort((a, b) => a.caseId.localeCompare(b.caseId) || a.id.localeCompare(b.id))
      .map((item) => `${item.id},${item.caseId},,,,,,,,,`),
  ];
  writeFileSync(
    resolve(blindDir, "length-ratings.csv"),
    lengthRatingRows.join("\n"),
  );

  const key = [...primary, ...lengthRows].map((reading) => ({
    blindId: blindId(reading),
    caseId: reading.caseId,
    architecture: reading.architecture,
    variant: reading.variant,
    targetWords: reading.targetWords,
    status: reading.status,
  }));
  const unique = Array.from(new Map(key.map((item) => [item.blindId, item])).values());
  writeFileSync(
    resolve(blindDir, "blind-key.json"),
    `${JSON.stringify(unique, null, 2)}\n`,
  );
}

function writeRepresentativeOutputs(readings: ReadingRecord[]): void {
  const parts = ["# Representative verbatim outputs", ""];
  for (const caseId of REPRESENTATIVE_CASES) {
    const caseItem = corpus.find((item) => item.id === caseId);
    if (!caseItem) continue;
    parts.push(
      `## ${caseItem.id}`,
      "",
      `Question: ${caseItem.question}`,
      caseItem.originalQuestion
        ? `Earlier question: ${caseItem.originalQuestion}`
        : "",
      `Spread: ${spreadBrief(caseItem.spreadId)}`,
      `Cards: ${displayCards(caseItem)}`,
      "",
    );
    for (const [architecture, variant] of [
      ["A", "production"],
      ["B", PRIMARY_INTERPRETATION_LENGTH],
      ["C", PRIMARY_INTERPRETATION_LENGTH],
    ] as const) {
      const reading = readings.find(
        (row) =>
          row.caseId === caseId &&
          row.architecture === architecture &&
          row.variant === variant,
      );
      parts.push(
        `### Architecture ${architecture}${variant === "production" ? " baseline" : ` — ${variant}-word target`}`,
        "",
        reading ? outputText(reading) : "[missing]",
        "",
      );
    }
  }
  writeFileSync(
    resolve(outDir, "representative-outputs.md"),
    `${parts.filter((line) => line !== undefined).join("\n")}\n`,
  );
}

function writeCostTables(summary: ReturnType<typeof makeSummaries>): void {
  const lines = [
    "# Measured provider costs",
    "",
    `Model: ${config.model}`,
    `Peak/off-peak used: peak cache-hit $${pricing.cacheHitInputPerMillionUsd}/M input, cache-miss $${pricing.cacheMissInputPerMillionUsd}/M input, $${pricing.outputPerMillionUsd}/M output; off-peak multiplier ${pricing.offPeakMultiplier}.`,
    "Target: $0.0001 per complete reading ($1 per 10,000), including every provider call.",
    "",
    "## Overall by architecture and requested length",
    "",
    "| Architecture/variant | Readings | Calls/read | Input | Cached | Output | Words | $/reading peak | $/reading off-peak | $/10k peak | $/10k off-peak | Meets target peak | Meets target off-peak |",
    "| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- | --- |",
  ];
  for (const [key, raw] of Object.entries(summary.overall)) {
    const value = raw as Record<string, number | boolean>;
    lines.push(
      `| ${key} | ${value.readings} | ${value.providerCallsPerReading} | ${value.avgInputTokens} | ${value.avgCachedInputTokens} | ${value.avgOutputTokens} | ${value.avgWords} | $${value.avgCostPeakUsd} | $${value.avgCostOffpeakUsd} | $${value.costPer10000PeakUsd} | $${value.costPer10000OffpeakUsd} | ${value.withinTargetPeak ? "yes" : "no"} | ${value.withinTargetOffpeak ? "yes" : "no"} |`,
    );
  }
  lines.push(
    "",
    "## Primary comparison by spread type",
    "",
    "Primary comparison is A at production length, B at 140 words and C at 140 words.",
    "",
    "| Spread | A peak $/10k | B 140 peak $/10k | C 140 peak $/10k | A off-peak $/10k | B 140 off-peak $/10k | C 140 off-peak $/10k |",
    "| --- | ---: | ---: | ---: | ---: | ---: | ---: |",
  );
  for (const [spread, raw] of Object.entries(summary.bySpread)) {
    const group = raw as Record<string, Record<string, number>>;
    const cell = (key: string, field: string) =>
      group[key] ? `$${group[key]![field]}` : "—";
    lines.push(
      `| ${spread} | ${cell("A/production", "costPer10000PeakUsd")} | ${cell("B/140", "costPer10000PeakUsd")} | ${cell("C/140", "costPer10000PeakUsd")} | ${cell("A/production", "costPer10000OffpeakUsd")} | ${cell("B/140", "costPer10000OffpeakUsd")} | ${cell("C/140", "costPer10000OffpeakUsd")} |`,
    );
  }
  writeFileSync(resolve(outDir, "cost-tables.md"), `${lines.join("\n")}\n`);
}

async function main(): Promise<void> {
  mkdirSync(outDir, { recursive: true });
  console.log(
    JSON.stringify(
      {
        model: config.model,
        cases: corpus.length,
        readings: corpus.length * (1 + LENGTH_VARIANTS.length * 2),
        maxExperimentUsd: MAX_EXPERIMENT_USD,
        cacheWarmup: true,
      },
      null,
      2,
    ),
  );
  await warmCaches();

  const readings: ReadingRecord[] = [];
  for (const caseItem of corpus) {
    const a = await runArchitectureA(caseItem);
    readings.push(a);
    console.log(`A ${caseItem.id}: ${a.status} (${a.costActualUsd.toFixed(8)} USD)`);
    for (const length of LENGTH_VARIANTS) {
      const b = await runArchitectureB(caseItem, length);
      readings.push(b);
      console.log(
        `B ${caseItem.id}/${length.id}: ${b.status} (${b.costActualUsd.toFixed(8)} USD)`,
      );
      const c = await runArchitectureC(caseItem, length);
      readings.push(c);
      console.log(
        `C ${caseItem.id}/${length.id}: ${c.status} (${c.costActualUsd.toFixed(8)} USD)`,
      );
    }
  }

  const summary = makeSummaries(readings);
  const measuredCalls = calls.filter((call) => call.architecture !== "warmup");
  const warmups = calls.filter((call) => call.architecture === "warmup");
  const totalMeasuredCost = measuredCalls.reduce(
    (sum, call) => sum + call.costActualUsd,
    0,
  );
  const totalWarmupCost = warmups.reduce(
    (sum, call) => sum + call.costActualUsd,
    0,
  );
  const providerCallsByArchitecture = {
    A: measuredCalls.filter((call) => call.architecture === "A").length,
    B: measuredCalls.filter((call) => call.architecture === "B").length,
    C: measuredCalls.filter((call) => call.architecture === "C").length,
  };
  const run = {
    generatedAt: new Date().toISOString(),
    model: config.model,
    pricing,
    targetUsdPerReading: 0.0001,
    maxExperimentUsd: MAX_EXPERIMENT_USD,
    caseCount: corpus.length,
    readingCount: readings.length,
    providerCalls: {
      measured: measuredCalls.length,
      warmup: warmups.length,
      byArchitecture: providerCallsByArchitecture,
    },
    actualProviderCost: {
      measuredUsd: round(totalMeasuredCost, 8),
      warmupUsd: round(totalWarmupCost, 8),
      allCallsUsd: round(totalMeasuredCost + totalWarmupCost, 8),
    },
    summary,
    calls,
    readings,
  };

  writeFileSync(resolve(outDir, "run.json"), `${JSON.stringify(run, null, 2)}\n`);
  writeFileSync(
    resolve(outDir, "prompts.json"),
    `${JSON.stringify(
      {
        generatedAt: run.generatedAt,
        model: config.model,
        promptVersions: {
          questionUnderstanding: QUESTION_UNDERSTANDING_PROMPT_VERSION,
          rewrite: RESULTS_NARRATIVE_PROMPT_VERSION,
          interpretation: "lenormand.shadow-interpretation.v3",
        },
        systems: {
          "question-understanding": {
            version: QUESTION_UNDERSTANDING_PROMPT_VERSION,
            text: QUESTION_UNDERSTANDING_SYSTEM_PROMPT,
          },
          rewrite: {
            version: RESULTS_NARRATIVE_PROMPT_VERSION,
            text: RESULTS_NARRATIVE_SYSTEM_PROMPT,
          },
          interpretation: {
            version: "lenormand.shadow-interpretation.v3",
            text: interpretationSystem,
          },
        },
        calls: promptCalls,
      },
      null,
      2,
    )}\n`,
  );
  writeRepresentativeOutputs(readings);
  writeBlindMaterial(readings);
  writeCostTables(summary);

  console.log(
    JSON.stringify(
      {
        providerCalls: run.providerCalls,
        actualProviderCost: run.actualProviderCost,
        overall: summary.overall,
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
