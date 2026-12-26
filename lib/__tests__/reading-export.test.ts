import { describe, expect, it } from "vitest";
import {
  buildReadingMarkdown,
  buildReadingPlainText,
  readingFileName,
  type ReadingExportData,
} from "@/lib/reading-export";
import { buildReadingPdf } from "@/lib/pdf/reading-pdf";
import { buildDeterministicReading } from "@/lib/interpretation/nlg";

const DATA: ReadingExportData = {
  question: "Will communication improve?",
  spreadLabel: "3-Card Sentence",
  cards: [
    { id: 27, name: "Letter", position: 1 },
    { id: 24, name: "Heart", position: 2 },
    { id: 33, name: "Key", position: 3 },
  ],
  answer: "Yes, communication opens with warmth and a clear next step.",
  reading: "Letter opens the line, Heart brings warmth, and Key closes with an opening.",
};

describe("authoritative reading export, copy and PDF", () => {
  it("builds synchronized plain text and markdown from the same data", () => {
    const plain = buildReadingPlainText(DATA);
    expect(plain).toContain(`Question: ${DATA.question}`);
    expect(plain).toContain(DATA.answer);
    expect(plain).toContain(DATA.reading);
    expect(plain).toContain("1. Letter (#27)");
    expect(plain).not.toContain("Reading Details");

    const markdown = buildReadingMarkdown(DATA);
    expect(markdown).toContain("**Question:** Will communication improve?");
    expect(markdown).toContain("## Answer");
    expect(markdown).toContain("## Your Reading");
    expect(markdown).toContain(DATA.reading);
    expect(markdown).not.toContain("Reading Details");
  });

  it("changes the export when the current reading changes, keeping question, cards and interpretation together", () => {
    const updated = buildReadingPlainText({ ...DATA, answer: "A revised answer.", reading: "Revised reading." });
    expect(updated).toContain("A revised answer.");
    expect(updated).toContain("Revised reading.");
    expect(updated).not.toContain(DATA.answer);
    expect(updated).toContain(DATA.question);
    expect(updated).toContain("1. Letter (#27)");
  });

  it("creates a valid downloadable PDF containing the question, cards, answer and reading", () => {
    const bytes = buildReadingPdf(DATA);
    const text = new TextDecoder().decode(bytes);
    expect(text.startsWith("%PDF-1.4")).toBe(true);
    expect(text.trimEnd().endsWith("%%EOF")).toBe(true);
    expect(text).toContain("/Type /Catalog");
    expect(text).toContain("/Type /Pages");
    expect(text).toContain("/BaseFont /Helvetica");
    expect(text).toContain("Will communication improve?");
    expect(text).toContain("Letter");
    expect(text).toContain("Heart");
    expect(text).toContain("Key");
    expect(text).toContain("Yes, communication opens with warmth");
    expect(text).toContain("Letter opens the line");
    expect(text).not.toContain("Reading Details");
  });

  it("removes markdown syntax and redundant Reading headings from plain text and PDF exports", () => {
    const structured = {
      ...DATA,
      reading: "Reading\n\n### Horizontal lines\n\n#### Top row\n\n- **Letter with Heart**: A written message of affection.\n- **Heart with Key**: A heartfelt answer.\n\n### Houses\n\n- **House 1**: Rider in its own house: News, messages, arrival, movement.",
    };
    const plain = buildReadingPlainText(structured);
    expect(plain.match(/^Your Reading$/gm)).toHaveLength(1);
    expect(plain).not.toContain("Reading\n\nReading");
    expect(plain).not.toContain("**");
    expect(plain).not.toMatch(/^#{1,6}\s/m);
    expect(plain).not.toMatch(/^- /m);
    expect(plain).toContain("Horizontal lines");
    expect(plain).toContain("Top row");
    expect(plain).toContain("Letter with Heart: A written message of affection.");
    expect(plain).toContain("House 1: Rider in its own house");

    const markdown = buildReadingMarkdown(structured);
    expect(markdown.match(/^#{1,2} Your Reading$/gm)).toHaveLength(1);
    expect(markdown).not.toMatch(/^## Your Reading\n\nReading/m);
    expect(markdown.match(/^#{1,2} Reading$/gm)).toBeNull();

    const pdf = new TextDecoder().decode(buildReadingPdf(structured));
    expect(pdf).not.toMatch(/\*\*|###/);
    expect(pdf).not.toContain("Reading\n\nReading");
    expect(pdf).toContain("Horizontal lines");
    expect(pdf).toContain("Letter with Heart: A written message of affection.");
  });

  it("exports generated narrative readings without markdown while keeping all evidence accessible", () => {
    const gtCards = [7, 8, 22, 17, 30, 35, 18, 25, 32, 20, 29, 27, 23, 34, 21, 24, 33, 12, 1, 4, 15, 3, 2, 26, 11, 10, 13, 9, 6, 16, 5, 14, 19, 31, 28, 36];
    const generated = buildDeterministicReading({ spreadId: "grand-tableau", cardIds: gtCards });
    const narrative: ReadingExportData = {
      ...DATA,
      spreadLabel: "Grand Tableau",
      cards: gtCards.map((id, index) => ({ id, name: `Card ${id}`, position: index + 1 })),
      reading: generated.reading,
    };
    const plain = buildReadingPlainText(narrative);
    expect(plain).toContain("Explore all card combinations and houses");
    expect(plain).toContain("House 36: Cross in its own house");
    expect(plain).toContain("The Woman is a female person");
    expect(plain).not.toContain("**");
    expect(plain).not.toMatch(/^#{1,6}\s/m);
    expect(plain).not.toMatch(/^- /m);
    expect(plain.match(/^Explore all card combinations and houses$/gm)).toHaveLength(1);
    expect(plain.match(/^Your Reading$/gm)).toHaveLength(1);

    const pdf = new TextDecoder().decode(buildReadingPdf(narrative));
    expect(pdf).toContain("Explore all card combinations and houses");
    expect(pdf).toContain("The Woman is a female person");
    expect(pdf).not.toContain("**");
    expect(pdf).not.toContain("###");
    expect(pdf).not.toContain("Reading\n\nReading");
  });

  it("handles a long Grand Tableau export across pages without throwing", () => {
    const long = {
      ...DATA,
      spreadLabel: "Grand Tableau",
      cards: Array.from({ length: 36 }, (_, index) => ({ id: index + 1, name: `Card ${index + 1}`, position: index + 1 })),
      reading: Array.from({ length: 80 }, (_, i) => `Paragraph ${i + 1}: the spread is read by its rows and columns.`).join("\n\n"),
    };
    const text = new TextDecoder().decode(buildReadingPdf(long));
    expect(text).toMatch(/\/Count [2-9]\d*/);
    expect(text).toContain("%%EOF");
    expect(readingFileName("Grand Tableau", new Date("2026-12-16T00:00:00Z"))).toBe("lenormand-grand-tableau-2026-12-16.pdf");
  });
});
