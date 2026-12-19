import { Card, Reading, ReadingCard } from "./types";
import { CANONICAL_PAIRS, CARD_CATALOG, type CanonicalPair } from "@/lib/card-catalog";

const cards = CARD_CATALOG;

export function getCards(): Card[] {
  return cards;
}



export function getCardById(allCards: Card[], id: number): Card | undefined {
  return allCards.find((card) => card.id === id);
}

export async function decodeReadingFromUrl(encoded: string): Promise<Partial<Reading> | null> {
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

    return {
      title: typeof data.t === "string" ? data.t.slice(0, 200) : "",
      question: typeof data.q === "string" ? data.q.slice(0, 1000) : "",
      layoutType,
      cards,
    };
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
  if (!Number.isInteger(currentIndex) || currentIndex < 0 || currentIndex >= 36) return [];
  const row = Math.floor(currentIndex / 9);
  const col = currentIndex % 9;
  const cardByPosition = new Map(cards.map((card) => [card.position, card]));
  const adjacent: ReadingCard[] = [];

  for (let rowOffset = -1; rowOffset <= 1; rowOffset++) {
    for (let columnOffset = -1; columnOffset <= 1; columnOffset++) {
      if (rowOffset === 0 && columnOffset === 0) continue;
      const neighbourRow = row + rowOffset;
      const neighbourColumn = col + columnOffset;
      if (neighbourRow < 0 || neighbourRow >= 4 || neighbourColumn < 0 || neighbourColumn >= 9) continue;
      const neighbour = cardByPosition.get(neighbourRow * 9 + neighbourColumn);
      if (neighbour) adjacent.push(neighbour);
    }
  }

  return adjacent;
}
