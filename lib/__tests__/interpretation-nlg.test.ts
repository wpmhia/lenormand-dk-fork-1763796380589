import { describe, expect, it } from "vitest";
import { CARD_CATALOG } from "@/lib/card-catalog";
import { buildDeterministicReading, getNativeHouseMeaning } from "@/lib/interpretation/nlg";
import {
  getCombinationInterpretation,
  getCombinationMeaning,
} from "@/lib/interpretation/knowledge/bank";
import { buildSpreadFacts } from "@/lib/interpretation/structured-facts";
import { SPREAD_DEFINITIONS } from "@/lib/spread-definitions";

const cardName = (id: number) => CARD_CATALOG.find((card) => card.id === id)!.name;
const GT_CARDS = [7, 8, 22, 17, 30, 35, 18, 25, 32, 20, 29, 27, 23, 34, 21, 24, 33, 12, 1, 4, 15, 3, 2, 26, 11, 10, 13, 9, 6, 16, 5, 14, 19, 31, 28, 36];
const PETIT_CARDS = [32, 30, 8, 15, 17, 29, 13, 35, 3];
const DETAILS_TITLE = "Explore all card combinations and houses";

describe("deterministic English NLG Reading", () => {
  it("writes a natural single-card Reading from the authored card knowledge", () => {
    const result = buildDeterministicReading({ spreadId: "single-card", cardIds: [16] });
    expect(result.reading).toContain("The **Stars** point upward.");
    expect(result.reading).toContain("Hope, goals, guidance and clarity belong to it.");
    expect(result.reading).toContain("direction is visible");
    expect(result.reading).not.toContain("Reading");
    expect(result.reading).not.toMatch(/^- /m);
    expect(result.sections).toHaveLength(1);
    expect(result.sections[0]!.title).toBe("");
    expect(result.wordCount).toBeGreaterThanOrEqual(20);
  });

  it("writes the Daily Card with the same authored single-card prose", () => {
    const result = buildDeterministicReading({ spreadId: "daily-card", cardIds: [16] });
    expect(result.reading).toBe(buildDeterministicReading({ spreadId: "single-card", cardIds: [16] }).reading);
    expect(result.reading).not.toContain("###");
  });

  it("interweaves a 3-card line into connected prose with every fuller adjacent interpretation", () => {
    const result = buildDeterministicReading({ spreadId: "sentence-3", cardIds: [24, 21, 33] });
    expect(result.reading).toContain("Read from left to right, the line opens with **Heart** and **Mountain**.");
    expect(result.reading).toContain("An obstacle before the heart. Feelings are blocked or delayed, and the emotional way forward is temporarily shut.");
    expect(result.reading).toContain("From **Mountain**, the movement passes to **Key**.");
    expect(result.reading).toContain("A way past the obstacle. A solution may exist for the obstacle, and an opening can appear in what seemed immovable.");
    expect(result.reading).not.toMatch(/^- /m);
    expect(result.reading).not.toMatch(/\*\*[^*]+\*\*:/);
    expect(result.reading).not.toContain("Overview");
    expect(result.reading).not.toContain("Sequence");
    expect(result.reading).not.toContain("→");
    expect(result.reading).not.toContain("with Mountain:");
    expect(result.sections).toHaveLength(1);
    expect(result.sections[0]!.title).toBe("");
  });

  it("keeps all four adjacent combinations in a 5-card line as one flowing Reading", () => {
    const result = buildDeterministicReading({ spreadId: "sentence-5", cardIds: [24, 21, 33, 16, 31] });
    expect(result.sections).toHaveLength(1);
    expect(result.sections[0]!.title).toBe("");
    expect(result.reading).toContain("Heart** and **Mountain**");
    expect(result.reading).toContain("Feelings are blocked or delayed");
    expect(result.reading).toContain("A solution may exist for the obstacle");
    expect(result.reading).toContain("A clear direction. Guidance and clarity may align, and the direction can show itself without guaranteeing an outcome.");
    expect(result.reading).toContain("Stars** and **Sun** bring the line to its close.");
    expect(result.reading).toContain("A vision realised. Hope and success meet, and the goal is reached in brightness.");
    expect(result.reading).not.toMatch(/^- /m);
    expect(result.reading).not.toContain("###");
  });

  it("opens the Petit Tableau with the central card and develops all rows, columns and diagonals", () => {
    const result = buildDeterministicReading({ spreadId: "comprehensive", cardIds: PETIT_CARDS });
    const facts = buildSpreadFacts("comprehensive", PETIT_CARDS);
    expect(result.reading.startsWith(`The **${cardName(facts.centre!.cardId)}**`)).toBe(true);
    expect(result.reading.indexOf("established relationships")).toBeLessThan(result.reading.indexOf("### Horizontal lines"));
    expect(result.sections.map((section) => section.title)).toEqual([
      "",
      "Horizontal lines",
      "Vertical lines",
      "Diagonals",
    ]);
    expect(result.reading.match(/^### Horizontal lines$/gm)).toHaveLength(1);
    expect(result.reading.match(/^### Vertical lines$/gm)).toHaveLength(1);
    expect(result.reading.match(/^### Diagonals$/gm)).toHaveLength(1);
    for (const label of ["top row", "middle row", "bottom row", "left column", "middle column", "right column", "diagonal from top left to bottom right", "diagonal from top right to bottom left"]) {
      expect(result.reading.toLowerCase()).toContain(label);
    }
    for (const group of facts.groups) {
      for (let index = 0; index < group.cardIds.length - 1; index += 1) {
        const a = group.cardIds[index]!;
        const b = group.cardIds[index + 1]!;
        expect(result.reading).toContain(getCombinationInterpretation(a, b));
      }
    }
    expect(result.reading).not.toMatch(/^- /m);
    expect(result.reading).not.toContain("house of");
    expect(result.reading).not.toContain("significator");
    expect(result.reading).not.toContain("→");
    expect(result.reading).not.toContain("meets **" + "with");
  });

  it("gives Grand Tableau a readable narrative with significators, neighbours and house placements", () => {
    const result = buildDeterministicReading({ spreadId: "grand-tableau", cardIds: GT_CARDS });
    const facts = buildSpreadFacts("grand-tableau", GT_CARDS);
    const [main, evidence] = result.reading.split(`\n\n### ${DETAILS_TITLE}\n\n`);
    expect(main).toBeTruthy();
    expect(evidence).toBeTruthy();
    expect(result.sections.map((section) => section.title)).toEqual(["", DETAILS_TITLE]);

    expect(main).toContain("The **Woman** is a female person in the situation.");
    expect(main).toContain("The **Man** is a male person in the situation.");
    expect(main).toContain("She stands at position 11, in the house of **Whip**.");
    expect(main).toContain("He stands at position 35, in the house of **Anchor**.");
    for (const pair of facts.pairs) {
      if (!facts.significators.some((sig) => pair.positionA === sig.position || pair.positionB === sig.position)) continue;
      expect(main).toContain(getCombinationInterpretation(pair.cardA, pair.cardB));
    }
    expect(main).toContain("In the house of **Woman** (House 29)");
    expect(main).toContain("The house of **Man** (House 28) holds **Bouquet**");
    expect(main).toContain("**Cross** rests in its own house, House 36.");
    expect(main).toContain("On the central axis");
    expect(main).not.toContain("**House 20**");

    for (let house = 1; house <= 36; house += 1) {
      expect(evidence).toContain(`**House ${house}**:`);
    }
    const houseFact = facts.houses.find((house) => house.house === 11)!;
    expect(evidence).toContain(getNativeHouseMeaning(houseFact.cardId, houseFact.house));
    for (const group of facts.groups) {
      expect(evidence).toContain(group.label.charAt(0).toUpperCase() + group.label.slice(1));
      for (let index = 0; index < group.cardIds.length - 1; index += 1) {
        const a = group.cardIds[index]!;
        const b = group.cardIds[index + 1]!;
        expect(evidence).toContain(getCombinationMeaning(a, b));
      }
    }
    expect(result.reading).not.toContain("Diagonal");
    expect(result.reading).not.toContain("→");
    expect(result.reading).not.toContain("with Whip:");
    expect(result.reading).not.toContain(";;");
  });

  it("deduplicates significator relationships and house references", () => {
    const result = buildDeterministicReading({ spreadId: "grand-tableau", cardIds: GT_CARDS });
    const [main, evidence] = result.reading.split(`\n\n### ${DETAILS_TITLE}\n\n`);
    expect(main!.match(/A woman and a winding path/g)).toHaveLength(1);
    expect(evidence!.match(/Conflict involving a woman/g)).toHaveLength(1);
    expect(result.reading).not.toContain("Woman at position 11");
  });

  it("uses the concise combination accessor only for detailed references", () => {
    expect(getCombinationMeaning(24, 21)).toBe("An obstacle before the heart");
    expect(getCombinationInterpretation(24, 21)).toBe(
      "An obstacle before the heart. Feelings are blocked or delayed, and the emotional way forward is temporarily shut.",
    );
    const line = buildDeterministicReading({ spreadId: "sentence-3", cardIds: [24, 21, 33] }).reading;
    expect(line).toContain(getCombinationInterpretation(24, 21));
    expect(line).not.toContain("Heart with Mountain:");
  });

  it("does not inject domain-specific pair notes as universal meanings", () => {
    const result = buildDeterministicReading({ spreadId: "sentence-3", cardIds: [11, 14, 33] });
    expect(result.reading).toContain("Friction with strategy. Conflict and self-interest sharpen each other, and the dispute has a tactical edge.");
    expect(result.reading).not.toContain("Conflict at work");
    expect(result.reading).not.toContain("employment matters");
  });

  it("keeps ambiguous combination wording instead of categorical outcomes", () => {
    const result = buildDeterministicReading({ spreadId: "sentence-3", cardIds: [8, 25, 33] });
    expect(result.reading).toContain("A bond at a pause. The agreement or promise may be closing, or it may be ready to be renewed rather than released.");
    expect(result.reading).not.toContain("A commitment ends");
    expect(result.reading).not.toContain("certain");
  });

  it("renders every supported spread with spread-aware sections and no duplicate headings", () => {
    const fixtures: Record<string, number[]> = {
      "single-card": [16],
      "daily-card": [16],
      "sentence-3": [24, 21, 33],
      "sentence-5": [24, 21, 33, 16, 31],
      comprehensive: PETIT_CARDS,
      "grand-tableau": [24, 21, ...Array.from({ length: 36 }, (_, i) => i + 1).filter((id) => id !== 24 && id !== 21)],
    };
    const expectedTitles: Record<string, string[]> = {
      "single-card": [""],
      "daily-card": [""],
      "sentence-3": [""],
      "sentence-5": [""],
      comprehensive: ["", "Horizontal lines", "Vertical lines", "Diagonals"],
      "grand-tableau": ["", DETAILS_TITLE],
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

  it("is fully deterministic for every supported spread", () => {
    const fixtures: Record<string, number[]> = {
      "single-card": [16],
      "daily-card": [24],
      "sentence-3": [24, 21, 33],
      "sentence-5": [24, 21, 33, 16, 31],
      comprehensive: PETIT_CARDS,
      "grand-tableau": GT_CARDS,
    };
    for (const [spreadId, cardIds] of Object.entries(fixtures)) {
      const first = buildDeterministicReading({ spreadId: spreadId as keyof typeof SPREAD_DEFINITIONS, cardIds });
      const second = buildDeterministicReading({ spreadId: spreadId as keyof typeof SPREAD_DEFINITIONS, cardIds });
      expect(second.reading).toBe(first.reading);
      expect(second.sections).toEqual(first.sections);
      expect(second.wordCount).toBe(first.wordCount);
    }
  });

  it("emits neither en nor em dashes in generated Reading content", () => {
    const fixtures: Record<string, number[]> = {
      "single-card": [16],
      "daily-card": [16],
      "sentence-3": [24, 21, 33],
      "sentence-5": [24, 21, 33, 16, 31],
      comprehensive: PETIT_CARDS,
      "grand-tableau": GT_CARDS,
    };
    for (const [spreadId, cardIds] of Object.entries(fixtures)) {
      const result = buildDeterministicReading({
        spreadId: spreadId as keyof typeof SPREAD_DEFINITIONS,
        cardIds,
      });
      expect(result.reading).not.toMatch(/[\u2013\u2014]/);
    }
  });
});
