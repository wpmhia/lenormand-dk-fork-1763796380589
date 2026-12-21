import { buildInterpretationPlan } from "./engine";
import { buildContextualNarrative } from "./contextual-narrative";
import type { InterpretationPlan, QuestionIntent, QuestionSubject, Section } from "./schema";
import type { SpreadId } from "@/lib/spread-definitions";
import type { SpreadFacts } from "./structured-facts";
import type { QuestionUnderstandingHint } from "./question-understanding";

export interface ReadingInput {
  spreadId: SpreadId;
  question: string;
  cardIds: number[];
  significatorPreference?: "woman" | "man" | "both";
  originalQuestion?: string;
  /** Validated understanding of the original reading, used to resolve follow-up context. */
  originalUnderstanding?: QuestionUnderstandingHint | null;
  focus?: { subject?: QuestionSubject; intent?: QuestionIntent } | null;
  /** English-normalised understanding supplied by the question-understanding service. */
  understanding?: QuestionUnderstandingHint | null;
}

export type NarrativeSource = "native" | "ai";

export interface NativeReading {
  answer: string;
  reading: string;
  narrativeSource?: NarrativeSource;
  narrativeFallbackReason?: string | null;
  sections: Section[];
  plan: InterpretationPlan;
  missing: string[];
  wordCount: number;
  engineVersion: string;
  facts: SpreadFacts;
  technical: string[];
}

export const ENGINE_VERSION = "lenormand-native.v4";

export async function buildNativeReading(input: ReadingInput): Promise<NativeReading> {
  // DeepSeek understanding is supplied by the application for every real question. Blank
  // questions and fixed daily-card readings run through the native engine without a provider.
  const effectiveUnderstanding = input.understanding ?? null;
  const { plan, facts, rel, aggregation } = buildInterpretationPlan({
    ...input,
    understanding: effectiveUnderstanding,
  });
  const questionForNarrative = effectiveUnderstanding?.normalizedQuestion?.trim() || input.question;
  const narrative = buildContextualNarrative({
    question: questionForNarrative,
    originalQuestion: input.originalQuestion,
    spreadId: input.spreadId,
    cardIds: input.cardIds,
    facts,
    rel,
    aggregation,
    plan,
  });

  return {
    answer: narrative.answer,
    reading: narrative.reading,
    narrativeSource: "native",
    sections: narrative.sections,
    plan,
    missing: narrative.missing,
    wordCount: narrative.wordCount,
    engineVersion: ENGINE_VERSION,
    facts,
    technical: narrative.technical,
  };
}

export async function buildFollowUpReading(
  input: ReadingInput & { originalQuestion: string },
): Promise<NativeReading> {
  const reading = await buildNativeReading(input);
  return {
    ...reading,
    technical: [...reading.technical, "Follow-up on the original spread; no new cards were drawn."],
  };
}

export function applyResultsNarrative(
  reading: NativeReading,
  narrative: { answer: string; reading: string },
): NativeReading {
  const answer = narrative.answer.trim();
  const readingText = narrative.reading.trim();
  const wordCount = `${answer} ${readingText}`.split(/\s+/).filter(Boolean).length;
  return {
    ...reading,
    answer,
    reading: readingText,
    narrativeSource: "ai",
    narrativeFallbackReason: null,
    wordCount,
    technical: [...reading.technical, "Narrative rendered by DeepSeek Flash."],
  };
}

export function recognitionLine(): string {
  return "";
}
