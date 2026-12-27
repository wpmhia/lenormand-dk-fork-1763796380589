import { CARD_CATALOG } from "@/lib/card-catalog";
import { buildSpreadFacts } from "@/lib/interpretation/structured-facts";
import type { SpreadId } from "@/lib/spread-definitions";
import {
  getFollowUpContext,
  isFollowUpRequest,
  type InterpretationRequest,
} from "@/lib/interpretation/types";
import { subjectGenderInstruction } from "@/lib/subject-gender";

export const INTERPRETATION_PROMPT_VERSION = "lenormand.hybrid.v1";
export const ANSWER_MAX_OUTPUT_TOKENS = 260;
export const FOLLOW_UP_MAX_OUTPUT_TOKENS = 160;

export interface InterpretationPromptInput extends Omit<InterpretationRequest, "cardIds"> {
  cardIds: number[];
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
    "Answer the actual question directly and concisely, focusing on the overall synthesis of the supplied cards and their traditional cores.",
    "State the strongest symbolic tendency directly. When the question presents alternatives, identify which alternative is better supported by the actual spread. Explain the decisive evidence concisely. Preserve uncertainty only where the cards genuinely warrant it. Do not force certainty, invent outcomes or conclude with generic conditional advice.",
    "The user has deliberately consulted a Lenormand oracle and expects a meaningful symbolic interpretation. Begin with the strongest symbolic answer supported by the cards, not with a disclaimer about oracle readings. Avoid artificially balancing opposite possibilities, unnecessary hedging, repeated uncertainty and generic conditional advice. Express genuine ambiguity only where the spread warrants it. Keep symbolic interpretations distinct from factual assertions without inventing personal facts or events.",
    "When the user prompt supplies a subject gender for the person asked about, use it only for pronouns referring to that person; never apply it to other people, and when it is unspecified do not guess gender from names.",
    "You may use the supplied spread geometry, the cards' actual positions, valid card relationships, significators and houses when synthesising the Answer. Do not treat drawn order as a timeline unless the spread itself defines one. Leave exhaustive card-by-card detail and relationship lists to the separate Reading.",
    "A separate deterministic English Reading explains the cards and their relationships. Do not write a Reading, do not list card definitions and do not enumerate every card. Output only: Answer: <concise English answer, about 40-75 words>.",
    "",
    "Traditional card cores:",
    cardCores,
  ].join("\n");
}

const systemPrompt = buildInterpretationSystemPrompt();

export function buildFollowUpSystemPrompt(): string {
  return [
    "You are a Lenormand reader. The user's follow-up question may be written in any language; understand it directly and answer in English.",
    "Use the existing cards, their positions, the original question, traditional card meanings and previous follow-ups.",
    "Give one short, direct Lenormand answer to the current follow-up question. Do not repeat the full Reading, list card definitions or enumerate every card.",
    "When the user prompt supplies a subject gender for the person asked about, use it only for pronouns referring to that person; never apply it to other people, and when it is unspecified do not guess gender from names.",
    "Avoid generic coaching, psychological advice, unnecessary qualifications and repetition. Do not invent facts, motives, causes, timing, outcomes or probabilities.",
    "The user has deliberately consulted a Lenormand oracle and expects a meaningful symbolic interpretation. Begin with the strongest symbolic answer supported by the cards, not with a disclaimer about oracle readings. Avoid artificially balancing opposite possibilities, unnecessary hedging, repeated uncertainty and generic conditional advice. Express genuine ambiguity only where the spread warrants it. Keep symbolic interpretations distinct from factual assertions without inventing personal facts or events.",
    "Never use en dashes or em dashes. Use natural punctuation such as commas, colons, parentheses or full stops instead.",
    "Output only: Answer: <short English answer, about 20-45 words>.",
  ].join("\n");
}

const followUpSystemPrompt = buildFollowUpSystemPrompt();

function cardCore(id: number): string {
  return cardMap.get(id)?.meaning.general ?? cardMap.get(id)?.uprightMeaning ?? "";
}

function appendSpreadGeometry(
  lines: string[],
  facts: ReturnType<typeof buildSpreadFacts>,
  includeCardMeanings = false,
): void {
  const label = (id: number) =>
    includeCardMeanings ? `${cardName(id)} (${cardCore(id)})` : cardName(id);
  if (facts.layout === "grid") {
    lines.push(
      `Grid: ${facts.rows}x${facts.columns} (row-major, rows top to bottom, columns left to right).`,
    );
    lines.push("Cards in drawn order:");
    const rowGroups = facts.groups.filter((group) => group.kind === "row");
    for (const [index, group] of rowGroups.entries()) {
      lines.push(
        `Row ${index + 1}: ${group.cardIds
          .map((cardId, cell) => `${group.positions[cell]} ${label(cardId)}`)
          .join(" | ")}`,
      );
    }
    lines.push(
      "Read the grid by its actual rows, columns and adjacent cells; these are the valid card relationships for this layout.",
    );
    if (facts.houses.length) {
      lines.push(
        "Grand Tableau houses: House P is the domain of card P's core meaning; the card at position P occupies house P.",
      );
    }
  } else if (facts.layout === "line") {
    lines.push(
      `Cards in drawn order (left to right): ${facts.cards
        .map((card) => `${card.position} ${label(card.cardId)}`)
        .join(" | ")}`,
    );
  } else {
    lines.push(
      `Cards in drawn order: ${facts.cards
        .map((card) => `${card.position} ${label(card.cardId)}`)
        .join(" | ")}`,
    );
  }
}

export function buildInterpretationPrompt(
  input: InterpretationPromptInput,
): BuiltInterpretationPrompt {
  const facts = buildSpreadFacts(
    input.spreadId,
    input.cardIds,
    input.significatorPreference ?? "both",
  );
  const lines: string[] = [];
  const followUp = isFollowUpRequest(input);
  if (followUp) {
    lines.push(`Original question: ${input.originalQuestion!.trim()}`);
    lines.push(subjectGenderInstruction(input.subjectGender));
    lines.push(`Spread: ${input.spreadId}`);
    appendSpreadGeometry(lines, facts, true);
    if (facts.significators.length) {
      lines.push(
        `Significators: ${facts.significators
          .map((sig) => `${cardName(sig.cardId)} at position ${sig.position} (${sig.role})`)
          .join(", ")}`,
      );
    }
    const previous = getFollowUpContext(input);
    if (previous.length) {
      lines.push("Previous follow-ups:");
      for (const exchange of previous) {
        lines.push(`- Question: ${exchange.question}`);
        lines.push(`  Answer: ${exchange.answer}`);
      }
    }
    lines.push(`Current follow-up question: ${input.question}`);
    lines.push(
      "Answer in English. Keep the answer short and direct (about 20-45 words), grounded in the cards, their positions and traditional meanings above. Do not repeat the full Reading.",
    );
    return {
      systemPrompt: followUpSystemPrompt,
      userPrompt: lines.join("\n"),
      maxOutputTokens: FOLLOW_UP_MAX_OUTPUT_TOKENS,
      promptVersion: INTERPRETATION_PROMPT_VERSION,
    };
  }
  lines.push(`Question: ${input.question}`);
  lines.push(subjectGenderInstruction(input.subjectGender));
  lines.push(`Spread: ${input.spreadId}`);
  appendSpreadGeometry(lines, facts);
  if (facts.significators.length) {
    lines.push(
      `Significators present: ${facts.significators
        .map((sig) => `${cardName(sig.cardId)} at position ${sig.position} (${sig.role})`)
        .join(", ")}`,
    );
  }
  lines.push(
    "Answer in English. Keep the answer direct and concise (about 40-75 words). Use the spread layout, card positions, valid relationships, significators and houses where relevant.",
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
