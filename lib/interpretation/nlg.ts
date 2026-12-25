import { CARD_CATALOG } from "@/lib/card-catalog";
import { getCombinationMeaning } from "@/lib/interpretation/knowledge/bank";
import { HOUSE_DEFINITIONS } from "@/lib/interpretation/knowledge/houses";
import {
  buildSpreadFacts,
  type GroupFact,
  type HouseFact,
  type SignificatorFact,
} from "@/lib/interpretation/structured-facts";
import type { SpreadId } from "@/lib/spread-definitions";

export interface DeterministicReading {
  reading: string;
  sections: { id: string; title: string; paragraphs: string[] }[];
  wordCount: number;
}

const cardMap = new Map(CARD_CATALOG.map((card) => [card.id, card]));

function cardName(id: number): string {
  return cardMap.get(id)?.name ?? `Card ${id}`;
}

function cardMeaning(id: number): string {
  const meaning = cardMap.get(id)?.meaning.general ?? cardMap.get(id)?.uprightMeaning ?? "";
  return meaning.replace(/\.+$/, "");
}

function interpretCombination(cardA: number, cardB: number): string {
  return `${cardName(cardA)} with ${cardName(cardB)}: ${getCombinationMeaning(cardA, cardB)}.`;
}

function interpretLine(cardIds: number[]): string {
  if (cardIds.length === 1) {
    const id = cardIds[0]!;
    const meaning = cardMeaning(id);
    return `${cardName(id)} brings ${meaning.charAt(0).toLowerCase() + meaning.slice(1)}.`;
  }
  return cardIds
    .slice(0, -1)
    .map((id, index) => interpretCombination(id, cardIds[index + 1]!))
    .join(" ");
}

function render(label: string, body: string): string {
  return `${label.charAt(0).toUpperCase() + label.slice(1)} — ${body}`;
}

function renderGroup(group: GroupFact): string {
  return render(group.label, interpretLine(group.cardIds));
}

function houseLabel(house: HouseFact): string {
  const definition = HOUSE_DEFINITIONS[house.house - 1];
  if (house.cardId === house.house) return `House ${house.house} (${cardName(house.cardId)} in its own house)`;
  return `House ${house.house} (house of ${definition?.cardName ?? cardName(house.house)})`;
}

function renderHouse(house: HouseFact): string {
  if (house.cardId === house.house) {
    return render(houseLabel(house), interpretLine([house.cardId]));
  }
  return render(houseLabel(house), interpretCombination(house.cardId, house.house));
}

function renderSignificator(significator: SignificatorFact): string {
  const role = significator.cardId === 29 ? "Woman" : "Man";
  const definition = HOUSE_DEFINITIONS[significator.position - 1];
  const placement =
    significator.cardId === significator.position
      ? `${role} at position ${significator.position}, in their own house`
      : `${role} at position ${significator.position}, in the house of ${definition?.cardName ?? cardName(significator.position)}`;
  const body =
    significator.cardId === significator.position
      ? interpretLine([significator.cardId])
      : interpretCombination(significator.cardId, significator.position);
  return render(placement, body);
}

export function buildDeterministicReading(input: {
  spreadId: SpreadId;
  cardIds: number[];
  significatorPreference?: "woman" | "man" | "both";
}): DeterministicReading {
  const facts = buildSpreadFacts(input.spreadId, input.cardIds, input.significatorPreference ?? "both");
  const paragraphs = [
    ...facts.groups.map(renderGroup),
    ...facts.significators.map(renderSignificator),
    ...facts.houses.map(renderHouse),
  ];
  const sections = [{ id: "reading", title: "Reading", paragraphs }];
  const reading = sections.map((section) => `${section.title}\n\n${section.paragraphs.join("\n\n")}`).join("\n\n");
  return { reading, sections, wordCount: reading.split(/\s+/).filter(Boolean).length };
}
