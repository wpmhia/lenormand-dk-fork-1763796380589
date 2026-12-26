import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const root = resolve(__dirname, "../..");
const read = (path: string) => readFileSync(resolve(root, path), "utf8");

describe("Learn visual and accessibility guardrails", () => {
  it("keeps the landing hero compact, responsive and immediately followed by modules", () => {
    const landing = read("app/learn/page.tsx");
    expect(landing).toContain("<picture");
    expect(landing).toContain("aspect-[16/9]");
    expect(landing).toContain("COURSE_MODULES");
    expect(landing).toContain("aria-live=\"polite\"");
    expect(landing).toMatch(/grid-cols-\[minmax\(0,1\.05fr\)_minmax\(0,0\.95fr\)\]/);
    expect(landing).not.toContain("text-white");
    expect(landing).not.toMatch(/\b(?:bg|text|border)-(?:amber|green|blue|purple|violet)-\d{2,3}\b/);
  });

  it("presents practice spreads with accessible card artwork at 2:3 proportions", () => {
    const practice = read("app/learn/practice/page.tsx");
    expect(practice).toContain("CardArtworkButton");
    expect(practice).toContain("aspect-[2/3]");
    expect(practice).toContain("grid-cols-9");
    expect(practice).toContain("aria-label=\"Choose practice exercise\"");
    expect(practice).toContain("aria-pressed={currentExercise === index}");
    expect(practice).toContain("aria-expanded={showInterpretation}");
    expect(practice).toContain("Your interpretation (optional)");
    expect(practice).toContain("Contextual reference notes");
  });

  it("keeps flashcard shortcuts from hijacking focused controls", () => {
    const flashcards = read("app/learn/flashcards/page.tsx");
    expect(flashcards).toContain("target?.closest(");
    expect(flashcards).toContain('[role="button"]');
    expect(flashcards).toContain("event.metaKey || event.ctrlKey || event.altKey");
    expect(flashcards).toContain("aria-pressed={mode === item.id}");
    expect(flashcards).toContain("Reviewed");
    expect(flashcards).toContain("Mastered");
    expect(flashcards).toContain("Difficult");
  });

  it("provides an accessible unordered reference explorer", () => {
    const explorer = read("app/learn/combinations/page.tsx");
    expect(explorer).toContain('htmlFor="combination-first"');
    expect(explorer).toContain('htmlFor="combination-second"');
    expect(explorer).toContain('htmlFor="combination-context"');
    expect(explorer).toContain("Unordered pair reference note");
    expect(explorer).toContain("original-contextual pair note");
    expect(explorer).toMatch(/no AI request is made/i);
    expect(explorer).not.toMatch(/reverse order|same native engine/i);
  });

  it("keeps the desktop and mobile module grids free of fixed overflow widths", () => {
    const landing = read("app/learn/page.tsx");
    expect(landing).not.toMatch(/w-\[(?:6|7|8|9)\d{2}px\]/);
    const explorer = read("app/learn/combinations/page.tsx");
    expect(explorer).toContain("min-w-0");
    expect(explorer).toContain("sm:grid-cols-2");
  });
});
