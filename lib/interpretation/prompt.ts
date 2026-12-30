import {
  buildSymbolicContext,
  formatRelationshipLines,
  formatCardMeaningLines,
  formatCentreLines,
  formatCombinationLines,
  formatDrawnOrderLine,
  formatGridRowLines,
  formatSignificatorItems,
  GRAND_TABLEAU_HOUSE_CONVENTION,
  GRID_RELATIONSHIP_CONVENTION,
  type SymbolicContext,
} from "@/lib/interpretation/context";
import { interpretationPrinciplesText } from "@/lib/interpretation/principles";
import { buildSpreadFacts } from "@/lib/interpretation/structured-facts";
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

export function buildInterpretationSystemPrompt(): string {
  return [
    "You are a Lenormand reader. The user's question may be written in any language; understand it directly and answer in English.",
    "Never use en dashes or em dashes. Use natural punctuation such as commas, colons, parentheses or full stops instead.",
    "Answer the actual question directly and concisely. Base the answer on the overall synthesis of the supplied cards, their positions, relationships and traditional cores, following the interpretation standards below.",
    interpretationPrinciplesText(),
    "When the user prompt supplies a subject gender for the person asked about, use it only for pronouns referring to that person; never apply it to other people, and when it is unspecified do not guess gender from names.",
    "You may use the supplied spread geometry, the cards' actual positions, valid card relationships, significators and houses, and the contextual combination notes when synthesising the Answer. Do not treat drawn order as a timeline unless the spread itself defines one. Leave exhaustive card-by-card detail and relationship lists to the separate Reading.",
    "A separate deterministic English Reading explains the cards and their relationships. Do not write a Reading, do not list card definitions and do not enumerate every card. Output only: Answer: <concise English answer, about 40-75 words>.",
  ].join("\n");
}

const systemPrompt = buildInterpretationSystemPrompt();

export function buildFollowUpSystemPrompt(): string {
  return [
    "You are a Lenormand reader. The user's follow-up question may be written in any language; understand it directly and answer in English.",
    "Use the existing cards, their positions, the original question, traditional card meanings, contextual combination notes and previous follow-ups, applying the same interpretation standards.",
    "Give one short, direct Lenormand answer to the current follow-up question. Do not repeat the full Reading, list card definitions or enumerate every card.",
    "When the user prompt supplies a subject gender for the person asked about, use it only for pronouns referring to that person; never apply it to other people, and when it is unspecified do not guess gender from names.",
    interpretationPrinciplesText(),
    "Never use en dashes or em dashes. Use natural punctuation such as commas, colons, parentheses or full stops instead.",
    "Output only: Answer: <short English answer, about 20-45 words>.",
  ].join("\n");
}

const followUpSystemPrompt = buildFollowUpSystemPrompt();

function appendSpreadContext(
  lines: string[],
  context: SymbolicContext,
  options: { inlineMeanings: boolean; significatorLabel: string },
): void {
  if (context.layout === "grid") {
    lines.push(
      `Grid: ${context.rows}x${context.columns} (row-major, rows top to bottom, columns left to right).`,
    );
    lines.push("Cards in drawn order:");
    lines.push(...formatGridRowLines(context, { inlineMeanings: options.inlineMeanings }));
    lines.push(GRID_RELATIONSHIP_CONVENTION);
    if (context.houses.length) {
      lines.push(GRAND_TABLEAU_HOUSE_CONVENTION);
    }
  } else {
    lines.push(formatDrawnOrderLine(context, { inlineMeanings: options.inlineMeanings }));
  }

  lines.push(...formatCentreLines(context));

  if (context.layout !== "grid") {
    lines.push(...formatRelationshipLines(context));
  } else if (context.pairs.length) {
    lines.push("Valid adjacent pairs (positions):");
    lines.push(...formatRelationshipLines(context));
  }

  if (context.combinations.length) {
    lines.push(
      "Contextual combination notes (editorial evidence for these valid relationships, not universal pair rules):",
    );
    lines.push(...formatCombinationLines(context));
  }

  if (!options.inlineMeanings) {
    lines.push("Traditional meanings of drawn cards:");
    lines.push(...formatCardMeaningLines(context));
  }

  if (context.significators.length) {
    lines.push(`${options.significatorLabel}: ${formatSignificatorItems(context).join(", ")}`);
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
  const context = buildSymbolicContext(facts);
  const lines: string[] = [];
  const followUp = isFollowUpRequest(input);
  if (followUp) {
    lines.push(`Original question: ${input.originalQuestion!.trim()}`);
    lines.push(subjectGenderInstruction(input.subjectGender));
    lines.push(`Spread: ${input.spreadId} (${context.spreadLabel})`);
    appendSpreadContext(lines, context, {
      inlineMeanings: true,
      significatorLabel: "Significators",
    });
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
  lines.push(`Spread: ${input.spreadId} (${context.spreadLabel})`);
  appendSpreadContext(lines, context, {
    inlineMeanings: false,
    significatorLabel: "Significators present",
  });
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
