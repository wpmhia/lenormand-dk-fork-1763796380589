import { CARD_CATALOG } from "@/lib/card-catalog";
import { getCombinationMeaning } from "@/lib/interpretation/knowledge/bank";
import { buildSpreadFacts, type GroupFact, type HouseFact, type SpreadFacts } from "@/lib/interpretation/structured-facts";
import type { SpreadId } from "@/lib/spread-definitions";

export const NATIVE_ENGINE_VERSION = "lenormand.native.v1";

export interface DeterministicReading {
  reading: string;
  sections: { id: string; title: string; paragraphs: string[] }[];
  wordCount: number;
}

const cardMap = new Map(CARD_CATALOG.map((card) => [card.id, card]));

function cardName(id: number): string {
  return cardMap.get(id)?.name ?? `Card ${id}`;
}

export function getNativeCardMeaning(id: number): string {
  return cardMap.get(id)?.meaning.general ?? cardMap.get(id)?.uprightMeaning ?? "";
}

function cardMeaning(id: number): string {
  return getNativeCardMeaning(id).replace(/\.+$/, "");
}

export function getNativeHouseMeaning(cardId: number, house: number): string {
  return cardId === house ? cardMeaning(cardId) : getCombinationMeaning(cardId, house);
}

function combinationReading(cardA: number, cardB: number): string {
  return `${cardName(cardA)} with ${cardName(cardB)}: ${getCombinationMeaning(cardA, cardB)}`;
}

function interpretLine(cardIds: number[]): string {
  if (cardIds.length === 1) {
    const id = cardIds[0]!;
    const meaning = cardMeaning(id);
    return `${cardName(id)} brings ${meaning.charAt(0).toLowerCase() + meaning.slice(1)}.`;
  }
  return `${cardIds
    .slice(0, -1)
    .map((id, index) => combinationReading(id, cardIds[index + 1]!))
    .join("; ")}.`;
}

function render(label: string, body: string): string {
  return `${label.charAt(0).toUpperCase() + label.slice(1)}: ${body}`;
}

function renderGroup(group: GroupFact): string {
  return render(group.label, interpretLine(group.cardIds));
}

function renderHouse(house: HouseFact, significatorPositions: Set<number>): string {
  const occupant = cardName(house.cardId);
  const label = `House ${house.house}`;
  const meaning = getNativeHouseMeaning(house.cardId, house.house);
  if (house.cardId === house.house) {
    return render(label, `${occupant} in its own house: ${meaning}.`);
  }
  const role = significatorPositions.has(house.position) ? `${occupant} (significator)` : occupant;
  return render(label, `${role} in the house of ${cardName(house.house)}: ${meaning}.`);
}

export function buildDeterministicReadingFromFacts(facts: SpreadFacts): DeterministicReading {
  const significatorPositions = new Set(facts.significators.map((significator) => significator.position));
  const paragraphs = [
    ...new Set([
      ...facts.groups.map(renderGroup),
      ...facts.houses.map((house) => renderHouse(house, significatorPositions)),
    ]),
  ];
  const sections = [{ id: "reading", title: "Reading", paragraphs }];
  const reading = sections.map((section) => `${section.title}\n\n${section.paragraphs.join("\n\n")}`).join("\n\n");
  return { reading, sections, wordCount: reading.split(/\s+/).filter(Boolean).length };
}

export function buildDeterministicReading(input: {
  spreadId: SpreadId;
  cardIds: number[];
  significatorPreference?: "woman" | "man" | "both";
}): DeterministicReading {
  const facts = buildSpreadFacts(input.spreadId, input.cardIds, input.significatorPreference ?? "both");
  return buildDeterministicReadingFromFacts(facts);
}
