import type { ProviderFailureCategory } from "@/lib/deepseek-provider";
import type { SpreadId } from "@/lib/spread-definitions";
import type { SubjectGender } from "@/lib/subject-gender";

export interface FollowUpExchange {
  question: string;
  answer: string;
}

export type FollowUpContextEntry =
  | FollowUpExchange
  | { role: "user" | "assistant"; content: string };

export interface InterpretationRequest {
  spreadId: SpreadId;
  question: string;
  originalQuestion?: string;
  cardIds: number[];
  significatorPreference?: "woman" | "man" | "both";
  subjectGender?: SubjectGender;
  followUps?: FollowUpContextEntry[];
  previousFollowUps?: FollowUpContextEntry[];
  followUpHistory?: FollowUpContextEntry[];
}

/** Field aliases accepted for backward-compatible follow-up context. */
export const FOLLOW_UP_CONTEXT_KEY = "followUps";
export const FOLLOW_UP_PREVIOUS_KEY = "previousFollowUps";
export const FOLLOW_UP_LEGACY_KEY = "followUpHistory";

export function isFollowUpRequest(
  input: Pick<
    InterpretationRequest,
    "originalQuestion" | "followUps" | "previousFollowUps" | "followUpHistory"
  >,
): boolean {
  if (typeof input.originalQuestion === "string" && input.originalQuestion.trim().length > 0) {
    return true;
  }
  return getFollowUpContext(input as InterpretationRequest).length > 0;
}

export function normalizeFollowUpContext(
  entries: readonly FollowUpContextEntry[] | null | undefined,
): FollowUpExchange[] {
  if (!Array.isArray(entries)) return [];
  const exchanges: FollowUpExchange[] = [];
  let pendingQuestion: string | null = null;
  for (const entry of entries) {
    if (!entry || typeof entry !== "object") continue;
    if ("question" in entry) {
      const question = typeof entry.question === "string" ? entry.question.trim() : "";
      const answer = typeof entry.answer === "string" ? entry.answer.trim() : "";
      if (question && answer) exchanges.push({ question, answer });
      continue;
    }
    const content = typeof entry.content === "string" ? entry.content.trim() : "";
    if (!content) continue;
    if (entry.role === "user") {
      pendingQuestion = content;
    } else if (entry.role === "assistant") {
      if (pendingQuestion) {
        exchanges.push({ question: pendingQuestion, answer: content });
        pendingQuestion = null;
      }
    }
  }
  return exchanges;
}

export function getFollowUpContext(input: InterpretationRequest): FollowUpExchange[] {
  const raw = input.followUps ?? input.previousFollowUps ?? input.followUpHistory;
  return normalizeFollowUpContext(raw);
}

export interface InterpretationUsage {
  inputTokens: number;
  cachedInputTokens: number;
  uncachedInputTokens: number;
  outputTokens: number;
}

export interface InterpretationMeta {
  model: string;
  providerCalled: boolean;
  providerStatus: number | null;
  failureCategory: ProviderFailureCategory | null;
  finishReason: string | null;
  latencyMs: number;
  peakPeriod: boolean;
  estimatedCostUsd: number;
}

export interface InterpretationSuccess {
  source: "deepseek";
  readingSource: "deterministic" | "none";
  answer: string;
  reading: string;
  usage: InterpretationUsage;
  meta: InterpretationMeta;
}

export interface ModelReading {
  answer: string;
  reading: string;
  source: "deepseek" | "saved";
  model: string;
  technical: string[];
}

export const INTERPRETATION_UNAVAILABLE_MESSAGE =
  "We couldn't generate this reading right now. Please try again.";
