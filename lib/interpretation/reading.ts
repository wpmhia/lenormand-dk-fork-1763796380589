import { buildSpreadFacts } from "@/lib/interpretation/structured-facts";
import type {
  InterpretationRequest,
  InterpretationSuccess,
  ModelReading,
} from "@/lib/interpretation/types";

function spreadTechnicalLines(input: InterpretationRequest): string[] {
  const facts = buildSpreadFacts(
    input.spreadId,
    input.cardIds,
    input.significatorPreference ?? "both",
  );
  return [
    `Spread: ${input.spreadId} (${facts.cardCount} cards)`,
    `Cards: ${facts.cards
      .map((card) => `${card.position}. ${card.name}`)
      .join(", ")}`,
  ];
}

export function createModelReading(
  input: InterpretationRequest,
  success: InterpretationSuccess,
): ModelReading {
  return {
    answer: success.answer,
    reading: success.reading,
    source: "deepseek",
    model: success.meta.model,
    technical: [
      ...spreadTechnicalLines(input),
      `Model: ${success.meta.model}; one provider call`,
      `Usage: ${success.usage.inputTokens} input (${success.usage.cachedInputTokens} cached), ${success.usage.outputTokens} output tokens`,
      `Latency: ${success.meta.latencyMs} ms`,
      `Source: ${success.meta.model}; original question, drawn cards, positions and traditional card cores.`,
    ],
  };
}

export function createStoredModelReading(input: {
  spreadId: InterpretationRequest["spreadId"];
  cardIds: number[];
  answer: string;
  reading: string;
}): ModelReading {
  return {
    answer: input.answer,
    reading: input.reading,
    source: "saved",
    model: "saved",
    technical: [
      ...spreadTechnicalLines({
        spreadId: input.spreadId,
        cardIds: input.cardIds,
        question: "",
      }),
      "Source: saved reading.",
    ],
  };
}
