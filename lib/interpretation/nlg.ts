import { CARD_CATALOG } from "@/lib/card-catalog";
import { HOUSE_DEFINITIONS } from "@/lib/interpretation/knowledge/houses";
import { buildSpreadFacts, type SpreadFacts } from "@/lib/interpretation/structured-facts";
import type { SpreadId } from "@/lib/spread-definitions";

export interface DeterministicReading {
  reading: string;
  sections: { id: string; title: string; paragraphs: string[] }[];
  wordCount: number;
}

const SECTIONS = {
  overview: "Overview",
  significators: "Significators",
  rows: "Rows",
  columns: "Columns",
  diagonals: "Diagonals",
  reading: "Reading",
} as const;

const cardMap = new Map(CARD_CATALOG.map((card) => [card.id, card]));

function card(id: number) {
  const match = cardMap.get(id);
  return {
    id,
    name: match?.name ?? `Card ${id}`,
    meaning: match?.meaning.general ?? match?.uprightMeaning ?? "",
  };
}

function phrase(items: string[]): string {
  if (items.length <= 1) return items[0] ?? "";
  if (items.length === 2) return `${items[0]} and ${items[1]}`;
  return `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}

function corePhrase(id: number): string {
  if (id === 13) return "new beginning, smallness and youth";
  if (id === 27) return "written message, document and information";
  if (id === 28) return "a man in the situation";
  if (id === 29) return "a woman in the situation";
  const base = card(id).meaning.split(";")[0]!.replace(/\.+$/, "").trim();
  const parts = base
    .split(/,\s*/)
    .map((part) => part.trim())
    .filter(Boolean)
    .slice(0, 3);
  const joined = phrase(parts);
  return joined.charAt(0).toLowerCase() + joined.slice(1);
}

function possessive(name: string): string {
  return name.endsWith("s") && !name.endsWith("ss") ? `${name}'` : `${name}'s`;
}

function ownedCore(id: number): string {
  if (id === 28) return "the Man's presence in the situation";
  if (id === 29) return "the Woman's presence in the situation";
  const core = corePhrase(id).replace(/^(?:a|an|the)\s+/i, "");
  return `${possessive(card(id).name)} ${core}`;
}

function pathSentence(subject: string, items: string[]): string {
  if (items.length === 0) return "";
  if (items.length === 1) return `${subject} holds ${items[0]}.`;
  if (items.length === 2) return `${subject} runs from ${items[0]} to ${items[1]}.`;
  return `${subject} runs from ${items[0]} through ${phrase(items.slice(1, -1))} to ${items[items.length - 1]}.`;
}

function houseAt(position: number) {
  return {
    card: card(position),
    theme: HOUSE_DEFINITIONS[position - 1]?.theme ?? "",
  };
}

function houseItem(position: number, cardId: number): string {
  const occupant = card(cardId);
  const house = houseAt(position);
  if (cardId === position) {
    return `${occupant.name} in its own house of ${house.theme}`;
  }
  return `${occupant.name} in the house of ${house.card.name} (${house.theme})`;
}

function nearestNames(facts: SpreadFacts, significatorPosition: number): string[] {
  const positions = new Set<number>();
  for (const pair of facts.pairs) {
    if (pair.positionA === significatorPosition) positions.add(pair.positionB);
    if (pair.positionB === significatorPosition) positions.add(pair.positionA);
  }
  return [...positions]
    .sort((a, b) => a - b)
    .map((position) => card(facts.cards[position - 1]!.cardId).name);
}

function lineParagraph(cardIds: number[]): string {
  const cards = cardIds.map((id) => card(id));
  if (cards.length === 3) {
    const [a, b, c] = cards;
    if (!a || !b || !c) return "";
    return `${a.name} opens the line with ${corePhrase(a.id)}, carried into ${b.name}'s ${corePhrase(b.id)} at the centre. From there the line reaches ${c.name}'s ${corePhrase(c.id)}.`;
  }
  const centerIndex = Math.floor(cards.length / 2);
  const first = cards[0];
  const second = cards[1];
  const center = cards[centerIndex];
  const closing = cards[cards.length - 1];
  if (!first || !second || !center || !closing) return "";
  const between = cards.slice(centerIndex + 1, -1);
  const betweenPhrase = between.length
    ? `through ${between.map((item) => `${item.name}'s ${corePhrase(item.id)}`).join(" and ")} to`
    : "to";
  return `${first.name} opens the line with ${corePhrase(first.id)}; ${second.name} adds ${corePhrase(second.id)}, and ${center.name} holds the centre with ${corePhrase(center.id)}. From there the line moves ${betweenPhrase} ${closing.name}'s ${corePhrase(closing.id)}.`;
}

export function buildDeterministicReading(input: {
  spreadId: SpreadId;
  cardIds: number[];
  significatorPreference?: "woman" | "man" | "both";
}): DeterministicReading {
  const facts = buildSpreadFacts(input.spreadId, input.cardIds, input.significatorPreference ?? "both");
  const sections: DeterministicReading["sections"] = [];
  const add = (id: string, title: string, paragraphs: string[]) => {
    if (paragraphs.length) sections.push({ id, title, paragraphs });
  };

  if (facts.layout === "single") {
    const item = facts.cards[0]!;
    add("overview", SECTIONS.overview, [
      `This single-card reading centres on ${card(item.cardId).name}, which brings ${corePhrase(item.cardId)}.`,
    ]);
  } else if (facts.layout === "line") {
    const centerCard = facts.cards[Math.floor(facts.cards.length / 2)]!;
    const countWord = facts.cardCount === 3 ? "three" : "five";
    add("reading", SECTIONS.reading, [
      `This ${countWord}-card line reads from left to right, with ${card(centerCard.cardId).name} as its focal centre.`,
      lineParagraph(facts.cards.map((item) => item.cardId)),
    ]);
  } else if (facts.spreadId === "comprehensive") {
    const centerCard = facts.centre ?? facts.cards[4]!;
    add("overview", SECTIONS.overview, [
      `The Petit Tableau takes ${card(centerCard.cardId).name} as its centre, carrying ${corePhrase(centerCard.cardId)}. Its rows, columns and diagonals show how the surrounding cards connect around that centre.`,
    ]);
    const rows = facts.groups.filter((group) => group.kind === "row");
    add(
      "rows",
      SECTIONS.rows,
      rows.map((group, index) => {
        const items = group.cardIds.map((id) => ownedCore(id));
        return pathSentence(`Row ${index + 1}`, items);
      }),
    );
    const columns = facts.groups.filter((group) => group.kind === "column");
    add(
      "columns",
      SECTIONS.columns,
      columns.map((group, index) => {
        const items = group.cardIds.map((id) => ownedCore(id));
        return pathSentence(`Column ${index + 1}`, items);
      }),
    );
    const diagonalGroups = facts.groups.filter((group) => group.kind === "diagonal");
    add(
      "diagonals",
      SECTIONS.diagonals,
      diagonalGroups.map((group, index) => {
        const items = group.cardIds.map((id) => ownedCore(id));
        return pathSentence(`Diagonal ${index + 1}`, items);
      }),
    );
  } else {
    add("overview", SECTIONS.overview, [
      "This Grand Tableau is read through four rows, nine columns, both significators and the houses the cards occupy; position numbers are not time.",
    ]);
    const significators = facts.significators.map((sig) => {
      const house = houseAt(sig.position);
      const role = sig.cardId === 29 ? "Woman" : "Man";
      const pronoun = sig.cardId === 29 ? "her" : "his";
      const neighbours = nearestNames(facts, sig.position);
      if (!house.theme) {
        return `${role} is at position ${sig.position}. The nearest cards are ${phrase(neighbours)}.`;
      }
      const placement =
        sig.cardId === sig.position
          ? `${role} is at position ${sig.position}, in ${pronoun} own house (${house.theme}).`
          : `${role} is at position ${sig.position}, in the house of ${house.card.name} (${house.theme}).`;
      return `${placement} The nearest cards are ${phrase(neighbours)}.`;
    });
    add("significators", SECTIONS.significators, significators);
    const rows = facts.groups.filter((group) => group.kind === "row");
    add(
      "rows",
      SECTIONS.rows,
      rows.map((group, index) => {
        const items = group.cardIds.map((id) => ownedCore(id));
        return pathSentence(`Row ${index + 1}`, items);
      }),
    );
    const columns = facts.groups.filter((group) => group.kind === "column");
    add(
      "columns",
      SECTIONS.columns,
      columns.map((group, index) => {
        const items = group.positions.map((position, i) => houseItem(position, group.cardIds[i]!));
        return pathSentence(`Column ${index + 1}`, items);
      }),
    );
  }

  const reading = sections.map((section) => `${section.title}\n\n${section.paragraphs.join("\n\n")}`).join("\n\n");
  return { reading, sections, wordCount: reading.split(/\s+/).filter(Boolean).length };
}
