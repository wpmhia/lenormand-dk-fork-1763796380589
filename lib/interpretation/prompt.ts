import { CARD_CATALOG } from "@/lib/card-catalog";
import { buildSpreadFacts } from "@/lib/interpretation/structured-facts";
import type { SpreadId } from "@/lib/spread-definitions";

export const INTERPRETATION_PROMPT_VERSION = "lenormand.hybrid.v1";
export const ANSWER_MAX_OUTPUT_TOKENS = 260;

export interface InterpretationPromptInput {
  spreadId: SpreadId;
  question: string;
  originalQuestion?: string;
  cardIds: number[];
  significatorPreference?: "woman" | "man" | "both";
}

export interface BuiltInterpretationPrompt {
  systemPrompt: string;
  userPrompt: string;
  maxOutputTokens: number;
  promptVersion: string;
}

const cardMap = new Map(CARD_CATALOG.map((card) => [card.id, card]));

function cardName(id: number): string {
  return cardMap.get(id)?.name ?? `Card ${id}`;
}

export function buildInterpretationSystemPrompt(): string {
  const cardCores = CARD_CATALOG.slice()
    .sort((a, b) => a.id - b.id)
    .map((card) => `${card.id} ${card.name}: ${card.meaning.general}`)
    .join("\n");
  return [
    "You are a Lenormand reader. The user's question may be written in any language; understand it directly and answer in English.",
    "Never use en dashes or em dashes. Use natural punctuation such as commas, colons, parentheses or full stops instead.",
    "Answer the actual question directly and concisely, focusing on the overall synthesis of the supplied cards and their traditional cores. Weigh supporting and challenging evidence. Do not invent facts, motives, causes, timing, outcomes or probabilities, and do not promise an outcome.",
    "Do not state or imply card positions, card order as a timeline, adjacency, directions (above, below, left, right), houses, house ownership or house occupancy; leave all positional and card-by-card details to the separate Reading. Never infer a house relationship from a card number or position.",
    "A separate deterministic English Reading explains the cards and their relationships. Do not write a Reading, do not list card definitions and do not enumerate cards. Output only: Answer: <concise English answer, about 40-75 words>.",
    "",
    "Traditional card cores:",
    cardCores,
  ].join("\n");
}

const systemPrompt = buildInterpretationSystemPrompt();

export function buildInterpretationPrompt(
  input: InterpretationPromptInput,
): BuiltInterpretationPrompt {
  const facts = buildSpreadFacts(
    input.spreadId,
    input.cardIds,
    input.significatorPreference ?? "both",
  );
  const lines: string[] = [];
  if (input.originalQuestion && input.originalQuestion !== input.question) {
    lines.push(`Earlier question: ${input.originalQuestion}`);
    lines.push(`Follow-up question: ${input.question}`);
  } else {
    lines.push(`Question: ${input.question}`);
  }
  lines.push(`Spread: ${input.spreadId}`);
  lines.push(
    `Cards present (unordered): ${facts.cards
      .map((card) => cardName(card.cardId))
      .sort()
      .join(", ")}`,
  );
  if (facts.significators.length) {
    lines.push(
      `Significators present: ${facts.significators
        .map((sig) => (sig.cardId === 29 ? "Woman" : "Man"))
        .join(", ")}`,
    );
  }
  lines.push(
    "Answer in English. Keep the answer direct and concise (about 40-75 words). Do not mention positions, adjacency, directions, timing or houses.",
  );
  return {
    systemPrompt,
    userPrompt: lines.join("\n"),
    maxOutputTokens: ANSWER_MAX_OUTPUT_TOKENS,
    promptVersion: INTERPRETATION_PROMPT_VERSION,
  };
}

function normalizeLongDashes(text: string): string {
  return text
    .replace(/(\d)[ \t]*[\u2013\u2014][ \t]*(\d)/g, "$1-$2")
    .replace(/[ \t]+[\u2013\u2014][ \t]+/g, ", ")
    .replace(/[ \t]*\u2014[ \t]*/g, ", ")
    .replace(/[ \t]*\u2013[ \t]*/g, "-")
    .replace(/^[ \t]*,[ \t]*/gm, "")
    .replace(/,([ \t]*[.,;:!?])/g, "$1")
    .replace(/,[ \t]*,/g, ",")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/,[ \t]*$/gm, "")
    .trim();
}

export function parseInterpretationOutput(content: string): string | null {
  const text = content.trim();
  if (/^(?:Reading|Explanation):/im.test(text)) return null;
  const match = text.match(/^Answer:\s*([\s\S]*)$/im);
  const answer = match?.[1]?.trim();
  return answer ? normalizeLongDashes(answer) : null;
}
