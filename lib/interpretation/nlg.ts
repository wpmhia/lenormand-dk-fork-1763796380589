import { CARD_CATALOG } from "@/lib/card-catalog";
import { KNOWLEDGE_BANK } from "@/lib/interpretation/knowledge/bank";
import { HOUSE_DEFINITIONS } from "@/lib/interpretation/knowledge/houses";
import { buildSpreadFacts, pairKey, type SpreadFacts } from "@/lib/interpretation/structured-facts";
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

const NON_UNIVERSAL_PAIR = /\b(work|jobs?|career|employ\w*|business|commerce|trade|market|money|income|financ\w*|salary|debt|marriage|wedding|divorce|relationship|couples?'?|partner|lover|romantic|dating|love|affection|attraction|family|home|household|housing|property|rent|health|illness|medical|doctor|hospital|pregnan\w*|study|exam|school|college|education|legal|law|court|contract|client|customer|sale|purchase|buying|office|boss|colleague|invitation|public|social|immigration|visa|you|your|yours|meets?)\b/i;

const cardMap = new Map(CARD_CATALOG.map((card) => [card.id, card]));

function card(id: number) {
  const match = cardMap.get(id);
  return {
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

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function pairInteraction(cardA: number, cardB: number): string {
  const raw = KNOWLEDGE_BANK[`pair.${pairKey(cardA, cardB)}`];
  const title = raw ? (raw.match(/^[^.]+/)?.[0] ?? raw).trim() : "";
  if (title && !NON_UNIVERSAL_PAIR.test(title)) return title;
  return `${corePhrase(cardA)} alongside ${corePhrase(cardB)}`;
}

function pairNote(cardA: number, cardB: number): string {
  return `${card(cardA).name} with ${card(cardB).name}: ${capitalize(pairInteraction(cardA, cardB))}`;
}

function lineNotes(cardIds: number[]): string {
  const notes = cardIds.slice(0, -1).map((id, index) => pairNote(id, cardIds[index + 1]!));
  return `${notes.join("; ")}.`;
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

function grandTableauRow(group: { cardIds: number[] }, index: number): string {
  const ids = group.cardIds;
  const mid = Math.floor(ids.length / 2);
  const left = Math.max(0, mid - 1);
  const right = Math.min(ids.length - 1, mid + 1);
  const start = card(ids[0]!).name;
  const end = card(ids[ids.length - 1]!).name;
  const center = card(ids[mid]!).name;
  return `Row ${index} (${start} to ${end}, centred on ${center}) — ${pairNote(ids[left]!, ids[mid]!)}; ${pairNote(ids[mid]!, ids[right]!)}.`;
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
      lineNotes(facts.cards.map((item) => item.cardId)),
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
      rows.map((group, index) => `Row ${index + 1} — ${lineNotes(group.cardIds)}`),
    );
    const columns = facts.groups.filter((group) => group.kind === "column");
    add(
      "columns",
      SECTIONS.columns,
      columns.map((group, index) => `Column ${index + 1} — ${lineNotes(group.cardIds)}`),
    );
    const diagonalGroups = facts.groups.filter((group) => group.kind === "diagonal");
    add(
      "diagonals",
      SECTIONS.diagonals,
      diagonalGroups.map((group, index) => `Diagonal ${index + 1} — ${lineNotes(group.cardIds)}`),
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
      rows.map((group, index) => grandTableauRow(group, index + 1)),
    );
    const columns = facts.groups.filter((group) => group.kind === "column");
    add(
      "columns",
      SECTIONS.columns,
      columns.map((group, index) => {
        const items = group.positions.map((position, i) => houseItem(position, group.cardIds[i]!));
        return `Column ${index + 1} places ${phrase(items)}.`;
      }),
    );
  }

  const reading = sections.map((section) => `${section.title}\n\n${section.paragraphs.join("\n\n")}`).join("\n\n");
  return { reading, sections, wordCount: reading.split(/\s+/).filter(Boolean).length };
}
