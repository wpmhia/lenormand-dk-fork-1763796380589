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
  return `**${cardName(cardA)} with ${cardName(cardB)}**: ${getCombinationMeaning(cardA, cardB).replace(/\.+$/, "")}.`;
}

function interpretCard(cardId: number): string {
  const meaning = cardMeaning(cardId);
  return `**${cardName(cardId)}** brings ${meaning.charAt(0).toLowerCase() + meaning.slice(1)}.`;
}

function interpretCombinations(cardIds: number[]): string[] {
  if (cardIds.length === 1) return [interpretCard(cardIds[0]!)];
  return cardIds.slice(0, -1).map((id, index) => combinationReading(id, cardIds[index + 1]!));
}

function renderGroupBlock(group: GroupFact): string {
  const lines = interpretCombinations(group.cardIds);
  const label = group.label.charAt(0).toUpperCase() + group.label.slice(1);
  return `#### ${label}\n\n${lines.map((line) => `- ${line}`).join("\n")}`;
}

function renderHouse(house: HouseFact, significatorPositions: Set<number>): string {
  const occupant = cardName(house.cardId);
  const meaning = getNativeHouseMeaning(house.cardId, house.house).replace(/\.+$/, "");
  if (house.cardId === house.house) {
    return `- **House ${house.house}**: ${occupant} in its own house: ${meaning}.`;
  }
  const role = significatorPositions.has(house.position) ? `${occupant} (significator)` : occupant;
  return `- **House ${house.house}**: ${role} in the house of ${cardName(house.house)}: ${meaning}.`;
}

function sectionBody(section: { title: string; paragraphs: string[] }): string {
  const blocks = [...(section.title ? [`### ${section.title}`] : []), ...section.paragraphs];
  return blocks.join("\n\n");
}

export function buildDeterministicReadingFromFacts(facts: SpreadFacts): DeterministicReading {
  const significatorPositions = new Set(facts.significators.map((significator) => significator.position));
  let sections: DeterministicReading["sections"];

  if (facts.layout === "single") {
    const group = facts.groups.find((item) => item.kind === "line");
    sections = [
      {
        id: "reading",
        title: "",
        paragraphs: [interpretCard(group?.cardIds[0] ?? facts.cards[0]?.cardId ?? 1)],
      },
    ];
  } else if (facts.layout === "line") {
    const group = facts.groups.find((item) => item.kind === "line");
    const lines = group ? interpretCombinations(group.cardIds) : [];
    sections = [
      {
        id: "reading",
        title: "",
        paragraphs: [lines.map((line) => `- ${line}`).join("\n")],
      },
    ];
  } else {
    const rowGroups = facts.groups.filter((group) => group.kind === "row");
    const columnGroups = facts.groups.filter((group) => group.kind === "column");
    const diagonalGroups = facts.groups.filter((group) => group.kind === "diagonal");
    sections = [
      {
        id: "horizontal-lines",
        title: "Horizontal lines",
        paragraphs: rowGroups.map(renderGroupBlock),
      },
      {
        id: "vertical-lines",
        title: "Vertical lines",
        paragraphs: columnGroups.map(renderGroupBlock),
      },
    ];
    if (diagonalGroups.length) {
      sections.push({
        id: "diagonals",
        title: "Diagonals",
        paragraphs: diagonalGroups.map(renderGroupBlock),
      });
    }
    if (facts.houses.length) {
      sections.push({
        id: "houses",
        title: "Houses",
        paragraphs: [facts.houses.map((house) => renderHouse(house, significatorPositions)).join("\n")],
      });
    }
  }

  const reading = sections.map(sectionBody).join("\n\n");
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
