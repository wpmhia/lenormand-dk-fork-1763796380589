import { getCardCatalogMap } from "@/lib/card-catalog";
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

export const AI_CONTEXT_VERSION = "lenormand.context.v6";

const cardMap = getCardCatalogMap();

function cardName(id: number): string {
  return cardMap.get(id)?.name ?? `Card ${id}`;
}

function cardCore(id: number): string {
  return cardMap.get(id)?.meaning.general ?? cardMap.get(id)?.uprightMeaning ?? "";
}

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
): SpreadFacts | null {
  try {
    return buildSpreadFacts(
      spreadId,
      orderedDrawnCards(drawn).map((card) => card.id),
      significatorPreference,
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
  const facts = buildContext(spreadId, ordered, significatorPreference);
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
  if (facts?.rows && facts?.columns) {
    lines.push(`Grid: ${facts.rows} rows × ${facts.columns} columns, row-major positions.`);
  }
  lines.push("", "## Cards in position");
  if (facts) {
    for (const card of facts.cards) {
      lines.push(
        `- Position ${card.position}: ${card.name} (card ${card.cardId}). ${cardCore(card.cardId)}`,
      );
    }
    if (facts.significators.length) {
      for (const sig of facts.significators) {
        lines.push(
          `- Significator: ${cardName(sig.cardId)} at position ${sig.position} (${sig.role})`,
        );
      }
    }
  } else {
    for (const [index, card] of ordered.entries()) {
      lines.push(
        `- Position ${index + 1}: ${cardName(card.id)} (card ${card.id}). ${cardCore(card.id)}`,
      );
    }
  }

  if (facts) {
    lines.push("", "## Geometrical relationships (valid pairs only)");
    for (const pair of facts.pairs) {
      lines.push(
        `- Positions ${pair.positionA}-${pair.positionB}: ${cardName(pair.cardA)} → ${cardName(pair.cardB)}`,
      );
    }
    if (facts.groups.length) {
      lines.push("", "## Spread lines and groups");
      for (const group of facts.groups) {
        lines.push(
          `- ${group.label} [${group.kind}] positions ${group.positions.join("-")}: ${group.cardIds
            .map(cardName)
            .join(" → ")}`,
        );
      }
    }
    if (facts.houses.length) {
      lines.push("", "## Houses (Grand Tableau)");
      lines.push(
        "House P is the domain of card P's core meaning; the card at position P occupies house P.",
      );
      for (const house of facts.houses) {
        lines.push(
          `- House ${house.house} (${cardName(house.house)}): ${cardName(house.cardId)}`,
        );
      }
    }
  }

  lines.push(
    "",
    "## Interpretation rules for the external assistant",
    "- Answer the actual question using the cards, positions and spread method above.",
    "- The question sets the subject, not facts; do not state assumed motives or events as fact.",
    "- Card cores are the traditional reference. Combining cards is contextual synthesis, not a fixed pair doctrine.",
    "- Mention only cards present in this spread. Do not invent positions, houses, people or events.",
    "- Give the strongest symbolic tendency, preserve uncertainty when the evidence is mixed, and avoid guarantees or invented timing.",
  );

  if (options.modelReading?.answer || options.modelReading?.reading) {
    lines.push(
      "",
      "## Reading",
      "Method: the Answer is one concise model call using the original question, drawn cards, significators and traditional card cores. The Reading is generated by deterministic English NLG from the full spread geometry, card cores and house references. No second model call or fallback engine.",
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
