import { CARD_CATALOG } from "@/lib/card-catalog";
import {
  getCardInterpretation,
  getCombinationInterpretation,
  getCombinationMeaning,
  getHouseInterpretation,
} from "@/lib/interpretation/knowledge/bank";
import { GRAND_TABLEAU_CORNERS } from "@/lib/grand-tableau-geometry";
import { buildSpreadFacts, type GroupFact, type HouseFact, type SpreadFacts } from "@/lib/interpretation/structured-facts";
import type { SpreadId } from "@/lib/spread-definitions";

export const NATIVE_ENGINE_VERSION = "lenormand.native.v1";

export interface DeterministicReading {
  reading: string;
  sections: { id: string; title: string; paragraphs: string[] }[];
  wordCount: number;
}

const cardMap = new Map(CARD_CATALOG.map((card) => [card.id, card]));
const DETAILS_TITLE = "Explore all card combinations and houses";

function cardName(id: number): string {
  return cardMap.get(id)?.name ?? `Card ${id}`;
}

function cardRef(id: number): string {
  return `**${cardName(id)}**`;
}

function lowerFirst(text: string): string {
  return text ? text.charAt(0).toLowerCase() + text.slice(1) : text;
}

function ensureSentence(text: string): string {
  const trimmed = text.trim();
  if (!trimmed) return "";
  return /[.!?]$/.test(trimmed) ? trimmed : `${trimmed}.`;
}

function emphasizeFirstCardName(text: string, id: number): string {
  const name = cardName(id);
  const withArticle = `The ${name}`;
  if (text.startsWith(withArticle)) {
    return `The **${name}**${text.slice(withArticle.length)}`;
  }
  const index = text.toLowerCase().indexOf(name.toLowerCase());
  if (index === -1) return `**${name}** ${lowerFirst(text)}`;
  return `${text.slice(0, index)}**${text.slice(index, index + name.length)}**${text.slice(index + name.length)}`;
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

function authoredCardNarrative(cardId: number): string {
  const authored = getCardInterpretation(cardId);
  if (authored) return emphasizeFirstCardName(authored, cardId);
  return `${cardRef(cardId)} brings ${lowerFirst(cardMeaning(cardId))}.`;
}

/** Use the authored interpretive sentence, not the short combination title repeated before it. */
function pairExplanation(cardA: number, cardB: number): string {
  const authored = getCombinationInterpretation(cardA, cardB);
  if (!authored) return ensureSentence(getCombinationMeaning(cardA, cardB));
  const firstSentence = authored.match(/^[^.]+\.\s*/)?.[0] ?? "";
  return ensureSentence(authored.slice(firstSentence.length).trim() || authored);
}

const PAIR_PATTERNS = [
  (a: number, b: number, note: string) => `With ${cardRef(a)} and ${cardRef(b)}, ${lowerFirst(note)}`,
  (a: number, b: number, note: string) => `${cardRef(a)} and ${cardRef(b)} suggest that ${lowerFirst(note)}`,
  (a: number, b: number, note: string) => `Between ${cardRef(a)} and ${cardRef(b)}, ${lowerFirst(note)}`,
];

function pairSentence(cardA: number, cardB: number, variant = 0, lead = ""): string {
  const pattern = PAIR_PATTERNS[variant % PAIR_PATTERNS.length]!;
  return `${lead}${pattern(cardA, cardB, pairExplanation(cardA, cardB))}`;
}

function toParagraphs(sentences: string[], perParagraph: number): string[] {
  const paragraphs: string[] = [];
  for (let i = 0; i < sentences.length; i += perParagraph) {
    paragraphs.push(sentences.slice(i, i + perParagraph).join(" "));
  }
  return paragraphs;
}

function renderLineNarrative(cardIds: number[]): string[] {
  const sentences = cardIds.slice(0, -1).map((id, index) => {
    const next = cardIds[index + 1]!;
    return pairSentence(id, next, index);
  });
  return toParagraphs(sentences, cardIds.length > 3 ? 2 : sentences.length);
}

function renderPetitLineParagraph(group: GroupFact, pairOffset: number): string {
  const label = group.label.charAt(0).toUpperCase() + group.label.slice(1);
  const sentences = group.cardIds.slice(0, -1).map((id, index) => {
    const next = group.cardIds[index + 1]!;
    return pairSentence(id, next, pairOffset + index);
  });
  return `**${label}.** ${sentences.join(" ")}`;
}

function renderPetitNarrative(facts: SpreadFacts): DeterministicReading["sections"] {
  const centre = facts.centre ?? facts.cards[Math.floor(facts.cards.length / 2)] ?? null;
  const rowGroups = facts.groups.filter((group) => group.kind === "row");
  const columnGroups = facts.groups.filter((group) => group.kind === "column");
  const diagonalGroups = facts.groups.filter((group) => group.kind === "diagonal");
  const sections: DeterministicReading["sections"] = [
    {
      id: "centre",
      title: "",
      paragraphs: centre ? [authoredCardNarrative(centre.cardId)] : [],
    },
    {
      id: "horizontal-lines",
      title: "Horizontal lines",
      paragraphs: rowGroups.map((group, index) => renderPetitLineParagraph(group, index * 2)),
    },
    {
      id: "vertical-lines",
      title: "Vertical lines",
      paragraphs: columnGroups.map((group, index) => renderPetitLineParagraph(group, (rowGroups.length + index) * 2)),
    },
  ];
  if (diagonalGroups.length) {
    sections.push({
      id: "diagonals",
      title: "Diagonals",
      paragraphs: diagonalGroups.map((group, index) =>
        renderPetitLineParagraph(group, (rowGroups.length + columnGroups.length + index) * 2),
      ),
    });
  }
  return sections;
}

function renderGroupBlock(group: GroupFact): string {
  const lines = group.cardIds.slice(0, -1).map((id, index) => {
    const next = group.cardIds[index + 1]!;
    return `- ${cardRef(id)} and ${cardRef(next)}: ${getCombinationMeaning(id, next).replace(/\.+$/, "")}.`;
  });
  const label = group.label.charAt(0).toUpperCase() + group.label.slice(1);
  return `#### ${label}\n\n${lines.join("\n")}`;
}

function renderHouseReference(house: HouseFact, significatorPositions: Set<number>): string {
  const occupant = cardName(house.cardId);
  const meaning = getNativeHouseMeaning(house.cardId, house.house).replace(/\.+$/, "");
  if (house.cardId === house.house) {
    return `- **House ${house.house}**: ${occupant} in its own house: ${meaning}.`;
  }
  const role = significatorPositions.has(house.position) ? `${occupant} (significator)` : occupant;
  return `- **House ${house.house}**: ${role} in the house of ${cardName(house.house)}: ${meaning}.`;
}

function renderGrandTableauSignificators(facts: SpreadFacts): string {
  const sentences = facts.significators.map((significator) => {
    const isWoman = significator.role === "anima";
    const role = isWoman
      ? `The ${cardRef(significator.cardId)} is a female person in the situation, her identity dependent on the question.`
      : `The ${cardRef(significator.cardId)} is a male person in the situation, his identity dependent on the question.`;
    const house = facts.houses.find((item) => item.position === significator.position);
    if (!house) return role;
    const placement = `${isWoman ? "She" : "He"} falls in the house of ${cardRef(house.house)}. ${ensureSentence(getHouseInterpretation(house.house))}`;
    return `${role} ${placement}`;
  });
  return sentences.join(" ");
}

function pairPositionKey(positionA: number, positionB: number): string {
  return positionA < positionB ? `${positionA}-${positionB}` : `${positionB}-${positionA}`;
}

function renderGrandTableauNeighbours(facts: SpreadFacts): string[] {
  const seen = new Set<string>();
  const paragraphs: string[] = [];
  for (const significator of facts.significators) {
    const sentences: string[] = [];
    for (const pair of facts.pairs) {
      if (pair.positionA !== significator.position && pair.positionB !== significator.position) continue;
      const key = pairPositionKey(pair.positionA, pair.positionB);
      if (seen.has(key)) continue;
      seen.add(key);
      const otherId = pair.positionA === significator.position ? pair.cardB : pair.cardA;
      sentences.push(pairSentence(significator.cardId, otherId, sentences.length));
    }
    paragraphs.push(...toParagraphs(sentences, 3));
  }
  return paragraphs.filter(Boolean);
}

function cardOpening(cardId: number): string {
  const authored = getCardInterpretation(cardId);
  const first = authored.match(/^[^.]+\./)?.[0] ?? `${cardRef(cardId)} ${lowerFirst(cardMeaning(cardId))}.`;
  return emphasizeFirstCardName(first, cardId);
}

function renderGrandTableauCorners(facts: SpreadFacts): string {
  const corners = GRAND_TABLEAU_CORNERS.map((index) => facts.cards[index]).filter(Boolean);
  if (!corners.length) return "";
  const phrases = corners.map((card) => lowerFirst(cardOpening(card.cardId).replace(/\.$/, "")));
  if (phrases.length === 1) return `At the outer corners, ${phrases[0]}.`;
  if (phrases.length === 2) return `At the outer corners, ${phrases[0]} and ${phrases[1]}.`;
  return `At the outer corners, ${phrases.slice(0, -1).join(", ")}, and ${phrases[phrases.length - 1]}.`;
}

function renderGrandTableauWider(facts: SpreadFacts): string[] {
  const paragraphs: string[] = [];
  const corners = renderGrandTableauCorners(facts);
  if (corners) paragraphs.push(corners);
  const sentences: string[] = [];
  if (facts.centreAxis.length >= 2) {
    sentences.push(
      pairSentence(facts.centreAxis[0]!.cardId, facts.centreAxis[1]!.cardId, 1, "On the central axis, "),
    );
  }
  for (const house of facts.houses) {
    if (house.cardId !== house.house) continue;
    sentences.push(
      `${cardRef(house.cardId)} rests in its own house, House ${house.house}. ${ensureSentence(getHouseInterpretation(house.house))}`,
    );
  }
  if (sentences.length) paragraphs.push(sentences.join(" "));
  return paragraphs;
}

function renderGrandTableauNarrative(facts: SpreadFacts): DeterministicReading["sections"] {
  const rowGroups = facts.groups.filter((group) => group.kind === "row");
  const columnGroups = facts.groups.filter((group) => group.kind === "column");
  const mainParagraphs = [
    renderGrandTableauSignificators(facts),
    ...renderGrandTableauNeighbours(facts),
    ...renderGrandTableauWider(facts),
  ].filter(Boolean);
  const significatorPositions = new Set(facts.significators.map((significator) => significator.position));
  const evidence = [
    `#### Horizontal lines\n\n${rowGroups.map(renderGroupBlock).join("\n\n")}`,
    `#### Vertical lines\n\n${columnGroups.map(renderGroupBlock).join("\n\n")}`,
    `#### Houses\n\n${facts.houses.map((house) => renderHouseReference(house, significatorPositions)).join("\n")}`,
  ].join("\n\n");
  return [
    { id: "reading", title: "", paragraphs: mainParagraphs },
    { id: "evidence", title: DETAILS_TITLE, paragraphs: [evidence] },
  ];
}

function sectionBody(section: { title: string; paragraphs: string[] }): string {
  const blocks = [...(section.title ? [`### ${section.title}`] : []), ...section.paragraphs];
  return blocks.filter(Boolean).join("\n\n");
}

export function buildDeterministicReadingFromFacts(facts: SpreadFacts): DeterministicReading {
  let sections: DeterministicReading["sections"];

  if (facts.layout === "single") {
    const cardId = facts.groups.find((item) => item.kind === "line")?.cardIds[0] ?? facts.cards[0]?.cardId ?? 1;
    sections = [{ id: "reading", title: "", paragraphs: [authoredCardNarrative(cardId)] }];
  } else if (facts.layout === "line") {
    const cardIds = facts.groups.find((item) => item.kind === "line")?.cardIds ?? facts.cards.map((card) => card.cardId);
    sections = [{ id: "reading", title: "", paragraphs: renderLineNarrative(cardIds) }];
  } else if (facts.houses.length) {
    sections = renderGrandTableauNarrative(facts);
  } else {
    sections = renderPetitNarrative(facts);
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
