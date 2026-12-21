"use client";

import {
  parseQuestionUnderstandingResponse,
  type QuestionUnderstanding,
} from "@/lib/interpretation/question-understanding";

export class QuestionUnderstandingUnavailableError extends Error {
  constructor(readonly reason: string) {
    super("Question understanding is temporarily unavailable.");
    this.name = "QuestionUnderstandingUnavailableError";
  }
}

/**
 * Ask the single question-understanding endpoint to convert a user question into the shared
 * English context. Failures are surfaced to the caller so the UI can show a retryable error;
 * cards and readings are never part of this request and no local interpretation fallback exists.
 */
export async function requestQuestionUnderstanding(
  question: string,
  signal?: AbortSignal,
  originalQuestion?: string,
  conversationContext?: string,
): Promise<QuestionUnderstanding> {
  const payload: { question: string; originalQuestion?: string; conversationContext?: string } = { question };
  if (originalQuestion && originalQuestion !== question) payload.originalQuestion = originalQuestion;
  if (conversationContext?.trim()) payload.conversationContext = conversationContext.trim().slice(0, 3000);
  let response: Response;
  try {
    response = await fetch("/api/readings/question-understanding", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      cache: "no-store",
      signal,
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") throw error;
    throw new QuestionUnderstandingUnavailableError("network-failure");
  }
  if (!response.ok) {
    throw new QuestionUnderstandingUnavailableError(`http-${response.status}`);
  }
  let data: unknown;
  try {
    data = await response.json();
  } catch {
    throw new QuestionUnderstandingUnavailableError("invalid-response");
  }
  const parsed = parseQuestionUnderstandingResponse(question, data);
  if (!parsed) throw new QuestionUnderstandingUnavailableError("invalid-response");
  return parsed;
}
