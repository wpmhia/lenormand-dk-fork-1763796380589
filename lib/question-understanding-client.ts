"use client";

import {
  createNeutralQuestionUnderstanding,
  isValidQuestionIntent,
  isValidQuestionSubject,
  sanitizeUnderstandingHint,
  type QuestionUnderstanding,
} from "@/lib/interpretation/question-understanding";

function sanitizeResponse(question: string, data: unknown): QuestionUnderstanding | null {
  if (!data || typeof data !== "object") return null;
  const record = data as Record<string, unknown>;
  if (record.source !== "ai" || typeof record.normalizedQuestion !== "string") return null;
  const normalizedQuestion = record.normalizedQuestion.trim();
  if (!normalizedQuestion) return null;
  const subject = isValidQuestionSubject(record.subject) && record.subject !== "general" ? record.subject : null;
  const subjects = Array.isArray(record.subjects)
    ? record.subjects.filter((item): item is QuestionUnderstanding["subject"] & string => isValidQuestionSubject(item) && item !== "general")
    : [];
  const intent = isValidQuestionIntent(record.intent) && record.intent !== "general" ? record.intent : null;
  const intents = Array.isArray(record.intents)
    ? record.intents.filter((item): item is NonNullable<QuestionUnderstanding["intent"]> => isValidQuestionIntent(item) && item !== "general")
    : [];
  const hint = sanitizeUnderstandingHint({
    normalizedQuestion,
    subject,
    subjects: subjects as QuestionUnderstanding["subjects"],
    intent,
    intents,
    temporalContext: typeof record.temporalContext === "string" ? record.temporalContext : null,
    timeframe: typeof record.timeframe === "string" ? record.timeframe : null,
    requestedAnswerType: record.requestedAnswerType as never,
    temporalOrientation: record.temporalOrientation as never,
    referencedEvents: record.referencedEvents as never,
    implicitSubjects: record.implicitSubjects as never,
    embeddedAssumptions: record.embeddedAssumptions as never,
    unresolvedAmbiguities: record.unresolvedAmbiguities as never,
    missingInformation: record.missingInformation as never,
    semanticConfidence: typeof record.semanticConfidence === "number" ? record.semanticConfidence : undefined,
    uncertain: typeof record.uncertain === "boolean" ? record.uncertain : false,
  });
  return {
    source: "ai",
    originalQuestion: question,
    normalizedQuestion: hint.normalizedQuestion,
    language: typeof record.language === "string" ? record.language : null,
    isEnglish: typeof record.isEnglish === "boolean" ? record.isEnglish : false,
    subject: hint.subject ?? null,
    subjects: hint.subjects,
    intent: hint.intent ?? null,
    intents: hint.intents,
    temporalContext: hint.temporalContext ?? null,
    timeframe: hint.timeframe ?? null,
    requestedAnswerType: hint.requestedAnswerType ?? null,
    temporalOrientation: hint.temporalOrientation ?? null,
    referencedEvents: hint.referencedEvents ?? [],
    embeddedAssumptions: hint.embeddedAssumptions ?? [],
    unresolvedAmbiguities: hint.unresolvedAmbiguities ?? [],
    missingInformation: hint.missingInformation ?? [],
    implicitSubjects: hint.implicitSubjects ?? [],
    semanticConfidence: hint.semanticConfidence ?? 0,
    uncertain: Boolean(hint.uncertain),
    cached: Boolean(record.cached),
    fallback: Boolean(record.fallback),
    reason: typeof record.reason === "string" ? record.reason : undefined,
    issues: Array.isArray(record.issues) ? record.issues.filter((item): item is string => typeof item === "string") : undefined,
    meta: typeof record.meta === "object" && record.meta !== null ? (record.meta as QuestionUnderstanding["meta"]) : undefined,
  };
}

/**
 * Multilingual question understanding. The original question is preserved verbatim in the
 * request. If the service is unavailable, disabled or fails, a neutral understanding is returned
 * so the native engine produces an English contextual reading without inventing a subject.
 */
export async function requestQuestionUnderstanding(
  question: string,
  signal?: AbortSignal,
): Promise<QuestionUnderstanding> {
  try {
    const response = await fetch("/api/readings/question-understanding", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ question }),
      cache: "no-store",
      signal,
    });
    if (!response.ok) {
      return createNeutralQuestionUnderstanding(question, `http-${response.status}`);
    }
    const data: unknown = await response.json();
    return sanitizeResponse(question, data) ?? createNeutralQuestionUnderstanding(question, "invalid-response");
  } catch {
    return createNeutralQuestionUnderstanding(question, "network-failure");
  }
}
