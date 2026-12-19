import {
  QUESTION_INTENTS,
  QUESTION_SUBJECTS,
  type QuestionIntent,
  type QuestionSubject,
} from "@/lib/interpretation/schema";
import {
  createNeutralQuestionUnderstanding,
  isValidAnswerType,
  isValidQuestionIntent,
  isValidQuestionSubject,
  isValidTemporalOrientation,
  sanitizeUnderstandingHint,
  ANSWER_TYPES,
  TEMPORAL_ORIENTATIONS,
  type QuestionUnderstanding,
  type RequestedAnswerType,
  type TemporalOrientation,
} from "@/lib/interpretation/question-understanding";
import { readEditorialConfig, estimateCostUsd, type EditorialConfig } from "./config";
import { hashEditorialKey } from "./cache";
import { recordEditorialMetric } from "./metrics";
import { estimateTokens } from "./tokens";

export const QUESTION_UNDERSTANDING_PROMPT_VERSION = "lenormand.question-understanding.v2";
const MAX_NORMALIZED_QUESTION_CHARS = 320;
const MAX_NORMALIZATION_OUTPUT_TOKENS = 240;

const SUBJECT_KEYS = QUESTION_SUBJECTS.filter((subject) => subject !== "general").join(", ");
const INTENT_KEYS = QUESTION_INTENTS.filter((intent) => intent !== "general").join(", ");

export const QUESTION_UNDERSTANDING_SYSTEM_PROMPT = [
  "You are the multilingual semantic-understanding service for an English-language Lenormand card-reading application.",
  "The user question may be in any language and may contain imperfect grammar, spelling mistakes, colloquial speech, implicit subjects, ambiguous pronouns, references to earlier events, or several simultaneous asks. Preserve all of that meaning; never reject a clear question merely because it has no explicitly named life-area noun.",
  "Translate or normalise the question into concise natural English (at most 45 words) as a question, preserving its exact intent, polarity, conditions, temporal orientation, referenced events and assumptions. Keep the original question verbatim elsewhere; do not answer it, mention cards, or interpret the situation.",
  `Classify primary and secondary subjects using only these English keys: ${SUBJECT_KEYS}. If a subject is clearly implied by the action (for example how to respond or communicate), include communication as an implicit subject rather than forcing general.`,
  `Classify primary and secondary intents using only these English keys: ${INTENT_KEYS}. Prefer behavioural-guidance for how to react/behave/respond, communication-guidance for how to talk/message/reply, decision for choosing between options, event-interpretation for the meaning of a past event, retrospective when asking what can be known about the past, conditions for what must change, comparative for comparing options, and explanation for why something is so.`,
  `Set requestedAnswerType to one of: ${ANSWER_TYPES.join(", ")}.`,
  `Set temporalOrientation to one of: ${TEMPORAL_ORIENTATIONS.join(", ")} (past, present, future, mixed when a past event frames a present/future response, or unspecified).`,
  "Set temporalContext to the short event/period phrase when stated, timeframe to the explicit horizon when stated (for example today, over the coming weeks), and referencedEvents to an array of past events the question refers to.",
  "Set implicitSubjects to subject keys implied by the wording, embeddedAssumptions to any assumption carried by the question (not facts), unresolvedAmbiguities to references that cannot be resolved, and missingInformation only to information that prevents a meaningful answer (not merely details that limit precision).",
  "Set semanticConfidence to a number from 0 to 1. Set uncertain true only when the intended meaning cannot be established; otherwise false.",
  "Never invent facts, admissions, wrongdoing, diagnoses or third-party intentions. Never add categories outside the supplied keys.",
  "Return compact single-line strict JSON only (no markdown, no explanation) with keys: language, isEnglish, normalizedQuestion, subject, subjects, intent, intents, requestedAnswerType, temporalOrientation, temporalContext, timeframe, referencedEvents, implicitSubjects, embeddedAssumptions, unresolvedAmbiguities, missingInformation, semanticConfidence, uncertain.",
].join(" ");

export interface QuestionUnderstandingDependencies {
  config?: EditorialConfig;
  fetchImpl?: typeof fetch;
  now?: () => number;
}

interface ProviderPayload {
  choices?: { message?: { content?: string | null } }[];
  usage?: {
    prompt_tokens?: number;
    completion_tokens?: number;
    total_tokens?: number;
  };
}

interface ParsedNormalization {
  language: string | null;
  isEnglish: boolean;
  normalizedQuestion: string;
  subject: QuestionSubject | null;
  subjects: QuestionSubject[];
  intent: QuestionIntent | null;
  intents: QuestionIntent[];
  requestedAnswerType: RequestedAnswerType | null;
  temporalOrientation: TemporalOrientation | null;
  temporalContext: string | null;
  timeframe: string | null;
  referencedEvents: string[];
  implicitSubjects: QuestionSubject[];
  embeddedAssumptions: string[];
  unresolvedAmbiguities: string[];
  missingInformation: string[];
  semanticConfidence: number;
  uncertain: boolean;
}

function cleanList(value: unknown, maxItems = 6, maxLength = 160): string[] {
  if (!Array.isArray(value)) return [];
  return [...new Set(
    value
      .filter((item): item is string => typeof item === "string")
      .map((item) => item.trim().replace(/\s+/g, " ").slice(0, maxLength))
      .filter(Boolean),
  )].slice(0, maxItems);
}

interface CacheEntry {
  value: ParsedNormalization;
  createdAt: number;
  model: string;
  inputTokens: number;
  outputTokens: number;
}

const normalizationCache = new Map<string, CacheEntry>();

export function resetQuestionUnderstandingCache(): void {
  normalizationCache.clear();
}

export function parseQuestionNormalization(content: string): { ok: true; value: ParsedNormalization } | { ok: false; issues: string[] } {
  let raw = content.trim();
  if (!raw) return { ok: false, issues: ["empty-response"] };
  raw = raw.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return { ok: false, issues: ["response-not-object"] };
    }
    const record = parsed as Record<string, unknown>;
    const issues: string[] = [];
    const normalizedQuestion = typeof record.normalizedQuestion === "string" ? record.normalizedQuestion.trim().replace(/\s+/g, " ") : "";
    if (!normalizedQuestion) issues.push("normalized-question-missing");
    if (normalizedQuestion.length > MAX_NORMALIZED_QUESTION_CHARS) issues.push("normalized-question-too-long");
    if (normalizedQuestion.split(/\s+/).filter(Boolean).length > 60) issues.push("normalized-question-too-long");
    if (!normalizedQuestion.endsWith("?") && /^(yes|no|maybe|probably|certainly|the cards)\b/i.test(normalizedQuestion)) {
      issues.push("normalized-question-looks-like-an-answer");
    }
    const rawSubjects = Array.isArray(record.subjects) ? record.subjects : [];
    const rawIntents = Array.isArray(record.intents) ? record.intents : [];
    const rawImplicitSubjects = Array.isArray(record.implicitSubjects) ? record.implicitSubjects : [];
    const subject = isValidQuestionSubject(record.subject) && record.subject !== "general" ? record.subject : null;
    const subjects = [...new Set(rawSubjects.filter((item): item is QuestionSubject => isValidQuestionSubject(item) && item !== "general"))];
    const intent = isValidQuestionIntent(record.intent) && record.intent !== "general" ? record.intent : null;
    const intents = [...new Set(rawIntents.filter((item): item is QuestionIntent => isValidQuestionIntent(item) && item !== "general"))];
    const implicitSubjects = [...new Set(rawImplicitSubjects.filter((item): item is QuestionSubject => isValidQuestionSubject(item) && item !== "general"))];
    if (record.subject !== null && record.subject !== undefined && subject === null) issues.push("invalid-subject");
    if (record.intent !== null && record.intent !== undefined && intent === null) issues.push("invalid-intent");
    if (rawSubjects.some((item) => !isValidQuestionSubject(item) || item === "general")) issues.push("invalid-subjects");
    if (rawIntents.some((item) => !isValidQuestionIntent(item) || item === "general")) issues.push("invalid-intents");
    if (rawImplicitSubjects.some((item) => !isValidQuestionSubject(item) || item === "general")) issues.push("invalid-implicit-subjects");
    const requestedAnswerType =
      record.requestedAnswerType === null || record.requestedAnswerType === undefined
        ? null
        : isValidAnswerType(record.requestedAnswerType)
          ? record.requestedAnswerType
          : (issues.push("invalid-answer-type"), null);
    const temporalOrientation =
      record.temporalOrientation === null || record.temporalOrientation === undefined
        ? null
        : isValidTemporalOrientation(record.temporalOrientation)
          ? record.temporalOrientation
          : (issues.push("invalid-temporal-orientation"), null);
    if (record.semanticConfidence !== undefined && record.semanticConfidence !== null) {
      if (typeof record.semanticConfidence !== "number" || !Number.isFinite(record.semanticConfidence) || record.semanticConfidence < 0 || record.semanticConfidence > 1) {
        issues.push("invalid-semantic-confidence");
      }
    }
    if (!/[A-Za-z]/.test(normalizedQuestion)) issues.push("normalized-question-not-English-script");
    if (subject && !subjects.includes(subject)) subjects.unshift(subject);
    if (intent && !intents.includes(intent)) intents.unshift(intent);
    if (issues.length) return { ok: false, issues };
    const temporalContext =
      typeof record.temporalContext === "string" && record.temporalContext.trim()
        ? record.temporalContext.trim().replace(/\s+/g, " ").slice(0, 200)
        : null;
    const timeframe =
      typeof record.timeframe === "string" && record.timeframe.trim()
        ? record.timeframe.trim().replace(/\s+/g, " ").slice(0, 120)
        : null;
    const hint = sanitizeUnderstandingHint({
      normalizedQuestion,
      subject,
      subjects,
      intent,
      intents,
      temporalContext,
      timeframe,
      requestedAnswerType,
      temporalOrientation,
      referencedEvents: cleanList(record.referencedEvents),
      implicitSubjects,
      embeddedAssumptions: cleanList(record.embeddedAssumptions),
      unresolvedAmbiguities: cleanList(record.unresolvedAmbiguities),
      missingInformation: cleanList(record.missingInformation),
      semanticConfidence:
        typeof record.semanticConfidence === "number" && Number.isFinite(record.semanticConfidence)
          ? record.semanticConfidence
          : undefined,
      uncertain: typeof record.uncertain === "boolean" ? record.uncertain : false,
    });
    return {
      ok: true,
      value: {
        language: typeof record.language === "string" ? record.language.trim().slice(0, 40) || null : null,
        isEnglish: typeof record.isEnglish === "boolean" ? record.isEnglish : false,
        normalizedQuestion: hint.normalizedQuestion,
        subject: hint.subject ?? null,
        subjects: hint.subjects,
        intent: hint.intent ?? null,
        intents: hint.intents,
        requestedAnswerType: hint.requestedAnswerType ?? null,
        temporalOrientation: hint.temporalOrientation ?? null,
        temporalContext: hint.temporalContext ?? null,
        timeframe: hint.timeframe ?? null,
        referencedEvents: hint.referencedEvents ?? [],
        implicitSubjects: hint.implicitSubjects ?? [],
        embeddedAssumptions: hint.embeddedAssumptions ?? [],
        unresolvedAmbiguities: hint.unresolvedAmbiguities ?? [],
        missingInformation: hint.missingInformation ?? [],
        semanticConfidence: hint.semanticConfidence ?? 0,
        uncertain: Boolean(hint.uncertain),
      },
    };
  } catch {
    return { ok: false, issues: ["response-not-json"] };
  }
}

export async function normalizeQuestionWithDeepSeek(
  input: { question: string },
  deps: QuestionUnderstandingDependencies = {},
): Promise<QuestionUnderstanding> {
  const config = deps.config ?? readEditorialConfig();
  const fetchImpl = deps.fetchImpl ?? globalThis.fetch;
  const now = deps.now ?? Date.now;
  const question = input.question;

  const fallback = (reason: string, extra?: Partial<QuestionUnderstanding>, meta?: QuestionUnderstanding["meta"]): QuestionUnderstanding => {
    const neutral = createNeutralQuestionUnderstanding(question, reason, extra?.issues);
    return { ...neutral, ...extra, meta: meta ?? neutral.meta };
  };

  const record = (extra: {
    reason?: string;
    success?: boolean;
    cached?: boolean;
    inputTokens?: number;
    outputTokens?: number;
    latencyMs?: number;
    cost?: number;
    validationFailed?: boolean;
    providerFailed?: boolean;
  }) => {
    recordEditorialMetric({
      operation: "question-normalization",
      timestamp: now(),
      model: config.model,
      enhanced: Boolean(extra.success),
      fallback: !extra.success,
      cached: Boolean(extra.cached),
      reason: extra.reason,
      inputTokens: extra.inputTokens ?? 0,
      outputTokens: extra.outputTokens ?? 0,
      latencyMs: extra.latencyMs ?? 0,
      estimatedCostUsd: extra.cost ?? 0,
      validationFailed: Boolean(extra.validationFailed),
      providerFailed: Boolean(extra.providerFailed),
    });
  };

  if (config.killSwitch) {
    record({ reason: "kill-switch" });
    return fallback("kill-switch", undefined, { model: config.model, reason: "kill-switch", providerCalled: false });
  }
  if (!config.enabled) {
    const reason = config.hasApiKey ? "flag-disabled" : "missing-api-key";
    record({ reason });
    return fallback(reason, undefined, { model: config.model, reason, providerCalled: false });
  }

  const system = QUESTION_UNDERSTANDING_SYSTEM_PROMPT;
  const user = `ORIGINAL QUESTION (verbatim; may be any language):\n${question}`;
  const estimatedInputTokens = estimateTokens(system) + estimateTokens(user);
  const cacheKey = hashEditorialKey([
    "question-understanding-v1",
    QUESTION_UNDERSTANDING_PROMPT_VERSION,
    config.model,
    config.baseUrl,
    question,
  ]);
  const cached = normalizationCache.get(cacheKey);
  if (cached && config.cacheTtlMs > 0 && cached.createdAt + config.cacheTtlMs >= now()) {
    record({
      reason: "cache-hit",
      success: true,
      cached: true,
      inputTokens: cached.inputTokens,
      outputTokens: cached.outputTokens,
      cost: 0,
    });
    return {
      source: "ai",
      originalQuestion: question,
      normalizedQuestion: cached.value.normalizedQuestion,
      language: cached.value.language,
      isEnglish: cached.value.isEnglish,
      subject: cached.value.subject,
      subjects: cached.value.subjects,
      intent: cached.value.intent,
      intents: cached.value.intents,
      temporalContext: cached.value.temporalContext,
      timeframe: cached.value.timeframe,
      requestedAnswerType: cached.value.requestedAnswerType,
      temporalOrientation: cached.value.temporalOrientation,
      referencedEvents: cached.value.referencedEvents,
      embeddedAssumptions: cached.value.embeddedAssumptions,
      unresolvedAmbiguities: cached.value.unresolvedAmbiguities,
      missingInformation: cached.value.missingInformation,
      implicitSubjects: cached.value.implicitSubjects,
      semanticConfidence: cached.value.semanticConfidence,
      uncertain: cached.value.uncertain,
      cached: true,
      fallback: false,
      reason: "cache-hit",
      meta: {
        model: cached.model,
        inputTokens: cached.inputTokens,
        outputTokens: cached.outputTokens,
        latencyMs: 0,
        estimatedCostUsd: 0,
        cacheHit: true,
        providerCalled: false,
      },
    };
  }
  if (cached) normalizationCache.delete(cacheKey);

  if (!fetchImpl) {
    record({ reason: "fetch-unavailable", providerFailed: true, inputTokens: estimatedInputTokens });
    return fallback("fetch-unavailable", undefined, { model: config.model, reason: "fetch-unavailable", providerCalled: false });
  }

  const started = now();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), config.timeoutMs);
  let response: Response;
  try {
    response = await fetchImpl(`${config.baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${config.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: config.model,
        messages: [
          { role: "system", content: system },
          { role: "user", content: user },
        ],
        temperature: 0,
        max_tokens: Math.min(config.maxOutputTokens, MAX_NORMALIZATION_OUTPUT_TOKENS),
        thinking: { type: config.thinking },
        stream: false,
      }),
      signal: controller.signal,
    });
  } catch (error) {
    clearTimeout(timeout);
    const reason = error instanceof Error && error.name === "AbortError" ? "timeout" : "provider-failure";
    const latencyMs = now() - started;
    record({ reason, providerFailed: true, inputTokens: estimatedInputTokens, latencyMs });
    return fallback(reason, undefined, { model: config.model, inputTokens: estimatedInputTokens, latencyMs, reason, providerCalled: true });
  } finally {
    clearTimeout(timeout);
  }

  if (!response.ok) {
    const latencyMs = now() - started;
    const reason = response.status === 429 ? "provider-rate-limit" : response.status === 401 || response.status === 403 ? "provider-auth" : "provider-failure";
    record({ reason, providerFailed: true, inputTokens: estimatedInputTokens, latencyMs });
    return fallback(reason, undefined, { model: config.model, inputTokens: estimatedInputTokens, latencyMs, reason, providerCalled: true });
  }

  let payload: ProviderPayload;
  try {
    payload = (await response.json()) as ProviderPayload;
  } catch {
    const latencyMs = now() - started;
    record({ reason: "provider-invalid-json", providerFailed: true, inputTokens: estimatedInputTokens, latencyMs });
    return fallback("provider-invalid-json", undefined, { model: config.model, latencyMs, providerCalled: true });
  }

  const content = payload.choices?.[0]?.message?.content;
  const inputTokens = typeof payload.usage?.prompt_tokens === "number" && payload.usage.prompt_tokens > 0
    ? payload.usage.prompt_tokens
    : estimatedInputTokens;
  const outputTokens = typeof payload.usage?.completion_tokens === "number" && payload.usage.completion_tokens > 0
    ? payload.usage.completion_tokens
    : estimateTokens(typeof content === "string" ? content : "");
  const latencyMs = now() - started;
  const cost = estimateCostUsd(inputTokens, outputTokens, config.pricing);

  const parsed = typeof content === "string" ? parseQuestionNormalization(content) : { ok: false as const, issues: ["empty-response"] };
  if (!parsed.ok) {
    record({ reason: "validation-failed", validationFailed: true, inputTokens, outputTokens, latencyMs, cost });
    return fallback("validation-failed", { issues: parsed.issues }, {
      model: config.model, inputTokens, outputTokens, latencyMs, estimatedCostUsd: cost,
      reason: "validation-failed", issues: parsed.issues, providerCalled: true,
    });
  }

  const value = parsed.value;
  if (config.cacheMaxEntries > 0) {
    normalizationCache.set(cacheKey, { value, createdAt: now(), model: config.model, inputTokens, outputTokens });
    while (normalizationCache.size > config.cacheMaxEntries) {
      const oldest = normalizationCache.keys().next().value as string | undefined;
      if (oldest === undefined) break;
      normalizationCache.delete(oldest);
    }
  }
  record({ reason: "normalized", success: true, inputTokens, outputTokens, latencyMs, cost });
  return {
    source: "ai",
    originalQuestion: question,
    normalizedQuestion: value.normalizedQuestion,
    language: value.language,
    isEnglish: value.isEnglish,
    subject: value.subject,
    subjects: value.subjects,
    intent: value.intent,
    intents: value.intents,
    temporalContext: value.temporalContext,
    timeframe: value.timeframe,
    requestedAnswerType: value.requestedAnswerType,
    temporalOrientation: value.temporalOrientation,
    referencedEvents: value.referencedEvents,
    embeddedAssumptions: value.embeddedAssumptions,
    unresolvedAmbiguities: value.unresolvedAmbiguities,
    missingInformation: value.missingInformation,
    implicitSubjects: value.implicitSubjects,
    semanticConfidence: value.semanticConfidence,
    uncertain: value.uncertain,
    cached: false,
    fallback: false,
    meta: { model: config.model, inputTokens, outputTokens, latencyMs, estimatedCostUsd: cost, providerCalled: true },
  };
}
