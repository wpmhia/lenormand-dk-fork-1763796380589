import type { SpreadId } from "@/lib/spread-definitions";
import type { QuestionUnderstandingHint } from "@/lib/interpretation/question-understanding";

export interface EditorialReading {
  answer: string;
  reading: string;
}

export interface EditorialInput {
  question: string;
  spreadId: SpreadId;
  cardIds: number[];
  significatorPreference?: "woman" | "man" | "both";
  native: EditorialReading & {
    direction?: string;
    subjects?: string[];
    intents?: string[];
    temporalContext?: string | null;
    timeframe?: string | null;
  };
  focus?: { subject?: string; intent?: string } | null;
  /** English-normalised understanding from DeepSeek (or neutral fallback) for non-English input. */
  understanding?: QuestionUnderstandingHint | null;
}

export interface EditorialUsage {
  model: string;
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
  latencyMs: number;
  estimatedCostUsd: number;
  usageSource: "provider" | "estimated";
}

export interface EditorialMeta {
  providerCalled?: boolean;
  model?: string;
  inputTokens?: number;
  outputTokens?: number;
  latencyMs?: number;
  estimatedCostUsd?: number;
  cacheHit?: boolean;
  reason?: string;
  issues?: string[];
}

export interface EditorialResult {
  enhanced: boolean;
  source: "deepseek" | "native";
  reading: EditorialReading;
  fallback: boolean;
  cached: boolean;
  reason?: string;
  issues?: string[];
  meta?: EditorialMeta;
}
