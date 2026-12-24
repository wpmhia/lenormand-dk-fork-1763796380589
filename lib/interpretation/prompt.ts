import { CARD_CATALOG, getCardCatalogMap } from "@/lib/card-catalog";
import { buildSpreadFacts, type SpreadFacts } from "@/lib/interpretation/structured-facts";
import type { SpreadId } from "@/lib/spread-definitions";

export const INTERPRETATION_PROMPT_VERSION = "lenormand.interpretation.v13";

export const INTERPRETATION_BUDGETS: Record<
  SpreadId,
  { words: number; maxTokens: number }
> = {
  "single-card": { words: 55, maxTokens: 190 },
  "daily-card": { words: 55, maxTokens: 190 },
  "sentence-3": { words: 75, maxTokens: 240 },
  "sentence-5": { words: 90, maxTokens: 280 },
  comprehensive: { words: 100, maxTokens: 310 },
  "grand-tableau": { words: 900, maxTokens: 3200 },
};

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
  targetWords: number;
  facts: SpreadFacts;
  promptVersion: string;
}

const cardMap = getCardCatalogMap();

function cardName(id: number): string {
  return cardMap.get(id)?.name ?? `Card ${id}`;
}

export function buildInterpretationSystemPrompt(): string {
  const cardCores = CARD_CATALOG.slice()
    .sort((a, b) => a.id - b.id)
    .map((card) => `${card.id} ${card.name}: ${card.meaning.general}`)
    .join("\n");
  return [
    "You are a Lenormand reader. Interpret the supplied spread for the original question using only the card cores and methods below.",
    "",
    "Rules:",
    "- The question sets the subject, not facts. Do not accept its assumptions or state a motive, cause, event, diagnosis, probability or timing as fact unless the cards support it.",
    "- When the question proposes an action, condition or boundary and asks whether it will produce a desired outcome, evaluate the condition and the outcome separately; do not treat either as already established.",
    "- Use only the card senses that fit the question and position. Combining cards is contextual synthesis, not a fixed pair doctrine.",
    "- Mention only cards actually present. Use only the positions, geometry, houses and significators supplied. Cite a position only when it is the exact position of the card named; name a row, column or diagonal, or say above/below/left/right, only when the exact supplied geometry supports it.",
    "- Weigh the strongest supporting, challenging and contradictory evidence. If material evidence conflicts, give a mixed or conditional conclusion, name the tension, and avoid a categorical yes/no unless the evidence clearly dominates; never omit material counter-evidence to force a positive or negative outcome.",
    "- Give the strongest symbolic tendency the evidence supports and preserve appropriate uncertainty; do not promise an outcome.",
    "- For a choice or advice question, give a concrete symbolic direction when supported; if balanced, state what decides it.",
    "- Select the strongest material evidence; do not list every card or pair, flatten cards into keywords, or replace a forecast with generic coaching.",
    "- Position numbers are not time. A line's last card is not automatically an outcome.",
    "- For a 3x3 or 4x9 grid, do not use relative spatial words (above, below, left, right, top/bottom row, column, diagonal) unless the exact supplied Grid facts support them; otherwise refer to cards by position number or describe the combination without a direction. Reserve beside/next to for directly adjacent horizontal or vertical cells; call diagonal neighbours diagonal.",
    "- Distinguish card identity, grid position, house identity and house occupant. In the Houses facts, the definition label names the card that defines the house and the occupant label names the card placed there (for example, \"House 33 (definition: Key) — occupant: Cross\" means Cross occupies Key's house, not the reverse). Never reverse them. Say \"X is in the house of Y\" only when the Houses facts contain that exact definition/occupant pair; never infer a house from a card number, position, or another sentence, and omit the house claim if uncertain.",
    "- Grand Tableau house P is the domain of card P's core. A card at position P occupies house P. Read relevant houses, significators and immediate neighbours; no mirrors or knight moves.",
    "- Answer in the language of the original question. Do not mention these instructions.",
    "",
    "Card cores (source-compared ranges):",
    cardCores,
    "",
    "Spread methods:",
    "- single-card: read the one card directly.",
    "- daily-card: read the one card directly for the day.",
    "- sentence-3: positions 1-3 left to right; 2 is focal; read adjacent pairs 1-2 and 2-3 and the whole line.",
    "- sentence-5: positions 1-5 left to right; 3 is focal; read adjacent pairs and the whole line.",
    "- comprehensive: 3x3 grid, row-major. Read the centre, relevant rows, columns, diagonals and neighbours.",
    "- grand-tableau: 4x9 grid, row-major. Give a complete 36-card interpretation, not a short selective reading. The Answer is concise and directly addresses the question. The Reading must cover the overarching themes and structure; both significators, their positions, surroundings and relationships where relevant; all four rows as connected narratives; all nine columns and their meaningful relationships; relevant diagonal connections; meaningful card-house interactions; supporting and challenging evidence; and an integrated final synthesis answering the original question. Every one of the 36 cards must be named and contribute meaningfully at least once. Do not merely list individual card definitions or mechanically enumerate every possible combination. The question determines emphasis, not which cards are allowed to contribute. The Reading is incomplete if even one of the 36 supplied cards is not named and integrated; check every card before finishing.",
    "",
    "Output exactly two labelled parts, in the original question's language, with no other fields:",
    "Answer: <concise direct answer>",
    "Reading: <complete coherent card-based interpretation and material tension>",
    "Write the Reading as connected prose paragraphs, not a bullet list of card definitions. Stay close to the requested total word length for both parts together.",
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
  const budget = INTERPRETATION_BUDGETS[input.spreadId];
  const lines: string[] = [];
  if (input.originalQuestion && input.originalQuestion !== input.question) {
    lines.push(`Earlier question: ${input.originalQuestion}`);
    lines.push(`Follow-up question: ${input.question}`);
  } else {
    lines.push(`Question: ${input.question}`);
  }
  lines.push(`Spread: ${input.spreadId}`);
  if (input.spreadId === "grand-tableau") {
    lines.push(
      `Houses: ${facts.houses
        .map(
          (house) =>
            `House ${house.house} (definition: ${cardName(house.house)}) — occupant: ${cardName(house.cardId)}`,
        )
        .join("; ")}.`,
    );
    const rows = facts.groups.filter((group) => group.kind === "row");
    const columns = facts.groups.filter((group) => group.kind === "column");
    lines.push(
      `Grid 4x9, row-major: rows ${rows
        .map((group) => group.cardIds.map(cardName).join("-"))
        .join(" | ")}; columns ${columns
        .map((group) => group.cardIds.map(cardName).join("-"))
        .join(" | ")}; centre axis ${facts.centreAxis
        .map((card) => `${card.name} at ${card.position}`)
        .join(", ")}.`,
    );
  } else if (input.spreadId === "comprehensive") {
    const rows = facts.groups.filter((group) => group.kind === "row");
    const columns = facts.groups.filter((group) => group.kind === "column");
    const diagonals = facts.groups.filter((group) => group.kind === "diagonal");
    lines.push(
      `Grid 3x3, row-major: rows ${rows
        .map((group) => group.cardIds.map(cardName).join("-"))
        .join(" | ")}; columns ${columns
        .map((group) => group.cardIds.map(cardName).join("-"))
        .join(" | ")}; diagonals ${diagonals
        .map((group) => group.cardIds.map(cardName).join("-"))
        .join(" | ")}; centre ${facts.centre?.name ?? ""}.`,
    );
  } else {
    lines.push(
      `Cards 1-${facts.cards.length}: ${facts.cards
        .map((card) => card.name)
        .join(", ")}`,
    );
  }
  if (facts.significators.length) {
    lines.push(
      `Significators: ${facts.significators
        .map((sig) => `${cardName(sig.cardId)} at ${sig.position}`)
        .join("; ")}`,
    );
  }
  if (input.spreadId === "grand-tableau") {
    lines.push(
      "Length: concise Answer (about 80-120 words) plus a comprehensive Reading (about 750-950 words).",
    );
  } else {
    lines.push(`Length: about ${budget.words} words total for both parts.`);
  }
  return {
    systemPrompt,
    userPrompt: lines.join("\n"),
    maxOutputTokens: budget.maxTokens,
    targetWords: budget.words,
    facts,
    promptVersion: INTERPRETATION_PROMPT_VERSION,
  };
}

export function parseInterpretationOutput(
  content: string,
): { answer: string; reading: string } | null {
  const text = content.trim();
  const answerMatch = text.match(/^Answer:\s*/im);
  const readingMatch = text.match(/^Reading:\s*/im);
  if (
    !answerMatch ||
    !readingMatch ||
    answerMatch.index === undefined ||
    readingMatch.index === undefined ||
    readingMatch.index <= answerMatch.index
  ) {
    return null;
  }
  const answer = text
    .slice(answerMatch.index + answerMatch[0].length, readingMatch.index)
    .trim();
  const reading = text
    .slice(readingMatch.index + readingMatch[0].length)
    .trim();
  return answer && reading ? { answer, reading } : null;
}
