import {
  QUESTION_INTENTS,
  QUESTION_SUBJECTS,
  type QuestionIntent,
  type QuestionSubject,
} from "@/lib/interpretation/schema";
import {
  createNeutralQuestionUnderstanding,
  isValidQuestionIntent,
  isValidQuestionSubject,
  sanitizeUnderstandingHint,
  type QuestionUnderstanding,
} from "@/lib/interpretation/question-understanding";
import { readEditorialConfig, estimateCostUsd, type EditorialConfig } from "./config";
import { hashEditorialKey } from "./cache";
import { recordEditorialMetric } from "./metrics";
import { estimateTokens } from "./tokens";

export const QUESTION_UNDERSTANDING_PROMPT_VERSION = "lenormand.question-understanding.v1";
const MAX_NORMALIZED_QUESTION_CHARS = 320;
const MAX_NORMALIZATION_OUTPUT_TOKENS = 160;

const SUBJECT_KEYS = QUESTION_SUBJECTS.filter((subject) => subject !== "general").join(", ");
const INTENT_KEYS = QUESTION_INTENTS.filter((intent) => intent !== "general").join(", ");

export const QUESTION_UNDERSTANDING_SYSTEM_PROMPT = [
  "You are the multilingual question-understanding service for an English-language Lenormand card-reading application.",
  "The user question may be in any language. Preserve its meaning, question type, negation, conditions, assumptions, named people and time references. Translate or normalise it into concise natural English (at most 40 words) for the application's English reading output.",
  `Classify only into these existing English subject keys: ${SUBJECT_KEYS}.`,
  `Classify only into these existing English intent keys: ${INTENT_KEYS}.`,
  "Use the single best subject and intent as primary, with at most two secondary values. Use null and empty arrays when the category is unclear or unsupported. Never invent a category.",
  "Do not answer the question. Do not mention cards, spreads or interpretations. Do not add new categories.",
  "If the meaning is uncertain or the question is out of scope, set uncertain true and return empty categories.",
  "If the question is already clear English, return it essentially unchanged with its categories.",
  "Return strict JSON only with these keys: language, isEnglish, normalizedQuestion, subject, subjects, intent, intents, uncertain.",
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
  uncertain: boolean;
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
    const subject = isValidQuestionSubject(record.subject) && record.subject !== "general" ? record.subject : null;
    const subjects = [...new Set(rawSubjects.filter((item): item is QuestionSubject => isValidQuestionSubject(item) && item !== "general"))];
    const intent = isValidQuestionIntent(record.intent) && record.intent !== "general" ? record.intent : null;
    const intents = [...new Set(rawIntents.filter((item): item is QuestionIntent => isValidQuestionIntent(item) && item !== "general"))];
    if (record.subject !== null && record.subject !== undefined && subject === null) {
      issues.push("invalid-subject");
    }
    if (record.intent !== null && record.intent !== undefined && intent === null) {
      issues.push("invalid-intent");
    }
    if (rawSubjects.some((item) => !isValidQuestionSubject(item) || item === "general")) {
      issues.push("invalid-subjects");
    }
    if (rawIntents.some((item) => !isValidQuestionIntent(item) || item === "general")) {
      issues.push("invalid-intents");
    }
    if (!/[A-Za-z]/.test(normalizedQuestion)) issues.push("normalized-question-not-English-script");
    if (subject && !subjects.includes(subject)) subjects.unshift(subject);
    if (intent && !intents.includes(intent)) intents.unshift(intent);
    if (issues.length) return { ok: false, issues };
    const hint = sanitizeUnderstandingHint({
      normalizedQuestion,
      subject,
      subjects,
      intent,
      intents,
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
      temporalContext: null,
      timeframe: null,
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
    temporalContext: null,
    timeframe: null,
    uncertain: value.uncertain,
    cached: false,
    fallback: false,
    meta: { model: config.model, inputTokens, outputTokens, latencyMs, estimatedCostUsd: cost, providerCalled: true },
  };
}
