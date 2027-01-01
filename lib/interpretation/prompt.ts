import {
  buildSymbolicContext,
  formatRelationshipLines,
  formatCardMeaningLines,
  formatCentreLines,
  formatCombinationLines,
  formatDrawnOrderLine,
  formatGridRowLines,
  formatHouseLines,
  formatSignificatorItems,
  GRAND_TABLEAU_HOUSE_CONVENTION,
  GRID_RELATIONSHIP_CONVENTION,
  INTERPRETATION_CONTEXT_VERSION,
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

export const INTERPRETATION_PROMPT_VERSION = "lenormand.hybrid.v2";
export const ANSWER_MAX_OUTPUT_TOKENS = 260;
export const FOLLOW_UP_MAX_OUTPUT_TOKENS = 160;
export const GRAND_TABLEAU_ANSWER_MAX_OUTPUT_TOKENS = 360;
export const GRAND_TABLEAU_COMPLEX_ANSWER_MAX_OUTPUT_TOKENS = 460;
export const GRAND_TABLEAU_FOLLOW_UP_MAX_OUTPUT_TOKENS = 220;
export const GRAND_TABLEAU_COMPLEX_FOLLOW_UP_MAX_OUTPUT_TOKENS = 260;

export interface InterpretationPromptInput extends Omit<InterpretationRequest, "cardIds"> {
  cardIds: number[];
}

export interface BuiltInterpretationPrompt {
  systemPrompt: string;
  userPrompt: string;
  maxOutputTokens: number;
  promptVersion: string;
  contextVersion: string;
}

export interface AnswerLengthGuidance {
  minWords: number;
  maxWords: number;
  maxOutputTokens: number;
}

function isMultiPartQuestion(question: string): boolean {
  const text = question.trim();
  if (!text) return false;
  const questionMarks = (text.match(/\?/g) ?? []).length;
  const phrases = text.split(/[?;.!]\s*/).filter((part) => part.trim().split(/\s+/).length > 2);
  const conjunctions = (text.match(/\b(and|also|plus|while|whereas|but)\b/gi) ?? []).length;
  const wordCount = text.split(/\s+/).filter(Boolean).length;
  return questionMarks > 1 || phrases.length > 1 || (conjunctions >= 2 && wordCount >= 12) || wordCount > 35;
}

/** Answer length scales with the amount of evidence and the number of linked questions. */
export function answerLengthGuidance(
  context: SymbolicContext,
  question: string,
  followUp = false,
): AnswerLengthGuidance {
  const complex = isMultiPartQuestion(question);
  if (followUp) {
    if (context.layout === "grid" && context.houses.length > 0) {
      return complex
        ? {
            minWords: 45,
            maxWords: 85,
            maxOutputTokens: GRAND_TABLEAU_COMPLEX_FOLLOW_UP_MAX_OUTPUT_TOKENS,
          }
        : {
            minWords: 35,
            maxWords: 60,
            maxOutputTokens: GRAND_TABLEAU_FOLLOW_UP_MAX_OUTPUT_TOKENS,
          };
    }
    return {
      minWords: 20,
      maxWords: 45,
      maxOutputTokens: FOLLOW_UP_MAX_OUTPUT_TOKENS,
    };
  }
  if (context.layout === "single") {
    return { minWords: 25, maxWords: 45, maxOutputTokens: ANSWER_MAX_OUTPUT_TOKENS };
  }
  if (context.layout === "line") {
    return context.cards.length <= 3
      ? { minWords: 40, maxWords: 75, maxOutputTokens: ANSWER_MAX_OUTPUT_TOKENS }
      : { minWords: 50, maxWords: 90, maxOutputTokens: ANSWER_MAX_OUTPUT_TOKENS };
  }
  if (context.houses.length > 0) {
    return complex
      ? {
          minWords: 110,
          maxWords: 170,
          maxOutputTokens: GRAND_TABLEAU_COMPLEX_ANSWER_MAX_OUTPUT_TOKENS,
        }
      : {
          minWords: 80,
          maxWords: 125,
          maxOutputTokens: GRAND_TABLEAU_ANSWER_MAX_OUTPUT_TOKENS,
        };
  }
  return { minWords: 60, maxWords: 100, maxOutputTokens: ANSWER_MAX_OUTPUT_TOKENS };
}

export function buildInterpretationSystemPrompt(): string {
  return [
    "You are a Lenormand reader. The user's question may be written in any language; understand it directly and answer in English.",
    "Never use en dashes or em dashes. Use natural punctuation such as commas, colons, parentheses or full stops instead.",
    "Answer the actual question directly. Base the answer on the complete supplied symbolic evidence: the cards, their positions, valid named relationships, houses and traditional cores, following the interpretation standards below.",
    interpretationPrinciplesText(),
    "When the user prompt supplies a subject gender for the person asked about, use it only for pronouns referring to that person; never apply it to other people, and when it is unspecified do not guess gender from names.",
    "You may use the supplied spread geometry, the cards' actual positions, valid card relationships, significators and houses, and the contextual combination notes when synthesising the Answer. Do not treat drawn order as a timeline unless the spread itself defines one. Leave exhaustive card-by-card detail and relationship lists to the separate Reading.",
    "A separate deterministic English Reading explains the cards and their relationships. Do not write a Reading, do not list card definitions and do not enumerate every card. Output only: Answer: <concise English answer whose length is proportionate to the spread and question as specified in the user prompt>.",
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
    "Output only: Answer: <short English answer whose length is proportionate to the question and spread as specified in the user prompt>.",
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

  if (context.houses.length) {
    lines.push("House placements (card occupying each house, distinct from spatial adjacency):");
    lines.push(...formatHouseLines(context));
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
  const length = answerLengthGuidance(context, input.question, followUp);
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
      `Answer in English. Target length: about ${length.minWords}-${length.maxWords} words, scaled to this follow-up and spread. Keep it direct and grounded in the complete evidence above: the cards, their positions, named relationships, houses and traditional meanings. Do not repeat the full Reading.`,
    );
    return {
      systemPrompt: followUpSystemPrompt,
      userPrompt: lines.join("\n"),
      maxOutputTokens: length.maxOutputTokens,
      promptVersion: INTERPRETATION_PROMPT_VERSION,
      contextVersion: INTERPRETATION_CONTEXT_VERSION,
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
    `Answer in English. Target length: about ${length.minWords}-${length.maxWords} words, proportionate to the spread and to all linked parts of the question. Use the complete spread layout, card positions, named valid relationships, significators and houses where relevant, without an exhaustive card-by-card list.`,
  );
  return {
    systemPrompt,
    userPrompt: lines.join("\n"),
    maxOutputTokens: length.maxOutputTokens,
    promptVersion: INTERPRETATION_PROMPT_VERSION,
    contextVersion: INTERPRETATION_CONTEXT_VERSION,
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
