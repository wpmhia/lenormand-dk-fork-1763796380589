import { Card, Reading, ReadingCard } from "./types";
import { CANONICAL_PAIRS, CARD_CATALOG, type CanonicalPair } from "@/lib/card-catalog";
import { gridRelations } from "@/lib/grid-relations";
import { GRAND_TABLEAU_COLUMNS, GRAND_TABLEAU_ROWS } from "@/lib/grand-tableau-geometry";
import { getDefinition } from "@/lib/spread-definitions";
import type { SubjectGender } from "@/lib/subject-gender";

const cards = CARD_CATALOG;

export function getCards(): Card[] {
  return cards;
}



export function getCardById(allCards: Card[], id: number): Card | undefined {
  return allCards.find((card) => card.id === id);
}

export interface DecodedSharedReading extends Partial<Reading> {
  answer?: string;
  reading?: string;
  spreadId?: string;
  subjectGender?: SubjectGender;
  answerSource?: "native" | "ai";
  understanding?: Record<string, unknown>;
}

export async function decodeReadingFromUrl(encoded: string): Promise<DecodedSharedReading | null> {
  try {
    const response = await fetch(`/api/readings/share?encoded=${encodeURIComponent(encoded)}`);
    if (!response.ok) return null;
    const data = await response.json();
    const expectedCards: Record<number, number> = { 1: 1, 3: 3, 5: 5, 9: 9, 36: 36 };
    if (!data || typeof data !== "object" || Array.isArray(data)) return null;
    const layoutType = data.l;
    if (typeof layoutType !== "number" || !(layoutType in expectedCards)) return null;
    if (!Array.isArray(data.c) || data.c.length !== expectedCards[layoutType]) return null;

    const seenIds = new Set<number>();
    const seenPositions = new Set<number>();
    const cards: ReadingCard[] = [];
    for (const raw of data.c) {
      if (!raw || typeof raw !== "object") return null;
      const id = Number((raw as { i?: unknown }).i);
      const position = Number((raw as { p?: unknown }).p);
      if (!Number.isInteger(id) || id < 1 || id > 36) return null;
      if (!Number.isInteger(position) || position < 0 || position >= expectedCards[layoutType]) return null;
      if (seenIds.has(id) || seenPositions.has(position)) return null;
      seenIds.add(id);
      seenPositions.add(position);
      cards.push({ id, position });
    }
    cards.sort((a, b) => a.position - b.position);

    const decoded: DecodedSharedReading = {
      title: typeof data.t === "string" ? data.t.slice(0, 200) : "",
      question: typeof data.q === "string" ? data.q.slice(0, 1000) : "",
      layoutType,
      cards,
    };
    if (typeof data.a === "string" && data.a.trim()) decoded.answer = data.a.slice(0, 6000);
    if (typeof data.r === "string" && data.r.trim()) decoded.reading = data.r.slice(0, 30000);
    if (typeof data.s === "string" && /^[a-z0-9-]{1,40}$/.test(data.s)) {
      const spreadDefinition = getDefinition(data.s);
      if (spreadDefinition && spreadDefinition.cardCount === expectedCards[layoutType]) {
        decoded.spreadId = data.s;
      }
    }
    if (data.subjectGender === "male" || data.subjectGender === "female" || data.subjectGender === "unspecified") {
      decoded.subjectGender = data.subjectGender;
    }
    if (data.v === "native" || data.v === "ai") decoded.answerSource = data.v;
    if (data.u && typeof data.u === "object" && !Array.isArray(data.u)) {
      const raw = data.u as Record<string, unknown>;
      if (typeof raw.normalizedQuestion === "string" && raw.normalizedQuestion.trim()) {
        decoded.understanding = { normalizedQuestion: raw.normalizedQuestion.trim() };
      }
    }
    return decoded;
  } catch {
    return null;
  }
}

export function getCombinationMeaning(
  card1: Card,
  card2: Card,
  card1Position?: number,
  card2Position?: number,
): string | null {
  const useCard1Perspective = card1Position !== undefined && card2Position !== undefined
    ? card1Position <= card2Position
    : true;
  const first = useCard1Perspective ? card1 : card2;
  const second = useCard1Perspective ? card2 : card1;
  return getCanonicalPairMeaning(first.id, second.id);
}

export function getCanonicalPairMeaning(
  firstCardId: number,
  secondCardId: number,
  pairs: CanonicalPair[] = CANONICAL_PAIRS,
): string | null {
  return pairs.find(
    (pair) => pair.firstCardId === firstCardId && pair.secondCardId === secondCardId,
  )?.meaning ?? null;
}

export function getLinearAdjacentCards(cards: ReadingCard[], currentIndex: number): ReadingCard[] {
  if (currentIndex < 0 || currentIndex >= cards.length) return [];
  const adjacent: ReadingCard[] = [];
  if (currentIndex > 0) adjacent.push(cards[currentIndex - 1]);
  if (currentIndex < cards.length - 1) adjacent.push(cards[currentIndex + 1]);
  return adjacent;
}

export function getGrandTableauAdjacentCards(cards: ReadingCard[], currentIndex: number): ReadingCard[] {
  if (!Number.isInteger(currentIndex) || currentIndex < 0 || currentIndex >= GRAND_TABLEAU_ROWS * GRAND_TABLEAU_COLUMNS) {
    return [];
  }
  const cardByPosition = new Map(cards.map((card) => [card.position, card]));
  const relations = gridRelations(
    Array.from({ length: GRAND_TABLEAU_ROWS * GRAND_TABLEAU_COLUMNS }, (_, index) => `position-${index + 1}`),
    GRAND_TABLEAU_ROWS,
    GRAND_TABLEAU_COLUMNS,
  );
  const neighbourPositions = Object.values(relations[currentIndex]?.neighbours ?? {})
    .filter((neighbour): neighbour is { position: number; name: string } => Boolean(neighbour))
    .map((neighbour) => neighbour.position - 1)
    .sort((a, b) => a - b);
  return neighbourPositions.flatMap((position) => {
    const card = cardByPosition.get(position);
    return card ? [card] : [];
  });
}
