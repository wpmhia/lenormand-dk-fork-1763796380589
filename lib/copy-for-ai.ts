import {
  buildSymbolicContext,
  cardMeaning,
  cardName,
  formatCentreLines,
  formatCombinationLines,
  formatHouseLines,
  formatRelationshipLines,
  formatSignificatorItems,
  GRAND_TABLEAU_HOUSE_CONVENTION_BODY,
  INTERPRETATION_CONTEXT_VERSION,
  type SymbolicContext,
} from "@/lib/interpretation/context";
import { interpretationPrinciplesLines } from "@/lib/interpretation/principles";
import { buildSpreadFacts, type SpreadFacts } from "@/lib/interpretation/structured-facts";
import { stripRedundantReadingHeading } from "@/lib/reading-presentation";
import { getDefinition, type SpreadId } from "@/lib/spread-definitions";
import {
  normalizeFollowUpContext,
  type FollowUpContextEntry,
  type FollowUpExchange,
} from "@/lib/interpretation/types";
import {
  DEFAULT_SUBJECT_GENDER,
  normalizeSubjectGender,
  subjectGenderInstruction,
  type SubjectGender,
} from "@/lib/subject-gender";

export interface RawDrawnCard {
  id: number;
  position?: number;
}

export interface CopyForAiOptions {
  followUpQuestion?: string | null;
  followUpAnswer?: string | null;
  currentFollowUp?: FollowUpExchange | null;
  followUps?: readonly FollowUpContextEntry[] | null;
  previousFollowUps?: readonly FollowUpContextEntry[] | null;
  followUpHistory?: readonly FollowUpContextEntry[] | null;
  modelReading?: { answer: string; reading: string } | null;
  subjectGender?: SubjectGender;
}

export function buildFollowUpCopyText(question: string, answer: string): string {
  return `Follow-up question: ${question.trim()}\n\nAnswer: ${answer.trim()}`;
}

export const AI_CONTEXT_VERSION = INTERPRETATION_CONTEXT_VERSION;

function orderedDrawnCards(drawn: RawDrawnCard[]): RawDrawnCard[] {
  if (!drawn.every((card) => typeof card.position === "number" && Number.isFinite(card.position))) {
    return drawn;
  }
  return drawn
    .map((card, index) => ({ card, index }))
    .sort((a, b) => (a.card.position! - b.card.position!) || (a.index - b.index))
    .map(({ card }) => card);
}

function buildContext(
  spreadId: SpreadId,
  drawn: RawDrawnCard[],
  significatorPreference: "woman" | "man" | "both",
): SymbolicContext | null {
  try {
    return buildSymbolicContext(
      buildSpreadFacts(
        spreadId,
        orderedDrawnCards(drawn).map((card) => card.id),
        significatorPreference,
      ),
    );
  } catch {
    return null;
  }
}

export function buildCopyForAiContext(
  spreadId: SpreadId,
  question: string,
  drawn: RawDrawnCard[],
  significatorPreference: "woman" | "man" | "both" = "both",
  options: CopyForAiOptions = {},
): string {
  const ordered = orderedDrawnCards(drawn);
  const context = buildContext(spreadId, ordered, significatorPreference);
  const spreadLabel = getDefinition(spreadId)?.label ?? spreadId;
  const subjectGender = normalizeSubjectGender(options.subjectGender ?? DEFAULT_SUBJECT_GENDER);
  const lines: string[] = [
    "LENORMAND INTELLIGENCE",
    `Traditional card reading · ${drawn.length} cards · ${spreadLabel}`,
    `Context version: ${AI_CONTEXT_VERSION}`,
    "",
    "## Question",
    question,
    "",
    "## Subject gender",
    subjectGenderInstruction(subjectGender),
  ];
  const previousFollowUps = normalizeFollowUpContext(
    options.followUps ?? options.previousFollowUps ?? options.followUpHistory,
  );
  if (previousFollowUps.length) {
    lines.push("", "## Previous follow-ups");
    for (const exchange of previousFollowUps) {
      lines.push("", `Follow-up question: ${exchange.question}`);
      lines.push(`Follow-up answer: ${exchange.answer}`);
    }
  }
  const legacyQuestion = options.followUpQuestion?.trim() ?? "";
  const legacyAnswer = options.followUpAnswer?.trim() ?? "";
  const currentFollowUp =
    options.currentFollowUp ??
    (legacyQuestion
      ? { question: legacyQuestion, answer: legacyAnswer || null }
      : null);
  if (currentFollowUp) {
    if (currentFollowUp.answer) {
      lines.push("", "## Current follow-up");
      lines.push(`Follow-up question: ${currentFollowUp.question}`);
      lines.push(`Follow-up answer: ${currentFollowUp.answer}`);
    } else {
      lines.push("", "## Follow-up question", currentFollowUp.question);
    }
  }
  lines.push(
    "",
    "## Spread",
    `${spreadLabel} (${spreadId}): ${drawn.length} cards`,
  );
  if (context?.rows && context?.columns) {
    lines.push(`Grid: ${context.rows} rows × ${context.columns} columns, row-major positions.`);
  }
  lines.push("", "## Cards in position");
  if (context) {
    for (const card of context.cards) {
      lines.push(
        `- Position ${card.position}: ${card.name} (card ${card.cardId}). ${card.meaning}`,
      );
    }
    if (context.significators.length) {
      for (const sig of formatSignificatorItems(context)) {
        lines.push(`- Significator: ${sig}`);
      }
    }
  } else {
    for (const [index, card] of ordered.entries()) {
      lines.push(
        `- Position ${index + 1}: ${cardName(card.id)} (card ${card.id}). ${cardMeaning(card.id)}`,
      );
    }
  }

  if (context) {
    const centreLines = formatCentreLines(context);
    if (centreLines.length) {
      lines.push("", "## Centre");
      lines.push(...centreLines);
    }

    lines.push("", "## Geometrical relationships (valid pairs only)");
    lines.push(...formatRelationshipLines(context));

    if (context.combinations.length) {
      lines.push("", "## Contextual combination notes (editorial evidence, not universal pair rules)");
      lines.push(...formatCombinationLines(context));
    }

    if (context.houses.length) {
      lines.push("", "## Houses (Grand Tableau)");
      lines.push(GRAND_TABLEAU_HOUSE_CONVENTION_BODY);
      lines.push(...formatHouseLines(context));
    }
  }

  lines.push(
    "",
    "## Interpretation rules for the external assistant",
    ...interpretationPrinciplesLines(),
    "- Mention only cards present in this spread. Do not invent positions, houses, people or events.",
    "- Card cores are the traditional reference. Combining cards is contextual synthesis, not a fixed pair doctrine.",
    "- Combination notes above are editorial contextual evidence for this spread; do not treat them as universal historical doctrine or mechanical pair lookup.",
  );

  if (options.modelReading?.answer || options.modelReading?.reading) {
    lines.push(
      "",
      "## Reading",
      "Method: the Answer is one concise model call using the original question, drawn cards, positions, named valid relationships, significators, houses and traditional card cores. The Reading is generated by deterministic English NLG from the full spread geometry, card cores and house references. No second model call or fallback engine.",
    );
    if (options.modelReading.answer) {
      lines.push("", `Answer: ${options.modelReading.answer}`);
    }
    const readingBody = stripRedundantReadingHeading(options.modelReading.reading);
    if (readingBody) {
      lines.push("", readingBody);
    }
  }
  return lines.join("\n");
}

export function buildCopyForAIText(
  spreadId: SpreadId,
  question: string,
  drawn: RawDrawnCard[],
  significatorPreference: "woman" | "man" | "both" = "both",
  options: CopyForAiOptions = {},
): string {
  return buildCopyForAiContext(spreadId, question, drawn, significatorPreference, options);
}
