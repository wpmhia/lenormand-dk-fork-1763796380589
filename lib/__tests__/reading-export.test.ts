import { describe, expect, it } from "vitest";
import {
  buildReadingMarkdown,
  buildReadingPlainText,
  readingFileName,
  type ReadingExportData,
} from "@/lib/reading-export";
import { buildReadingPdf } from "@/lib/pdf/reading-pdf";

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
  technical: ["Spread: sentence-3 (3 cards)"],
};

describe("authoritative reading export, copy and PDF", () => {
  it("builds synchronized plain text and markdown from the same data", () => {
    const plain = buildReadingPlainText(DATA);
    expect(plain).toContain(`Question: ${DATA.question}`);
    expect(plain).toContain(DATA.answer);
    expect(plain).toContain(DATA.reading);
    expect(plain).toContain("1. Letter (#27)");
    expect(plain).not.toContain("Reading Details");

    const detailed = buildReadingPlainText(DATA, { includeDetails: true });
    expect(detailed).toContain("Reading Details");
    expect(detailed).toContain("Spread: sentence-3 (3 cards)");

    const markdown = buildReadingMarkdown(DATA, { includeDetails: true });
    expect(markdown).toContain("**Question:** Will communication improve?");
    expect(markdown).toContain("## Answer");
    expect(markdown).toContain("## Your Reading");
    expect(markdown).toContain(DATA.reading);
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
