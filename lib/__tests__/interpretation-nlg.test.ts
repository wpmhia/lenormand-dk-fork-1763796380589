import { describe, expect, it } from "vitest";
import { CARD_CATALOG } from "@/lib/card-catalog";
import { buildDeterministicReading } from "@/lib/interpretation/nlg";

const cardName = (id: number) => CARD_CATALOG.find((card) => card.id === id)!.name;
const GT_CARDS = [7, 8, 22, 17, 30, 35, 18, 25, 32, 20, 29, 27, 23, 34, 21, 24, 33, 12, 1, 4, 15, 3, 2, 26, 11, 10, 13, 9, 6, 16, 5, 14, 19, 31, 28, 36];

describe("deterministic English NLG Reading", () => {
  it("generates a concise single-card Reading without any answer wording", () => {
    const result = buildDeterministicReading({ spreadId: "single-card", cardIds: [16] });
    expect(result.reading).toContain("Stars");
    expect(result.reading).toContain("Overview");
    expect(result.reading).not.toMatch(/^Answer:/m);
    expect(result.wordCount).toBeGreaterThanOrEqual(12);
  });

  it("explains a 3-card line as a readable relationship between card cores", () => {
    const result = buildDeterministicReading({ spreadId: "sentence-3", cardIds: [24, 21, 33] });
    expect(result.reading).toContain("Heart opens the line with love, affection and emotional matters");
    expect(result.reading).toContain("Mountain's obstacle, delay and difficulty at the centre");
    expect(result.reading).toContain("Key's solution, access and answer");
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
    expect(result.reading).toContain("Row 1");
    expect(result.reading).toContain("Column 1");
    expect(result.reading).toContain("Diagonal 1");
    expect(result.reading).toContain("Diagonal 2");
    expect(result.reading).not.toContain("meets");
    expect(result.reading).not.toContain("→");
    expect(result.reading).not.toContain("(positions");
  });

  it("covers all 36 cards, rows, columns, significators and houses for Grand Tableau", () => {
    const result = buildDeterministicReading({ spreadId: "grand-tableau", cardIds: GT_CARDS });
    for (const id of Array.from({ length: 36 }, (_, i) => i + 1)) {
      expect(result.reading).toContain(cardName(id));
    }
    expect(result.reading).toContain("Woman is at position 11, in the house of Whip");
    expect(result.reading).toContain("Man is at position 35, in the house of Anchor");
    expect(result.reading).toContain("Cross in its own house of burdens and duty");
    expect(result.reading).toContain("Key in the house of Stork (change and movement)");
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
});
