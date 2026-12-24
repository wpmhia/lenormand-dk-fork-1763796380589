import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { buildSpreadFacts, type SpreadFacts } from "../../../lib/interpretation/structured-facts";
import type { SpreadId } from "../../../lib/spread-definitions";

export interface LocalePack {
  locale: string;
  cards: Record<string, { name: string; meaning: string }>;
  pairs: Record<string, string>;
  houses: Record<string, { theme: string; text: string }>;
  spreads: Record<string, { label: string; description: string }>;
  sections: { overview: string; significators: string; rows: string; columns: string; diagonals: string; combinations: string };
  roles: { Woman: string; Man: string };
  single: { intro: string; card: string };
  line: { intro: string; cards: string; combination: string };
  petit: { intro: string };
  grid: { row: string; column: string; diagonal: string; rowCard: string; rowCardNoHouse: string; columnCard: string; columnCombination: string };
  gt: { intro: string; significatorHouse: string; significatorNoHouse: string };
}

export interface DeterministicReading {
  reading: string;
  sections: { id: string; title: string; paragraphs: string[] }[];
  wordCount: number;
  readingLocale: string;
  fallback: boolean;
}

const localesDir = resolve(dirname(fileURLToPath(import.meta.url)), "locales");
const locales = new Map<string, LocalePack>();
export function loadLocale(locale: string): { pack: LocalePack; fallback: boolean } {
  const lang = locale.toLowerCase().split(/[-_]/)[0]!;
  if (!locales.has(lang)) {
    try {
      locales.set(lang, JSON.parse(readFileSync(resolve(localesDir, `${lang}.json`), "utf8")) as LocalePack);
    } catch {
      // fall through to English
    }
  }
  const pack = locales.get(lang) ?? locales.get("en") ?? (locales.set("en", JSON.parse(readFileSync(resolve(localesDir, "en.json"), "utf8")) as LocalePack), locales.get("en")!);
  return { pack, fallback: pack.locale !== lang };
}
const listFormat = new Map<string, Intl.ListFormat>();
function list(lang: string, items: string[]): string {
  if (!listFormat.has(lang)) listFormat.set(lang, new Intl.ListFormat(lang, { style: "long", type: "conjunction" }));
  return listFormat.get(lang)!.format(items);
}
function fill(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (_, key: string) => String(values[key] ?? `{${key}}`));
}
function card(pack: LocalePack, id: number) {
  return pack.cards[String(id)] ?? { name: `Card ${id}`, meaning: "" };
}
function baseVars(facts: SpreadFacts) {
  return {
    positions: facts.groups.find((group) => group.kind === "row")?.positions.join(", ") ?? facts.cards.map((c) => c.position).join(", "),
  };
}
function sentenceList(sentences: string[]): string {
  return sentences.map((sentence) => sentence.trim().replace(/[.]+$/, "") + ".").join(" ");
}
function houseAt(pack: LocalePack, position: number) {
  return { card: card(pack, position), theme: pack.houses[String(position)]?.theme ?? "" };
}
function nearestNames(pack: LocalePack, facts: SpreadFacts, significatorPosition: number): string[] {
  const positions = new Set<number>();
  for (const pair of facts.pairs) {
    if (pair.positionA === significatorPosition) positions.add(pair.positionB);
    if (pair.positionB === significatorPosition) positions.add(pair.positionA);
  }
  return [...positions]
    .sort((a, b) => a - b)
    .map((position) => `${card(pack, facts.cards[position - 1]!.cardId).name} (${position})`);
}

export function buildDeterministicReading(input: {
  spreadId: SpreadId;
  cardIds: number[];
  significatorPreference?: "woman" | "man" | "both";
  locale?: string;
}): DeterministicReading {
  const { pack, fallback } = loadLocale(input.locale ?? "en");
  const facts = buildSpreadFacts(input.spreadId, input.cardIds, input.significatorPreference ?? "both");
  const sections: DeterministicReading["sections"] = [];
  const add = (id: string, title: string, paragraphs: string[]) => {
    if (paragraphs.length) sections.push({ id, title, paragraphs });
  };

  if (facts.layout === "single") {
    const item = facts.cards[0]!;
    const info = card(pack, item.cardId);
    add("overview", pack.sections.overview, [
      fill(pack.single.intro, { card: info.name }),
      fill(pack.single.card, { card: info.name, meaning: info.meaning }),
    ]);
  } else if (facts.layout === "line") {
    const first = card(pack, facts.cards[0]!.cardId);
    const last = card(pack, facts.cards[facts.cards.length - 1]!.cardId);
    const centerCard = facts.cards[Math.floor(facts.cards.length / 2)]!;
    const center = card(pack, centerCard.cardId);
    const spreadLabel = pack.spreads[input.spreadId]?.label ?? input.spreadId;
    add("overview", pack.sections.overview, [
      fill(pack.line.intro, { spreadLabel, first: first.name, last: last.name, center: center.name, centerPosition: centerCard.position }),
      fill(pack.line.cards, {
        positions: facts.cards.map((c) => c.position).join(", "),
        cardList: facts.cards.map((c) => card(pack, c.cardId).name).join(", "),
      }),
    ]);
    const combinations = facts.pairs.map((pair) => {
      const a = card(pack, pair.cardA);
      const b = card(pack, pair.cardB);
      return fill(pack.line.combination, { a: a.name, b: b.name, aMeaning: a.meaning, bMeaning: b.meaning });
    });
    add("combinations", pack.sections.combinations, combinations);
  } else if (facts.spreadId === "comprehensive") {
    const centerCard = facts.centre ?? facts.cards[4]!;
    add("overview", pack.sections.overview, [
      fill(pack.petit.intro, { center: card(pack, centerCard.cardId).name }),
    ]);
    const rows = facts.groups.filter((g) => g.kind === "row");
    add(
      "rows",
      pack.sections.rows,
      rows.map((group, index) =>
        fill(pack.grid.row, {
          index: index + 1,
          positions: group.positions.join(", "),
          sentences: sentenceList(group.cardIds.map((id, i) => fill(pack.grid.rowCardNoHouse, { card: card(pack, id).name, position: group.positions[i], meaning: card(pack, id).meaning }))),
        }),
      ),
    );
    const columns = facts.groups.filter((g) => g.kind === "column");
    add(
      "columns",
      pack.sections.columns,
      columns.map((group, index) => {
        const cards = group.cardIds.map((id) => card(pack, id));
        const a = cards[0]!;
        const b = cards[cards.length - 1]!;
        const statements = group.cardIds.map((id, i) => fill(pack.grid.columnCard, { position: group.positions[i], card: card(pack, id).name }));
        statements.push(fill(pack.grid.columnCombination, { a: a.name, b: b.name, aMeaning: a.meaning, bMeaning: b.meaning }));
        return fill(pack.grid.column, { index: index + 1, positions: group.positions.join(", "), sentences: sentenceList(statements) });
      }),
    );
    const diagonalGroups = facts.groups.filter((g) => g.kind === "diagonal");
    add(
      "diagonals",
      pack.sections.diagonals,
      diagonalGroups.map((group, index) =>
        fill(pack.grid.diagonal, {
          index: index + 1,
          positions: group.positions.join(", "),
          sentences: sentenceList(group.cardIds.map((id, i) => fill(pack.grid.rowCardNoHouse, { card: card(pack, id).name, position: group.positions[i], meaning: card(pack, id).meaning }))),
        }),
      ),
    );
  } else {
    // Grand Tableau: every row covers all 36 cards with their house interaction; columns add vertical context.
    add("overview", pack.sections.overview, [pack.gt.intro]);
    const significators = facts.significators.map((sig) => {
      const info = card(pack, sig.cardId);
      const role = sig.cardId === 29 ? pack.roles.Woman : pack.roles.Man;
      const house = houseAt(pack, sig.position);
      const neighbours = nearestNames(pack, facts, sig.position);
      const template = pack.houses[String(sig.position)] ? pack.gt.significatorHouse : pack.gt.significatorNoHouse;
      return fill(template, {
        role,
        position: sig.position,
        houseCard: house.card.name,
        houseTheme: house.theme,
        meaning: info.meaning,
        neighbours: list(pack.locale, neighbours),
      });
    });
    add("significators", pack.sections.significators, significators);
    const rows = facts.groups.filter((g) => g.kind === "row");
    add(
      "rows",
      pack.sections.rows,
      rows.map((group, index) =>
        fill(pack.grid.row, {
          index: index + 1,
          positions: group.positions.join(", "),
          sentences: sentenceList(
            group.cardIds.map((id, i) => {
              const position = group.positions[i]!;
              const info = card(pack, id);
              const house = houseAt(pack, position);
              return fill(pack.grid.rowCard, {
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
      pack.sections.columns,
      columns.map((group, index) => {
        const names = group.cardIds.map((id) => card(pack, id).name);
        const statements = group.cardIds.map((id, i) => fill(pack.grid.columnCard, { position: group.positions[i], card: card(pack, id).name }));
        const middle = Math.floor(group.cardIds.length / 2);
        const a = card(pack, group.cardIds[middle - 1]!);
        const b = card(pack, group.cardIds[middle]!);
        statements.push(fill(pack.grid.columnCombination, { a: a.name, b: b.name, aMeaning: a.meaning, bMeaning: b.meaning }));
        return fill(pack.grid.column, { index: index + 1, positions: group.positions.join(", "), sentences: sentenceList(statements) });
      }),
    );
  }

  const reading = sections.map((section) => `${section.title}\n\n${section.paragraphs.join("\n\n")}`).join("\n\n");
  return {
    reading,
    sections,
    wordCount: reading.split(/\s+/).filter(Boolean).length,
    readingLocale: pack.locale,
    fallback,
  };
}
