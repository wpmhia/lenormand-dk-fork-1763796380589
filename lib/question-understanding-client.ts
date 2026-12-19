"use client";

import {
  createNeutralQuestionUnderstanding,
  parseQuestionUnderstandingResponse,
  type QuestionUnderstanding,
} from "@/lib/interpretation/question-understanding";

/**
 * Ask the single question-understanding endpoint to convert a user question into the shared
 * English context. Any failure returns the neutral fallback so the caller can keep the reading
 * local. Cards and readings are never part of this request.
 */
export async function requestQuestionUnderstanding(
  question: string,
  signal?: AbortSignal,
  originalQuestion?: string,
): Promise<QuestionUnderstanding> {
  try {
    const payload: { question: string; originalQuestion?: string } = { question };
    if (originalQuestion && originalQuestion !== question) payload.originalQuestion = originalQuestion;
    const response = await fetch("/api/readings/question-understanding", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      cache: "no-store",
      signal,
    });
    if (!response.ok) {
      return createNeutralQuestionUnderstanding(question, `http-${response.status}`);
    }
    const data: unknown = await response.json();
    return (
      parseQuestionUnderstandingResponse(question, data) ??
      createNeutralQuestionUnderstanding(question, "invalid-response")
    );
  } catch {
    return createNeutralQuestionUnderstanding(question, "network-failure");
  }
}
