import type { ProviderFailureCategory } from "@/lib/deepseek-provider";
import type { SpreadId } from "@/lib/spread-definitions";

export interface InterpretationRequest {
  spreadId: SpreadId;
  question: string;
  originalQuestion?: string;
  cardIds: number[];
  significatorPreference?: "woman" | "man" | "both";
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
  readingSource: "deterministic";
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
