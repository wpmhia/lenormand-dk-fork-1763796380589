import { buildInterpretationPlan } from "./engine";
import { buildContextualNarrative } from "./contextual-narrative";
import type { InterpretationPlan, QuestionIntent, QuestionSubject } from "./schema";
import type { SpreadId } from "@/lib/spread-definitions";
import type { SpreadFacts } from "./structured-facts";
import type { Plan } from "@/lib/nlg";
import {
  createNeutralQuestionUnderstanding,
  isReliablyNonEnglishQuestion,
  type QuestionUnderstandingHint,
} from "./question-understanding";

export interface ReadingInput {
  spreadId: SpreadId;
  question: string;
  cardIds: number[];
  significatorPreference?: "woman" | "man" | "both";
  originalQuestion?: string;
  focus?: { subject?: QuestionSubject; intent?: QuestionIntent } | null;
  /** English-normalised understanding from the understanding service (or neutral fallback) for non-English input. */
  understanding?: QuestionUnderstandingHint | null;
}

export interface NativeReading {
  answer: string;
  reading: string;
  sections: Plan["sections"];
  plan: InterpretationPlan;
  missing: string[];
  wordCount: number;
  engineVersion: string;
  facts: SpreadFacts;
  technical: string[];
}

export const ENGINE_VERSION = "lenormand-native.v4";

export async function buildNativeReading(input: ReadingInput): Promise<NativeReading> {
  const explicitUnderstanding = input.understanding ?? null;
  const effectiveUnderstanding =
    explicitUnderstanding ??
    (isReliablyNonEnglishQuestion(input.question)
      ? createNeutralQuestionUnderstanding(input.question, "neutral-fallback")
      : null);

  // Never run the English-only NLP.js classifier on a question that is waiting for multilingual understanding or has fallen back to neutral contextual interpretation.
  let nlu = null;
  if (!effectiveUnderstanding) {
    const { classifyQuestion } = await import("../nlu/engine");
    nlu = await classifyQuestion(input.question).catch(() => null);
  }
  const { plan, facts, rel, aggregation } = buildInterpretationPlan(
    { ...input, understanding: effectiveUnderstanding },
    nlu,
  );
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

export function recognitionLine(): string {
  return "";
}
