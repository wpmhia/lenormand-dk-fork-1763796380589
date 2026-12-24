import { CARD_CATALOG } from "@/lib/card-catalog";
import { HOUSE_DEFINITIONS } from "@/lib/interpretation/knowledge/houses";
import { buildSpreadFacts, type SpreadFacts } from "@/lib/interpretation/structured-facts";
import { SPREAD_DEFINITIONS, type SpreadId } from "@/lib/spread-definitions";

export interface DeterministicReading {
  reading: string;
  sections: { id: string; title: string; paragraphs: string[] }[];
  wordCount: number;
}

const TEMPLATES = {
  sections: {
    overview: "Overview",
    significators: "Significators",
    rows: "Rows",
    columns: "Columns",
    diagonals: "Diagonals",
  },
  single: {
    intro: "This single-card reading centres on {card} at position 1.",
    card: "{card}: {meaning}",
  },
  line: {
    intro: "This {spreadLabel} reads from left to right, from {first} to {last}; {center} is the focal card at position {centerPosition}.",
    cards: "The line runs {items}.",
    sequence: "Read in sequence, {first} leads into {center}, and {center} leads into {last}.",
  },
  petit: {
    intro: "This Petit Tableau is read from its centre, {center}, outward. Its rows, columns and diagonals are considered together.",
  },
  grid: {
    row: "Row {index} (positions {positions}): {content}",
    column: "Column {index} (positions {positions}): {content}",
    diagonal: "Diagonal {index} (positions {positions}): {content}",
    rowCard: "{card} at position {position} sits in the house of {houseCard}: {keywords} meet {houseTheme}.",
    rowCardSelf: "{card} at position {position} occupies its own house: {keywords} are reinforced.",
    rowSignificator: "{card} at position {position} sits in the house of {houseCard}: the significator meets {houseTheme}.",
    item: "{card} ({keywords})",
    sequence: "{card}",
  },
  gt: {
    intro: "This Grand Tableau contains all 36 cards. It is read through four rows, nine columns, both significators and the house each card occupies; position numbers are not time.",
    significatorHouse: "{role} is at position {position}, in the house of {houseCard} ({houseTheme}). Nearest cards: {neighbours}.",
    significatorNoHouse: "{role} is at position {position}. Nearest cards: {neighbours}.",
  },
} as const;

const cardMap = new Map(CARD_CATALOG.map((card) => [card.id, card]));
function card(id: number) {
  const match = cardMap.get(id);
  return {
    name: match?.name ?? `Card ${id}`,
    meaning: match?.meaning.general ?? "",
    keywords: match?.keywords?.slice(0, 3) ?? [],
  };
}
function keywordPhrase(id: number): string {
  return phrase(card(id).keywords);
}
function phrase(items: string[]): string {
  if (items.length <= 1) return items[0] ?? "";
  if (items.length === 2) return `${items[0]} and ${items[1]}`;
  return `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}
function fill(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (_, key: string) => String(values[key] ?? `{${key}}`));
}
function list(items: string[]): string {
  return phrase(items);
}
function sentenceList(sentences: string[]): string {
  return sentences.map((sentence) => sentence.trim().replace(/[.]+$/, "") + ".").join(" ");
}
function houseAt(position: number) {
  return { card: card(position), theme: HOUSE_DEFINITIONS[position - 1]?.theme ?? "" };
}
function nearestNames(facts: SpreadFacts, significatorPosition: number): string[] {
  const positions = new Set<number>();
  for (const pair of facts.pairs) {
    if (pair.positionA === significatorPosition) positions.add(pair.positionB);
    if (pair.positionB === significatorPosition) positions.add(pair.positionA);
  }
  return [...positions]
    .sort((a, b) => a - b)
    .map((position) => `${card(facts.cards[position - 1]!.cardId).name} (${position})`);
}
function sequence(group: { cardIds: number[] }): string {
  return group.cardIds.map((id) => fill(TEMPLATES.grid.sequence, { card: card(id).name })).join(" → ");
}
function lineItems(group: { cardIds: number[] }): string {
  return group.cardIds
    .map((id) => fill(TEMPLATES.grid.item, { card: card(id).name, keywords: keywordPhrase(id) }))
    .join(" → ");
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
    const info = card(item.cardId);
    add("overview", TEMPLATES.sections.overview, [
      fill(TEMPLATES.single.intro, { card: info.name }),
      fill(TEMPLATES.single.card, { card: info.name, meaning: info.meaning }),
    ]);
  } else if (facts.layout === "line") {
    const first = card(facts.cards[0]!.cardId);
    const last = card(facts.cards[facts.cards.length - 1]!.cardId);
    const centerCard = facts.cards[Math.floor(facts.cards.length / 2)]!;
    const center = card(centerCard.cardId);
    const spreadLabel = SPREAD_DEFINITIONS[input.spreadId]?.label ?? input.spreadId;
    add("overview", TEMPLATES.sections.overview, [
      fill(TEMPLATES.line.intro, { spreadLabel, first: first.name, last: last.name, center: center.name, centerPosition: centerCard.position }),
      fill(TEMPLATES.line.cards, { items: lineItems({ cardIds: facts.cards.map((item) => item.cardId) }) }),
    ]);
    add("sequence", "Sequence", [
      fill(TEMPLATES.line.sequence, { first: first.name, center: center.name, last: last.name }),
    ]);
  } else if (facts.spreadId === "comprehensive") {
    const centerCard = facts.centre ?? facts.cards[4]!;
    add("overview", TEMPLATES.sections.overview, [
      fill(TEMPLATES.petit.intro, { center: card(centerCard.cardId).name }),
    ]);
    const rows = facts.groups.filter((g) => g.kind === "row");
    add(
      "rows",
      TEMPLATES.sections.rows,
      rows.map((group, index) =>
        fill(TEMPLATES.grid.row, {
          index: index + 1,
          positions: group.positions.join(", "),
          content: `${lineItems(group)}.`,
        }),
      ),
    );
    const columns = facts.groups.filter((g) => g.kind === "column");
    add(
      "columns",
      TEMPLATES.sections.columns,
      columns.map((group, index) =>
        fill(TEMPLATES.grid.column, {
          index: index + 1,
          positions: group.positions.join(", "),
          content: `${sequence(group)}.`,
        }),
      ),
    );
    const diagonalGroups = facts.groups.filter((g) => g.kind === "diagonal");
    add(
      "diagonals",
      TEMPLATES.sections.diagonals,
      diagonalGroups.map((group, index) =>
        fill(TEMPLATES.grid.diagonal, {
          index: index + 1,
          positions: group.positions.join(", "),
          content: `${sequence(group)}.`,
        }),
      ),
    );
  } else {
    add("overview", TEMPLATES.sections.overview, [TEMPLATES.gt.intro]);
    const significators = facts.significators.map((sig) => {
      const house = houseAt(sig.position);
      const neighbours = nearestNames(facts, sig.position);
      return fill(house.theme ? TEMPLATES.gt.significatorHouse : TEMPLATES.gt.significatorNoHouse, {
        role: sig.cardId === 29 ? "Woman" : "Man",
        position: sig.position,
        houseCard: house.card.name,
        houseTheme: house.theme,
        neighbours: list(neighbours),
      });
    });
    add("significators", TEMPLATES.sections.significators, significators);
    const rows = facts.groups.filter((g) => g.kind === "row");
    add(
      "rows",
      TEMPLATES.sections.rows,
      rows.map((group, index) =>
        fill(TEMPLATES.grid.row, {
          index: index + 1,
          positions: group.positions.join(", "),
          content: sentenceList(
            group.cardIds.map((id, i) => {
              const position = group.positions[i]!;
              const info = card(id);
              const house = houseAt(position);
              const template =
                id === 28 || id === 29
                  ? TEMPLATES.grid.rowSignificator
                  : id === position
                    ? TEMPLATES.grid.rowCardSelf
                    : TEMPLATES.grid.rowCard;
              return fill(template, {
                card: info.name,
                position,
                houseCard: house.card.name,
                houseTheme: house.theme,
                keywords: keywordPhrase(id),
              });
            }),
          ),
        }),
      ),
    );
    const columns = facts.groups.filter((g) => g.kind === "column");
    add(
      "columns",
      TEMPLATES.sections.columns,
      columns.map((group, index) =>
        fill(TEMPLATES.grid.column, {
          index: index + 1,
          positions: group.positions.join(", "),
          content: `${sequence(group)}.`,
        }),
      ),
    );
  }

  const reading = sections.map((section) => `${section.title}\n\n${section.paragraphs.join("\n\n")}`).join("\n\n");
  return { reading, sections, wordCount: reading.split(/\s+/).filter(Boolean).length };
}
