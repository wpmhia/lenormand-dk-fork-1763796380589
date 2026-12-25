import { describe, expect, it } from "vitest";
import { CARD_CATALOG } from "@/lib/card-catalog";
import { buildDeterministicReading } from "@/lib/interpretation/nlg";

const cardName = (id: number) => CARD_CATALOG.find((card) => card.id === id)!.name;
const GT_CARDS = [7, 8, 22, 17, 30, 35, 18, 25, 32, 20, 29, 27, 23, 34, 21, 24, 33, 12, 1, 4, 15, 3, 2, 26, 11, 10, 13, 9, 6, 16, 5, 14, 19, 31, 28, 36];

describe("deterministic English NLG Reading", () => {
  it("generates a concise single-card Reading without any answer wording", () => {
    const result = buildDeterministicReading({ spreadId: "single-card", cardIds: [16] });
    expect(result.reading).toContain("Stars");
    expect(result.reading).toContain("Reading");
    expect(result.reading).not.toMatch(/^Answer:/m);
    expect(result.wordCount).toBeGreaterThanOrEqual(12);
  });

  it("explains a 3-card line through its adjacent card combinations", () => {
    const result = buildDeterministicReading({ spreadId: "sentence-3", cardIds: [24, 21, 33] });
    expect(result.reading).toContain("Heart with Mountain: An obstacle before the heart.");
    expect(result.reading).toContain("Mountain with Key: The key to the mountain.");
    expect(result.reading).not.toContain("Overview");
    expect(result.reading).not.toContain("Sequence");
    expect(result.reading).not.toContain("meets");
    expect(result.reading).not.toContain("→");
    expect(result.reading).not.toContain("position");
    expect(result.reading).not.toContain("The Heart loves");
  });

  it("covers rows, columns and diagonals for the Petit Tableau", () => {
    const cards = [6, 34, 30, 35, 16, 8, 21, 32, 11];
    const result = buildDeterministicReading({ spreadId: "comprehensive", cardIds: cards });
    for (const card of cards) expect(result.reading).toContain(cardName(card));
    expect(result.reading).toContain("Top row");
    expect(result.reading).toContain("Left column");
    expect(result.reading).toContain("Diagonal from top left to bottom right");
    expect(result.reading).toContain("Diagonal from top right to bottom left");
    expect(result.reading).not.toContain("meets");
    expect(result.reading).not.toContain("→");
    expect(result.reading).not.toContain("(positions");
  });

  it("covers all 36 cards, rows, columns, significators and houses for Grand Tableau", () => {
    const result = buildDeterministicReading({ spreadId: "grand-tableau", cardIds: GT_CARDS });
    for (const id of Array.from({ length: 36 }, (_, i) => i + 1)) {
      expect(result.reading).toContain(cardName(id));
    }
    expect(result.reading).toContain("Woman at position 11, in the house of Whip");
    expect(result.reading).toContain("Man at position 35, in the house of Anchor");
    expect(result.reading).toContain("House 36 (Cross in its own house)");
    expect(result.reading).toContain("House 17 (house of Stork) — Key with Stork");
    expect(result.reading).toContain("Row 1");
    expect(result.reading).toContain("Row 4");
    expect(result.reading).toContain("Column 1");
    expect(result.reading).toContain("Column 9");
    expect(result.reading).not.toContain("Diagonal");
    expect(result.reading).not.toContain("Conflict at work");
    expect(result.reading).not.toContain("The Heart loves");
    expect(result.reading).not.toContain("meets");
    expect(result.reading).not.toContain("→");
    expect(result.reading).not.toContain("Sequence");
    expect(result.reading).not.toMatch(/^Answer:/m);
  });

  it("reads the regression Petit Tableau through concise pair interactions", () => {
    const result = buildDeterministicReading({
      spreadId: "comprehensive",
      cardIds: [32, 30, 8, 15, 17, 29, 13, 35, 3],
    });
    for (const card of [32, 30, 8, 15, 17, 29, 13, 35, 3]) {
      expect(result.reading).toContain(cardName(card));
    }
    expect(result.reading).toContain("Top row — Moon with Lily: Peace felt deeply. Lily with Coffin: Peace after an ending.");
    expect(result.reading).toContain("Middle column — Lily with Stork: A change that brings peace. Stork with Anchor: A change anchored.");
    expect(result.reading).toContain("Diagonal from top left to bottom right — Moon with Stork: A change felt deeply. Stork with Ship: A journey that becomes a move.");
    expect(result.reading).not.toContain("runs from");
    expect(result.reading).not.toContain("through");
    expect(result.reading).not.toContain("→");
    expect(result.reading).not.toContain("meets");
  });

  it("does not inject domain-specific pair notes as universal meanings", () => {
    const result = buildDeterministicReading({ spreadId: "sentence-3", cardIds: [11, 14, 33] });
    expect(result.reading).toContain("Whip with Fox: Friction with strategy.");
    expect(result.reading).not.toContain("Conflict at work");
    expect(result.reading).not.toContain("employment matters");
  });

  it("uses the same ordered combination interpretation across every spread", () => {
    const rest = Array.from({ length: 36 }, (_, i) => i + 1).filter((id) => id !== 24 && id !== 21);
    const readings = [
      buildDeterministicReading({ spreadId: "sentence-3", cardIds: [24, 21, 33] }),
      buildDeterministicReading({ spreadId: "sentence-5", cardIds: [24, 21, 33, 16, 31] }),
      buildDeterministicReading({ spreadId: "comprehensive", cardIds: [24, 21, 6, 34, 30, 35, 16, 8, 11] }),
      buildDeterministicReading({ spreadId: "grand-tableau", cardIds: [24, 21, ...rest] }),
    ];
    for (const result of readings) {
      expect(result.reading).toContain("Heart with Mountain: An obstacle before the heart.");
    }
  });
});
