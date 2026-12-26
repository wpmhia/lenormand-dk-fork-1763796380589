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

function explanation(cardA: number, cardB: number): string {
  const full = getCombinationInterpretation(cardA, cardB);
  const text = (full.match(/^[^.]+\.\s*(.*)$/)?.[1] ?? full).trim();
  return text.replace(/\bis the (?:situation|matter) at hand\b/gi, "is what is at stake");
}

describe("deterministic English NLG Reading", () => {
  it("writes a natural single-card Reading from the authored card knowledge", () => {
    const result = buildDeterministicReading({ spreadId: "single-card", cardIds: [16] });
    expect(result.reading).toContain("The Stars point upward.");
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

  it("writes a 3-card line as concise prose without repeated title fragments or filler transitions", () => {
    const result = buildDeterministicReading({ spreadId: "sentence-3", cardIds: [24, 21, 33] });
    expect(result.reading).toBe(
      "With Heart and Mountain, feelings are blocked or delayed, and the emotional way forward is temporarily shut. Mountain and Key suggest that a solution may exist for the obstacle, and an opening can appear in what seemed immovable.",
    );
    expect(result.reading).not.toContain("**");
    expect(result.reading).not.toContain("An obstacle before the heart.");
    expect(result.reading).not.toContain("A way past the obstacle.");
    expect(result.reading).not.toContain("Read from left to right");
    expect(result.reading).not.toContain("the line opens");
    expect(result.reading).not.toContain("From **Mountain**");
    expect(result.reading).not.toMatch(/^- /m);
    expect(result.reading).not.toMatch(/\*\*[^*]+\*\*:/);
    expect(result.reading).not.toContain("Overview");
    expect(result.reading).not.toContain("Sequence");
    expect(result.sections).toHaveLength(1);
    expect(result.sections[0]!.title).toBe("");
    expect(result.sections[0]!.paragraphs).toHaveLength(1);
    expect(result.wordCount).toBeLessThan(80);
  });

  it("uses two short paragraphs for a 5-card line while preserving every adjacent explanation", () => {
    const result = buildDeterministicReading({ spreadId: "sentence-5", cardIds: [24, 21, 33, 16, 31] });
    expect(result.sections).toHaveLength(1);
    expect(result.sections[0]!.paragraphs).toHaveLength(2);
    for (const paragraph of result.sections[0]!.paragraphs) {
      expect(paragraph.split(/\s+/).length).toBeLessThan(75);
    }
    for (const [a, b] of [[24, 21], [21, 33], [33, 16], [16, 31]] as const) {
      expect(result.reading.toLowerCase()).toContain(explanation(a, b).toLowerCase());
    }
    expect(result.reading).not.toContain("A clear direction.");
    expect(result.reading).not.toContain("bring the line to its close");
    expect(result.reading).not.toContain("Further along");
    expect(result.reading).not.toMatch(/^- /m);
    expect(result.reading).not.toContain("###");
  });

  it("opens the Petit Tableau with the central card and develops short row, column and diagonal paragraphs", () => {
    const result = buildDeterministicReading({ spreadId: "comprehensive", cardIds: PETIT_CARDS });
    const facts = buildSpreadFacts("comprehensive", PETIT_CARDS);
    expect(result.reading.startsWith(`The ${cardName(facts.centre!.cardId)}`)).toBe(true);
    expect(result.reading).not.toContain("**");
    expect(result.reading).not.toContain("established relationships");
    expect(result.sections.map((section) => section.title)).toEqual(["", "Horizontal lines", "Vertical lines", "Diagonals"]);
    expect(result.sections[1]!.paragraphs).toHaveLength(3);
    expect(result.sections[2]!.paragraphs).toHaveLength(3);
    expect(result.sections[3]!.paragraphs).toHaveLength(2);
    for (const section of result.sections) {
      for (const paragraph of section.paragraphs) {
        expect(paragraph.split(/\s+/).length).toBeLessThan(80);
      }
    }
    for (const label of ["Top row.", "Middle row.", "Bottom row.", "Left column.", "Middle column.", "Right column.", "Diagonal from top left to bottom right.", "Diagonal from top right to bottom left."]) {
      expect(result.reading).toContain(label);
    }
    for (const group of facts.groups) {
      for (let index = 0; index < group.cardIds.length - 1; index += 1) {
        const a = group.cardIds[index]!;
        const b = group.cardIds[index + 1]!;
        expect(result.reading.toLowerCase()).toContain(explanation(a, b).toLowerCase());
      }
    }
    expect(result.reading).not.toContain("Resources flow.");
    expect(result.reading).not.toContain("another note forms");
    expect(result.reading).not.toContain("open the arrangement");
    expect(result.reading).not.toContain("fall into line");
    expect(result.reading).not.toMatch(/^- /m);
    expect(result.reading).not.toContain("house of");
    expect(result.reading).not.toContain("significator");
    expect(result.reading).not.toContain("→");
  });

  it("gives Grand Tableau a concise narrative across significators, corners, centre axis and houses", () => {
    const result = buildDeterministicReading({ spreadId: "grand-tableau", cardIds: GT_CARDS });
    const facts = buildSpreadFacts("grand-tableau", GT_CARDS);
    const [main, evidence] = result.reading.split(`\n\n### ${DETAILS_TITLE}\n\n`);
    expect(main).toBeTruthy();
    expect(evidence).toBeTruthy();
    expect(result.sections.map((section) => section.title)).toEqual(["", DETAILS_TITLE]);
    for (const paragraph of result.sections[0]!.paragraphs) {
      expect(paragraph.split(/\s+/).length).toBeLessThan(110);
    }

    expect(main).not.toContain("**");
    expect(main).toContain("The Woman is a female person in the situation, her identity dependent on the question.");
    expect(main).toContain("The Man is a male person in the situation, his identity dependent on the question.");
    expect(main).toContain("She falls in the house of Whip.");
    expect(main).toContain("He falls in the house of Anchor.");
    for (const pair of facts.pairs) {
      if (!facts.significators.some((sig) => pair.positionA === sig.position || pair.positionB === sig.position)) continue;
      expect(main!.toLowerCase()).toContain(explanation(pair.cardA, pair.cardB).toLowerCase());
    }
    const centralPair = facts.centreAxis;
    expect(main!.toLowerCase()).toContain(explanation(centralPair[0]!.cardId, centralPair[1]!.cardId).toLowerCase());
    expect(main).toContain("At the outer corners, the Snake winds, the Moon recognises");
    expect(main).toContain("Cross rests in its own house, House 36.");
    expect(main).not.toContain("A woman and a winding path.");
    expect(main).not.toContain("Conflict involving a man.");
    expect(main).not.toContain("closest");
    expect(main).not.toContain("Beside ");
    expect(main).not.toContain("on the grid");
    expect(main).not.toContain("House 20");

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
    expect(result.reading).not.toContain(";;");
  });

  it("does not repeat interpretations within the Grand Tableau narrative", () => {
    const result = buildDeterministicReading({ spreadId: "grand-tableau", cardIds: GT_CARDS });
    const [main, evidence] = result.reading.split(`\n\n### ${DETAILS_TITLE}\n\n`);
    expect(main!.match(/her part in the situation is indirect/gi)).toHaveLength(1);
    expect(evidence!.match(/Conflict involving a woman/g)).toHaveLength(1);
    expect(result.reading).not.toContain("Woman at position 11");
  });

  it("uses concise titles only for detailed evidence and fuller explanations for prose", () => {
    expect(getCombinationMeaning(24, 21)).toBe("An obstacle before the heart");
    expect(getCombinationInterpretation(24, 21)).toContain("Feelings are blocked or delayed");
    const line = buildDeterministicReading({ spreadId: "sentence-3", cardIds: [24, 21, 33] }).reading;
    expect(line.toLowerCase()).toContain(explanation(24, 21).toLowerCase());
    expect(line).not.toContain("An obstacle before the heart.");
    const gt = buildDeterministicReading({ spreadId: "grand-tableau", cardIds: GT_CARDS }).reading;
    expect(gt).toContain("**Snake** and **Coffin**: A winding path to an ending.");
  });

  it("does not inject domain-specific pair notes as universal meanings", () => {
    const result = buildDeterministicReading({ spreadId: "sentence-3", cardIds: [11, 14, 33] });
    expect(result.reading).toMatch(/Conflict and self-interest sharpen each other, and the dispute has a tactical edge\./i);
    expect(result.reading).not.toContain("Friction with strategy.");
    expect(result.reading).not.toContain("Conflict at work");
    expect(result.reading).not.toContain("employment matters");
  });

  it("removes repeated situation-at-hand phrasing from generated prose", () => {
    const womanGarden = buildDeterministicReading({ spreadId: "sentence-3", cardIds: [29, 20, 1] }).reading;
    const foxMan = buildDeterministicReading({ spreadId: "sentence-3", cardIds: [14, 28, 1] }).reading;
    expect(womanGarden).toContain("her social presence is what is at stake");
    expect(womanGarden).not.toContain("situation at hand");
    expect(foxMan).toContain("his effort or caution is what is at stake");
    expect(foxMan).not.toContain("matter at hand");
  });

  it("keeps ambiguous combination wording instead of categorical outcomes", () => {
    const result = buildDeterministicReading({ spreadId: "sentence-3", cardIds: [8, 25, 33] });
    expect(result.reading).toMatch(/the agreement or promise may be closing, or it may be ready to be renewed rather than released\./i);
    expect(result.reading).not.toContain("A bond at a pause.");
    expect(result.reading).not.toContain("A commitment ends");
    expect(result.reading).not.toContain("certain");
  });

  it("renders every supported spread with spread-aware sections, short paragraphs and no duplicate headings", () => {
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
      for (const phrase of ["Read from left to right", "the line opens", "another note forms", "lies closest", "established relationships", "open the arrangement"]) {
        if (id !== "grand-tableau") expect(result.reading).not.toContain(phrase);
      }
      for (const section of result.sections) {
        if (!section.title || id === "grand-tableau") continue;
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
