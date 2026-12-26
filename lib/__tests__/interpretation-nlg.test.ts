import { describe, expect, it } from "vitest";
import { CARD_CATALOG } from "@/lib/card-catalog";
import { buildDeterministicReading } from "@/lib/interpretation/nlg";
import { SPREAD_DEFINITIONS } from "@/lib/spread-definitions";

const cardName = (id: number) => CARD_CATALOG.find((card) => card.id === id)!.name;
const GT_CARDS = [7, 8, 22, 17, 30, 35, 18, 25, 32, 20, 29, 27, 23, 34, 21, 24, 33, 12, 1, 4, 15, 3, 2, 26, 11, 10, 13, 9, 6, 16, 5, 14, 19, 31, 28, 36];

describe("deterministic English NLG Reading", () => {
  it("generates a natural single-card Reading without a redundant Reading heading", () => {
    const result = buildDeterministicReading({ spreadId: "single-card", cardIds: [16] });
    expect(result.reading).toBe("**Stars** brings hope, goals, guidance, inspiration, clarity.");
    expect(result.reading).not.toContain("Reading");
    expect(result.reading).not.toContain("The single card");
    expect(result.reading).not.toMatch(/^Answer:/m);
    expect(result.sections).toEqual([
      expect.objectContaining({ id: "reading", title: "", paragraphs: [expect.stringContaining("Stars")] }),
    ]);
    expect(result.wordCount).toBeGreaterThanOrEqual(7);
  });

  it("reads the Daily Card with the same natural single-card form", () => {
    const result = buildDeterministicReading({ spreadId: "daily-card", cardIds: [16] });
    expect(result.reading).toBe("**Stars** brings hope, goals, guidance, inspiration, clarity.");
    expect(result.reading).not.toContain("###");
  });

  it("explains a 3-card line through compact adjacent combinations without a heading", () => {
    const result = buildDeterministicReading({ spreadId: "sentence-3", cardIds: [24, 21, 33] });
    expect(result.reading).toBe(
      [
        "- **Heart with Mountain**: An obstacle before the heart.",
        "- **Mountain with Key**: A way past the obstacle.",
      ].join("\n"),
    );
    expect(result.reading).not.toContain("###");
    expect(result.reading).not.toContain("Reading");
    expect(result.reading).not.toContain("Overview");
    expect(result.reading).not.toContain("Sequence");
    expect(result.reading).not.toContain("meets");
    expect(result.reading).not.toContain("→");
    expect(result.reading).not.toContain("position");
    expect(result.reading).not.toContain("The Heart loves");
    expect(result.reading).not.toContain("; ");
  });

  it("covers every adjacent combination in a 5-card line without a heading", () => {
    const result = buildDeterministicReading({ spreadId: "sentence-5", cardIds: [24, 21, 33, 16, 31] });
    expect(result.sections).toHaveLength(1);
    expect(result.sections[0]!.title).toBe("");
    expect(result.reading).toContain("- **Heart with Mountain**: An obstacle before the heart.");
    expect(result.reading).toContain("- **Mountain with Key**: A way past the obstacle.");
    expect(result.reading).toContain("- **Key with Stars**: A clear direction.");
    expect(result.reading).toContain("- **Stars with Sun**: A vision realised.");
    expect(result.reading.match(/^- \*\*/gm)).toHaveLength(4);
    expect(result.reading).not.toContain("###");
  });

  it("covers rows, columns and diagonals for the Petit Tableau", () => {
    const cards = [6, 34, 30, 35, 16, 8, 21, 32, 11];
    const result = buildDeterministicReading({ spreadId: "comprehensive", cardIds: cards });
    for (const card of cards) expect(result.reading).toContain(cardName(card));
    expect(result.sections.map((section) => section.title)).toEqual([
      "Horizontal lines",
      "Vertical lines",
      "Diagonals",
    ]);
    expect(result.reading.match(/^### Horizontal lines$/gm)).toHaveLength(1);
    expect(result.reading.match(/^### Vertical lines$/gm)).toHaveLength(1);
    expect(result.reading.match(/^### Diagonals$/gm)).toHaveLength(1);
    expect(result.reading).toContain("#### Top row");
    expect(result.reading).toContain("#### Middle row");
    expect(result.reading).toContain("#### Bottom row");
    expect(result.reading).toContain("#### Left column");
    expect(result.reading).toContain("#### Middle column");
    expect(result.reading).toContain("#### Right column");
    expect(result.reading).toContain("#### Diagonal from top left to bottom right");
    expect(result.reading).toContain("#### Diagonal from top right to bottom left");
    expect(result.reading).not.toContain("meets");
    expect(result.reading).not.toContain("→");
    expect(result.reading).not.toContain("(positions");
    expect(result.reading).not.toContain("; ");
    expect(result.reading).not.toMatch(/^Reading$/m);
  });

  it("covers all 36 cards, rows, columns, significators and houses for Grand Tableau", () => {
    const result = buildDeterministicReading({ spreadId: "grand-tableau", cardIds: GT_CARDS });
    for (const id of Array.from({ length: 36 }, (_, i) => i + 1)) {
      expect(result.reading).toContain(cardName(id));
    }
    expect(result.sections.map((section) => section.title)).toEqual([
      "Horizontal lines",
      "Vertical lines",
      "Houses",
    ]);
    expect(result.reading).toContain("**House 11**: Woman (significator) in the house of Whip: Conflict involving a woman.");
    expect(result.reading).toContain("**House 35**: Man (significator) in the house of Anchor: A man seeking stability.");
    expect(result.reading).toContain("**House 36**: Cross in its own house:");
    expect(result.reading).toContain("**House 17**: Key in the house of Stork: A change that solves.");
    for (let house = 1; house <= 36; house += 1) {
      expect(result.reading).toContain(`**House ${house}**:`);
    }
    expect(result.reading).toMatch(/^#### Row 1$/m);
    expect(result.reading).toMatch(/^#### Row 4$/m);
    expect(result.reading).toMatch(/^#### Column 1$/m);
    expect(result.reading).toMatch(/^#### Column 9$/m);
    expect(result.reading).not.toContain("Diagonal");
    expect(result.reading).not.toContain("Conflict at work");
    expect(result.reading).not.toContain("The Heart loves");
    expect(result.reading).not.toContain("meets");
    expect(result.reading).not.toContain("→");
    expect(result.reading).not.toContain("Sequence");
    expect(result.reading).not.toContain("; ");
    expect(result.reading).not.toMatch(/^Answer:/m);
    expect(result.reading).not.toMatch(/^Reading$/m);
  });

  it("reads the regression Petit Tableau through compact pair interactions", () => {
    const result = buildDeterministicReading({
      spreadId: "comprehensive",
      cardIds: [32, 30, 8, 15, 17, 29, 13, 35, 3],
    });
    for (const card of [32, 30, 8, 15, 17, 29, 13, 35, 3]) {
      expect(result.reading).toContain(cardName(card));
    }
    expect(result.reading).toContain("#### Top row\n\n- **Moon with Lily**: Peace felt deeply.\n- **Lily with Coffin**: Peace after an ending.");
    expect(result.reading).toContain("#### Middle column\n\n- **Lily with Stork**: A change that brings peace.\n- **Stork with Anchor**: A change anchored.");
    expect(result.reading).toContain("#### Diagonal from top left to bottom right\n\n- **Moon with Stork**: A change felt deeply.\n- **Stork with Ship**: A journey that becomes a move.");
    expect(result.reading).not.toContain("house of");
    expect(result.reading).not.toContain("significator");
    expect(result.reading).not.toContain("runs from");
    expect(result.reading).not.toContain("through");
    expect(result.reading).not.toContain("→");
    expect(result.reading).not.toContain("meets");
  });

  it("does not inject domain-specific pair notes as universal meanings", () => {
    const result = buildDeterministicReading({ spreadId: "sentence-3", cardIds: [11, 14, 33] });
    expect(result.reading).toContain("**Whip with Fox**: Friction with strategy");
    expect(result.reading).not.toContain("Conflict at work");
    expect(result.reading).not.toContain("employment matters");
  });

  it("keeps ambiguous combination wording instead of categorical outcomes", () => {
    const result = buildDeterministicReading({ spreadId: "sentence-3", cardIds: [8, 25, 33] });
    expect(result.reading).toContain("**Coffin with Ring**: A bond at a pause");
    expect(result.reading).not.toContain("A commitment ends");
    expect(result.reading).not.toContain("certain");
  });

  it("deduplicates significator-house relationships", () => {
    const result = buildDeterministicReading({ spreadId: "grand-tableau", cardIds: GT_CARDS });
    expect(result.reading.match(/Conflict involving a woman/g)).toHaveLength(1);
    expect(result.reading.match(/in the house of Whip/g)).toHaveLength(1);
    expect(result.reading).not.toContain("Woman at position 11");
  });

  it("renders every supported spread with spread-aware sections and no duplicate headings", () => {
    const fixtures: Record<string, number[]> = {
      "single-card": [16],
      "daily-card": [16],
      "sentence-3": [24, 21, 33],
      "sentence-5": [24, 21, 33, 16, 31],
      comprehensive: [24, 21, 6, 34, 30, 35, 16, 8, 11],
      "grand-tableau": [24, 21, ...Array.from({ length: 36 }, (_, i) => i + 1).filter((id) => id !== 24 && id !== 21)],
    };
    const expectedTitles: Record<string, string[]> = {
      "single-card": [""],
      "daily-card": [""],
      "sentence-3": [""],
      "sentence-5": [""],
      comprehensive: ["Horizontal lines", "Vertical lines", "Diagonals"],
      "grand-tableau": ["Horizontal lines", "Vertical lines", "Houses"],
    };
    for (const id of Object.keys(SPREAD_DEFINITIONS)) {
      const result = buildDeterministicReading({ spreadId: id as keyof typeof SPREAD_DEFINITIONS, cardIds: fixtures[id]! });
      expect(result.sections.map((section) => section.title)).toEqual(expectedTitles[id]);
      expect(result.reading.trimStart().startsWith("Reading")).toBe(false);
      expect(result.reading).not.toMatch(/^#{1,6}\s+Reading\s*$/m);
      for (const section of result.sections) {
        if (!section.title) continue;
        expect(result.reading.match(new RegExp(`^### ${section.title}$`, "gm"))).toHaveLength(1);
      }
    }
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
      expect(result.reading).toContain("**Heart with Mountain**: An obstacle before the heart.");
    }
  });

  it("emits neither en nor em dashes in generated Reading content", () => {
    const fixtures: Record<string, number[]> = {
      "single-card": [16],
      "daily-card": [16],
      "sentence-3": [24, 21, 33],
      "sentence-5": [24, 21, 33, 16, 31],
      comprehensive: [24, 21, 6, 34, 30, 35, 16, 8, 11],
      "grand-tableau": [24, 21, ...Array.from({ length: 36 }, (_, i) => i + 1).filter((id) => id !== 24 && id !== 21)],
    };
    for (const [spreadId, cardIds] of Object.entries(fixtures)) {
      const result = buildDeterministicReading({
        spreadId: spreadId as keyof typeof SPREAD_DEFINITIONS,
        cardIds,
      });
      expect(result.reading).not.toMatch(/[\u2013\u2014]/);
    }
  });

  it("uses the reviewed natural-English combination wording", () => {
    expect(buildDeterministicReading({ spreadId: "sentence-3", cardIds: [30, 35, 16] }).reading)
      .toContain("**Lily with Anchor**: Lasting peace and stability");
    expect(buildDeterministicReading({ spreadId: "sentence-3", cardIds: [13, 36, 16] }).reading)
      .toContain("**Child with Cross**: A burden associated with a new beginning");
    expect(buildDeterministicReading({ spreadId: "sentence-3", cardIds: [4, 29, 16] }).reading)
      .toContain("**House with Woman**: A woman connected to home or security");
    expect(buildDeterministicReading({ spreadId: "sentence-3", cardIds: [14, 34, 16] }).reading)
      .toContain("**Fox with Fish**: Material gains through focused effort");
  });
});
