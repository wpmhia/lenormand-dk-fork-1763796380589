import { CARD_CATALOG } from "@/lib/card-catalog";
import {
  getCardInterpretation,
  getCombinationInterpretation,
  getCombinationMeaning,
  getHouseInterpretation,
} from "@/lib/interpretation/knowledge/bank";
import { HOUSE_THEMES } from "@/lib/interpretation/knowledge/houses";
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

function joinNames(names: string[]): string {
  if (names.length <= 1) return names[0] ?? "";
  if (names.length === 2) return `${names[0]} and ${names[1]}`;
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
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
  const lower = text.toLowerCase();
  const index = lower.indexOf(name.toLowerCase());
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

function fullPairNote(cardA: number, cardB: number): string {
  const authored = getCombinationInterpretation(cardA, cardB);
  if (authored) return ensureSentence(authored);
  return ensureSentence(`${getCombinationMeaning(cardA, cardB)}`);
}

function conciseComplexion(cardA: number, cardB: number): string {
  return `${getCombinationMeaning(cardA, cardB).replace(/\.+$/, "")}.`;
}

const LINE_LEADS = [
  (a: number, b: number) => `Read from left to right, the line opens with ${cardRef(a)} and ${cardRef(b)}.`,
  (a: number, b: number) => `From ${cardRef(a)}, the movement passes to ${cardRef(b)}.`,
  (a: number, b: number) => `Further along, ${cardRef(a)} meets ${cardRef(b)}.`,
  (a: number, b: number) => `${cardRef(a)} and ${cardRef(b)} bring the line to its close.`,
];

function renderLineNarrative(cardIds: number[]): string {
  return cardIds
    .slice(0, -1)
    .map((id, index) => {
      const next = cardIds[index + 1]!;
      const lead = (LINE_LEADS[index] ?? LINE_LEADS[LINE_LEADS.length - 1]!)(id, next);
      return `${lead} ${fullPairNote(id, next)}`;
    })
    .join(" ");
}

const PETIT_PAIR_LEADS = [
  (a: string, b: string) => `${a} meets ${b}.`,
  (a: string, b: string) => `From ${a}, the reading moves to ${b}.`,
  (a: string, b: string) => `Beside ${a} stands ${b}.`,
  (a: string, b: string) => `The thread continues from ${a} to ${b}.`,
  (a: string, b: string) => `Next, ${b} follows ${a}.`,
  (a: string, b: string) => `${a} and ${b} sit close together.`,
  (a: string, b: string) => `Between ${a} and ${b}, another note forms.`,
  (a: string, b: string) => `${a} leads on to ${b}.`,
];

const PETIT_GROUP_INTROS: Record<GroupFact["kind"], ((label: string, names: string) => string)[]> = {
  row: [
    (label, names) => `In the ${label}, ${names} open the arrangement.`,
    (label, names) => `Across the ${label}, ${names} sit side by side.`,
    (label, names) => `The ${label} gathers ${names} together.`,
  ],
  column: [
    (label, names) => `Down the ${label}, ${names} fall into line.`,
    (label, names) => `The ${label} links ${names} from top to bottom.`,
    (label, names) => `In the ${label}, ${names} stand in sequence.`,
  ],
  diagonal: [
    (label, names) => `Along the ${label}, ${names} cross the tableau.`,
    (label, names) => `The ${label} draws ${names} together.`,
  ],
  line: [(label, names) => `In the ${label}, ${names} lie together.`],
};

function renderPetitGroup(group: GroupFact, groupIndex: number, pairOffset: number): string {
  const refs = group.cardIds.map(cardRef);
  const label = group.label.toLowerCase();
  const introTemplates = PETIT_GROUP_INTROS[group.kind];
  const intro = introTemplates[groupIndex % introTemplates.length]!(label, joinNames(refs));
  const pairs = group.cardIds.slice(0, -1).map((id, index) => {
    const next = group.cardIds[index + 1]!;
    const lead = PETIT_PAIR_LEADS[(pairOffset + index) % PETIT_PAIR_LEADS.length]!(cardRef(id), cardRef(next));
    return `${lead} ${fullPairNote(id, next)}`;
  });
  return `${intro} ${pairs.join(" ")}`;
}

function renderPetitNarrative(facts: SpreadFacts): DeterministicReading["sections"] {
  const centre = facts.centre ?? facts.cards[Math.floor(facts.cards.length / 2)] ?? null;
  const centrePairs = centre
    ? facts.pairs.filter((pair) => pair.positionA === centre.position || pair.positionB === centre.position)
    : [];
  const neighbourIds = [...new Set(centrePairs.map((pair) =>
    pair.positionA === centre?.position ? pair.cardB : pair.cardA,
  ))];
  const centreParagraph = centre
    ? `${authoredCardNarrative(centre.cardId)}${
        neighbourIds.length
          ? ` From the centre, its established relationships reach toward ${joinNames(neighbourIds.map(cardRef))}.`
          : ""
      }`
    : "";
  const rowGroups = facts.groups.filter((group) => group.kind === "row");
  const columnGroups = facts.groups.filter((group) => group.kind === "column");
  const diagonalGroups = facts.groups.filter((group) => group.kind === "diagonal");
  const sections: DeterministicReading["sections"] = [
    { id: "centre", title: "", paragraphs: [centreParagraph] },
    {
      id: "horizontal-lines",
      title: "Horizontal lines",
      paragraphs: [rowGroups.map((group, index) => renderPetitGroup(group, index, index * 2)).join(" ")],
    },
    {
      id: "vertical-lines",
      title: "Vertical lines",
      paragraphs: [columnGroups.map((group, index) => renderPetitGroup(group, index, (rowGroups.length + index) * 2)).join(" ")],
    },
  ];
  if (diagonalGroups.length) {
    sections.push({
      id: "diagonals",
      title: "Diagonals",
      paragraphs: [diagonalGroups.map((group, index) =>
        renderPetitGroup(group, index, (rowGroups.length + columnGroups.length + index) * 2),
      ).join(" ")],
    });
  }
  return sections;
}

function renderGroupBlock(group: GroupFact): string {
  const lines = group.cardIds.slice(0, -1).map((id, index) => {
    const next = group.cardIds[index + 1]!;
    return `- ${cardRef(id)} and ${cardRef(next)}: ${conciseComplexion(id, next)}`;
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
  return facts.significators
    .map((significator) => {
      const aside = facts.houses.find((house) => house.position === significator.position);
      const houseNote = aside
        ? ` ${significator.role === "anima" ? "She" : "He"} stands at position ${significator.position}, in the house of ${cardRef(aside.house)}. ${ensureSentence(getHouseInterpretation(aside.house))}`
        : "";
      return `${authoredCardNarrative(significator.cardId)}${houseNote}`;
    })
    .join(" ");
}

const NEIGHBOUR_LEADS = [
  (sig: number, other: number) => `${cardRef(other)} lies closest to ${cardRef(sig)}.`,
  (sig: number, other: number) => `Beside ${cardRef(sig)}, ${cardRef(other)} adds its own note.`,
  (sig: number, other: number) => `${cardRef(sig)} meets ${cardRef(other)} on the grid.`,
  (sig: number, other: number) => `Near ${cardRef(sig)} stands ${cardRef(other)}.`,
  (sig: number, other: number) => `The next neighbour of ${cardRef(sig)} is ${cardRef(other)}.`,
  (sig: number, other: number) => `${cardRef(sig)} and ${cardRef(other)} sit side by side.`,
  (sig: number, other: number) => `Alongside ${cardRef(sig)} lies ${cardRef(other)}.`,
  (sig: number, other: number) => `The grid places ${cardRef(other)} next to ${cardRef(sig)}.`,
];

function pairIdentity(positionA: number, positionB: number): string {
  return positionA < positionB ? `${positionA}-${positionB}` : `${positionB}-${positionA}`;
}

function renderGrandTableauNeighbours(facts: SpreadFacts): string {
  const seen = new Set<string>();
  const usedCombinations = new Set<string>();
  const entries: { sigId: number; otherId: number }[] = [];
  for (const significator of facts.significators) {
    for (const pair of facts.pairs) {
      if (pair.positionA !== significator.position && pair.positionB !== significator.position) continue;
      const identity = pairIdentity(pair.positionA, pair.positionB);
      if (seen.has(identity)) continue;
      seen.add(identity);
      const otherId = pair.positionA === significator.position ? pair.cardB : pair.cardA;
      entries.push({ sigId: significator.cardId, otherId });
      usedCombinations.add(pairIdentity(pair.cardA, pair.cardB));
    }
  }
  return entries
    .map((entry, index) => {
      const lead = NEIGHBOUR_LEADS[index % NEIGHBOUR_LEADS.length]!(entry.sigId, entry.otherId);
      return `${lead} ${fullPairNote(entry.sigId, entry.otherId)}`;
    })
    .join(" ");
}

function renderGrandTableauHouses(facts: SpreadFacts): string {
  const sentences: string[] = [];
  const usedPairs = new Set<string>();
  for (const pair of facts.pairs) {
    if (!facts.significators.some((sig) => pair.positionA === sig.position || pair.positionB === sig.position)) continue;
    usedPairs.add(pairIdentity(pair.cardA, pair.cardB));
  }
  let houseIndex = 0;
  for (const significator of facts.significators) {
    const house = facts.houses.find((item) => item.house === significator.cardId);
    if (!house) continue;
    const theme = HOUSE_THEMES[house.house] ?? "its own theme";
    const key = pairIdentity(house.cardId, house.house);
    const relation = usedPairs.has(key) ? "" : ` ${fullPairNote(house.cardId, house.house)}`;
    usedPairs.add(key);
    sentences.push(
      houseIndex % 2 === 0
        ? `In the house of ${cardRef(house.house)} (House ${house.house}), where the theme is ${theme}, lies ${cardRef(house.cardId)}.${relation}`
        : `The house of ${cardRef(house.house)} (House ${house.house}) holds ${cardRef(house.cardId)}, under the theme of ${theme}.${relation}`,
    );
    houseIndex += 1;
  }
  for (const house of facts.houses) {
    if (house.cardId !== house.house) continue;
    sentences.push(
      `${cardRef(house.cardId)} rests in its own house, House ${house.house}. ${ensureSentence(getHouseInterpretation(house.house))}`,
    );
  }
  if (facts.centreAxis.length) {
    const parts = facts.centreAxis.map(
      (card) => `${cardRef(card.cardId)} at position ${card.position} carries ${lowerFirst(cardMeaning(card.cardId))}`,
    );
    sentences.push(
      facts.centreAxis.length === 1
        ? `On the central axis, ${parts[0]}.`
        : `On the central axis, ${parts[0]}, while ${parts[1]}.`,
    );
  }
  return sentences.join(" ");
}

function renderGrandTableauNarrative(facts: SpreadFacts): DeterministicReading["sections"] {
  const rowGroups = facts.groups.filter((group) => group.kind === "row");
  const columnGroups = facts.groups.filter((group) => group.kind === "column");
  const significatorParagraphs = [
    renderGrandTableauSignificators(facts),
    renderGrandTableauNeighbours(facts),
    renderGrandTableauHouses(facts),
  ].filter(Boolean);
  const significatorPositions = new Set(facts.significators.map((significator) => significator.position));
  const evidence = [
    `#### Horizontal lines\n\n${rowGroups.map(renderGroupBlock).join("\n\n")}`,
    `#### Vertical lines\n\n${columnGroups.map(renderGroupBlock).join("\n\n")}`,
    `#### Houses\n\n${facts.houses.map((house) => renderHouseReference(house, significatorPositions)).join("\n")}`,
  ].join("\n\n");
  return [
    { id: "reading", title: "", paragraphs: significatorParagraphs },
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
    sections = [{ id: "reading", title: "", paragraphs: [renderLineNarrative(cardIds)] }];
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
