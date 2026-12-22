import { CARD_CATALOG } from "@/lib/card-catalog";
import { getCardById } from "@/lib/data";
import type { Card, ReadingCard } from "@/lib/types";
import type { SpreadId } from "@/lib/spread-definitions";
import { buildSpreadFacts, type SpreadFacts } from "@/lib/interpretation/structured-facts";

/**
 * Deterministic classic analysis. No model call, no randomness, no invented events: it reports
 * the traditional meaning of each card, its place in the spread and the geometry that connects
 * the cards. Combination meanings are not included because the catalogue holds none that are
 * reviewed; the analysis says so rather than inventing them.
 */

export interface ClassicCardLine {
  position: number;
  /** Catalogue id of the drawn card, used to read its core meaning without matching names. */
  cardId: number;
  name: string;
  keywords: string[];
  meaning: string;
}

export interface ClassicAnalysis {
  spreadId: SpreadId;
  question: string;
  summary: string;
  cards: ClassicCardLine[];
  geometry: string[];
  note: string;
}

/** States exactly what this analysis covers: single card meanings and geometry, no combinations. */
const NOTE =
  "This classic analysis lists each card's traditional meaning, its position and the spread's geometry. It does not interpret card combinations and does not predict events.";

function cardMeaning(card: Card | undefined, fallbackId: number): { name: string; keywords: string[]; meaning: string } {
  if (!card) return { name: `Card ${fallbackId}`, keywords: [], meaning: "" };
  return {
    name: card.name,
    keywords: card.keywords ?? [],
    meaning: card.meaning?.general ?? card.uprightMeaning ?? "",
  };
}

/** The drawn cards in position order, with their catalogue meanings. */
function cardLines(cards: ReadingCard[], allCards: Card[]): ClassicCardLine[] {
  return cards.map((card, index) => {
    const data = cardMeaning(getCardById(allCards, card.id), card.id);
    return { position: index + 1, cardId: card.id, ...data };
  });
}

/** The 3x3 centre card and its eight neighbours, derived from spread facts. */
function centreLine(facts: SpreadFacts): string {
  const centre = facts.centre;
  if (!centre) return "";
  const neighbours = facts.cards
    .filter((card) => card.position !== centre.position)
    .map((card) => card.name)
    .join(", ");
  return `Centre (row ${centre.row}, column ${centre.column}): ${centre.name}. Surrounding cards: ${neighbours}.`;
}

/** Rows, columns and diagonals of the authoritative square grid geometry. */
function gridGeometry(facts: SpreadFacts): string[] {
  const rows = facts.rows ?? 0;
  const columns = facts.columns ?? 0;
  const cardAt = (position: number) => facts.cards[position - 1]!;
  const lines: string[] = [];
  for (let r = 0; r < rows; r++) {
    lines.push(
      `Row ${r + 1}: ${Array.from({ length: columns }, (_, c) => cardAt(r * columns + c + 1).name).join(" | ")}`,
    );
  }
  for (let c = 0; c < columns; c++) {
    lines.push(
      `Column ${c + 1}: ${Array.from({ length: rows }, (_, r) => cardAt(r * columns + c + 1).name).join(" | ")}`,
    );
  }
  lines.push(
    `Diagonal (top-left to bottom-right): ${Array.from({ length: Math.min(rows, columns) }, (_, i) => cardAt(i * columns + i + 1).name).join(" | ")}`,
  );
  lines.push(
    `Diagonal (top-right to bottom-left): ${Array.from({ length: Math.min(rows, columns) }, (_, i) => cardAt(i * columns + (columns - i)).name).join(" | ")}`,
  );
  return lines;
}

/** The 4x9 grid rows, read left to right, row by row. */
function grandTableauRows(facts: SpreadFacts): string[] {
  const rows = facts.rows ?? 0;
  const columns = facts.columns ?? 0;
  return Array.from({ length: rows }, (_, r) => {
    const row = Array.from({ length: columns }, (_, c) => facts.cards[r * columns + c]!.name);
    return `Row ${r + 1}: ${row.join(" | ")}`;
  });
}

/** Grand Tableau geometry: the grid, the houses and the actual significator positions. */
function grandTableauGeometry(facts: SpreadFacts): string[] {
  const lines = grandTableauRows(facts);
  const byRole = new Map(facts.significators.map((sig) => [sig.role, sig]));
  const woman = byRole.get("anima");
  const man = byRole.get("animus");
  if (woman) lines.push(`Woman (significator) is at position ${woman.position}.`);
  if (man) lines.push(`Man (significator) is at position ${man.position}.`);
  return lines;
}

/** Direct neighbours on the 4x9 grid, read from authoritative spread facts. */
function grandTableauNeighbours(facts: SpreadFacts): string[] {
  return facts.cards.map((card) => {
    const neighbourPositions = facts.pairs.flatMap((pair) => {
      if (pair.positionA === card.position) return [pair.positionB];
      if (pair.positionB === card.position) return [pair.positionA];
      return [];
    });
    const uniqueNeighbourNames = [...new Set(
      neighbourPositions.map((position) => facts.cards[position - 1]?.name ?? ""),
    )].filter(Boolean);
    return `${card.name} (position ${card.position}): ${uniqueNeighbourNames.join(", ") || "none"}`;
  });
}

export function buildClassicAnalysis(
  spreadId: SpreadId,
  question: string,
  cards: ReadingCard[],
  allCards: Card[] = CARD_CATALOG,
): ClassicAnalysis {
  const lines = cardLines(cards, allCards);
  const cardIds = cards.map((card) => card.id);
  let facts: SpreadFacts | null = null;
  try {
    facts = buildSpreadFacts(spreadId, cardIds, "both");
  } catch {
    // Preview/legacy callers may inspect an arbitrary card list without a full spread;
    // keep their card meanings available without inventing geometry.
    const inferred =
      cards.length === 1
        ? "single-card"
        : cards.length === 3
          ? "sentence-3"
          : cards.length === 5
            ? "sentence-5"
            : cards.length === 9
              ? "comprehensive"
              : cards.length === 36
                ? "grand-tableau"
                : null;
    if (inferred) {
      try {
        facts = buildSpreadFacts(inferred, cardIds, "both");
      } catch {
        facts = null;
      }
    }
  }
  let geometry: string[] = [];

  if (facts?.layout === "single") {
    geometry = ["Single card, read directly in relation to the question."];
  } else if (facts?.layout === "line") {
    geometry = [`Line of ${facts.cardCount} cards, read left to right in the order drawn.`];
  } else if (facts?.rows === 3 && facts.columns === 3) {
    geometry = [centreLine(facts), ...gridGeometry(facts)];
  } else if (facts?.rows === 4 && facts.columns === 9) {
    geometry = [...grandTableauGeometry(facts), ...grandTableauNeighbours(facts)];
  }

  const count = facts?.cardCount ?? cards.length;
  const summary = count === 1
    ? `Single card: ${lines[0]?.name ?? ""}. Its traditional meaning is listed below.`
    : `${count} cards in the order drawn. Each card's traditional meaning and the spread's geometry are listed below.`;

  return {
    spreadId,
    question,
    summary,
    cards: lines,
    geometry,
    note: NOTE,
  };
}

/** The first traditional phrase of a card's core meaning, at most three keywords, no invented text. */
export function shortCardPhrase(general: string): string {
  return general
    .split(/[.;]/)[0]
    .split(/,\s*/)
    .map((part) => part.trim())
    .filter(Boolean)
    .slice(0, 3)
    .join(", ");
}

/** "a, b and c" without any added meaning. */
function joinWords(words: string[]): string {
  if (words.length <= 1) return words.join("");
  return `${words.slice(0, -1).join(", ")} and ${words[words.length - 1]}`;
}

export interface CardPreview {
  position: number;
  name: string;
  phrase: string;
}

/**
 * The results-page preview: each drawn card with a short traditional phrase from its catalogue
 * core meaning, plus a factual line naming the themes the cards carry. It only lists what the
 * catalogue states. It makes no prediction and no combination claim.
 */
export function buildCardPreview(analysis: ClassicAnalysis, allCards: Card[] = CARD_CATALOG): {
  cards: CardPreview[];
  themes: string;
} {
  const cards = analysis.cards.map((line) => {
    const data = getCardById(allCards, line.cardId);
    return {
      position: line.position,
      name: line.name,
      phrase: shortCardPhrase(data?.meaning?.general ?? ""),
    };
  });
  // The first keyword of every drawn card, so each card is represented once and none is cut off.
  // Person cards name a role, not a theme; the catalogue states that identity depends on the
  // question, so they are shown neutrally as "a person" rather than as a keyword phrase.
  const keywords = [...new Set(
    analysis.cards.map((line) => {
      const data = getCardById(allCards, line.cardId);
      if (data?.keywords?.[0] === "female person card" || data?.keywords?.[0] === "male person card") return "a person";
      return data?.keywords?.[0];
    }).filter((k): k is string => Boolean(k)),
  )];
  const themes = keywords.length
    ? `Your ${analysis.cards.length} cards carry themes of ${joinWords(keywords)}.`
    : "";
  return { cards, themes };
}
