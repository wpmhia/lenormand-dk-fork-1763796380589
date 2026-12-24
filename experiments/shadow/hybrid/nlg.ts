import { CARD_CATALOG } from "../../../lib/card-catalog";
import { HOUSE_DEFINITIONS } from "../../../lib/interpretation/knowledge/houses";
import { buildSpreadFacts, type SpreadFacts } from "../../../lib/interpretation/structured-facts";
import { SPREAD_DEFINITIONS, type SpreadId } from "../../../lib/spread-definitions";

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
    combinations: "Combinations",
  },
  single: {
    intro: "This single-card reading centres on {card} at position 1.",
    card: "{card}: {meaning}",
  },
  line: {
    intro: "This {spreadLabel} reads from left to right, from {first} to {last}; {center} is the focal card at position {centerPosition}.",
    cards: "Positions {positions}: {cardList}.",
    combination: "{a} meets {b}: {aMeaning} Read together with {bMeaning}",
  },
  petit: {
    intro: "This Petit Tableau is read from its centre, {center}, outward. Its rows, columns, diagonals and neighbouring cards are considered together.",
  },
  grid: {
    row: "Row {index} (positions {positions}): {sentences}",
    column: "Column {index} (positions {positions}): {sentences}",
    diagonal: "Diagonal {index} (positions {positions}): {sentences}",
    rowCard: "{card} at position {position} sits in the house of {houseCard} ({houseTheme}): {meaning}",
    rowCardNoHouse: "{card} at position {position}: {meaning}",
    columnCard: "position {position} is {card}",
    columnCombination: "Within the column, {a} meets {b}: {aMeaning} Read together with {bMeaning}",
  },
  gt: {
    intro: "This Grand Tableau contains all 36 cards. It is read through four rows, nine columns, both significators, and the house each card occupies; position numbers are not time.",
    significatorHouse: "{role} is at position {position}, in the house of {houseCard} ({houseTheme}): {meaning} Its nearest cards are {neighbours}.",
    significatorNoHouse: "{role} is at position {position}: {meaning} Its nearest cards are {neighbours}.",
  },
} as const;

const cardMap = new Map(CARD_CATALOG.map((card) => [card.id, card]));
function card(id: number) {
  const match = cardMap.get(id);
  return { name: match?.name ?? `Card ${id}`, meaning: match?.meaning.general ?? "" };
}
function fill(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (_, key: string) => String(values[key] ?? `{${key}}`));
}
function list(items: string[]): string {
  if (items.length <= 1) return items[0] ?? "";
  if (items.length === 2) return `${items[0]} and ${items[1]}`;
  return `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}
function sentenceList(sentences: string[]): string {
  return sentences.map((sentence) => sentence.trim().replace(/[.]+$/, "") + ".").join(" ");
}
function houseAt(position: number) {
  const definition = HOUSE_DEFINITIONS[position - 1];
  return { card: card(position), theme: definition?.theme ?? "", text: definition?.text ?? "" };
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
      fill(TEMPLATES.line.cards, {
        positions: facts.cards.map((c) => c.position).join(", "),
        cardList: facts.cards.map((c) => card(c.cardId).name).join(", "),
      }),
    ]);
    add(
      "combinations",
      TEMPLATES.sections.combinations,
      facts.pairs.map((pair) => {
        const a = card(pair.cardA);
        const b = card(pair.cardB);
        return fill(TEMPLATES.line.combination, { a: a.name, b: b.name, aMeaning: a.meaning, bMeaning: b.meaning });
      }),
    );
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
          sentences: sentenceList(group.cardIds.map((id, i) => fill(TEMPLATES.grid.rowCardNoHouse, { card: card(id).name, position: group.positions[i], meaning: card(id).meaning }))),
        }),
      ),
    );
    const columns = facts.groups.filter((g) => g.kind === "column");
    add(
      "columns",
      TEMPLATES.sections.columns,
      columns.map((group, index) => {
        const cards = group.cardIds.map((id) => card(id));
        const a = cards[0]!;
        const b = cards[cards.length - 1]!;
        const statements = group.cardIds.map((id, i) => fill(TEMPLATES.grid.columnCard, { position: group.positions[i], card: card(id).name }));
        statements.push(fill(TEMPLATES.grid.columnCombination, { a: a.name, b: b.name, aMeaning: a.meaning, bMeaning: b.meaning }));
        return fill(TEMPLATES.grid.column, { index: index + 1, positions: group.positions.join(", "), sentences: sentenceList(statements) });
      }),
    );
    const diagonalGroups = facts.groups.filter((g) => g.kind === "diagonal");
    add(
      "diagonals",
      TEMPLATES.sections.diagonals,
      diagonalGroups.map((group, index) =>
        fill(TEMPLATES.grid.diagonal, {
          index: index + 1,
          positions: group.positions.join(", "),
          sentences: sentenceList(group.cardIds.map((id, i) => fill(TEMPLATES.grid.rowCardNoHouse, { card: card(id).name, position: group.positions[i], meaning: card(id).meaning }))),
        }),
      ),
    );
  } else {
    add("overview", TEMPLATES.sections.overview, [TEMPLATES.gt.intro]);
    const significators = facts.significators.map((sig) => {
      const info = card(sig.cardId);
      const role = sig.cardId === 29 ? "Woman" : "Man";
      const house = houseAt(sig.position);
      const neighbours = nearestNames(facts, sig.position);
      return fill(house.text ? TEMPLATES.gt.significatorHouse : TEMPLATES.gt.significatorNoHouse, {
        role,
        position: sig.position,
        houseCard: house.card.name,
        houseTheme: house.theme,
        meaning: info.meaning,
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
          sentences: sentenceList(
            group.cardIds.map((id, i) => {
              const position = group.positions[i]!;
              const info = card(id);
              const house = houseAt(position);
              return fill(TEMPLATES.grid.rowCard, {
                card: info.name,
                position,
                houseCard: house.card.name,
                houseTheme: house.theme,
                meaning: info.meaning,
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
      columns.map((group, index) => {
        const statements = group.cardIds.map((id, i) => fill(TEMPLATES.grid.columnCard, { position: group.positions[i], card: card(id).name }));
        const middle = Math.floor(group.cardIds.length / 2);
        const a = card(group.cardIds[middle - 1]!);
        const b = card(group.cardIds[middle]!);
        statements.push(fill(TEMPLATES.grid.columnCombination, { a: a.name, b: b.name, aMeaning: a.meaning, bMeaning: b.meaning }));
        return fill(TEMPLATES.grid.column, { index: index + 1, positions: group.positions.join(", "), sentences: sentenceList(statements) });
      }),
    );
  }

  const reading = sections.map((section) => `${section.title}\n\n${section.paragraphs.join("\n\n")}`).join("\n\n");
  return { reading, sections, wordCount: reading.split(/\s+/).filter(Boolean).length };
}
