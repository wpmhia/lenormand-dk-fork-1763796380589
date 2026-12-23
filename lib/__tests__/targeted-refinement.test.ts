import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  QUESTION_UNDERSTANDING_SYSTEM_PROMPT,
  parseQuestionUnderstandingText,
} from "@/lib/interpretation/question-understanding";
import { extractNamedEntities } from "@/lib/interpretation/entities";
import { RESULTS_NARRATIVE_SYSTEM_PROMPT } from "@/lib/interpretation/results-narrative";

const root = resolve(__dirname, "../..");
const read = (path: string) => readFileSync(resolve(root, path), "utf8");

const DUTCH = "Wordt Mahican nog romantisch nu hier in Nederland?";
const ENGLISH = "Will Mahican become romantic again now that we are here in the Netherlands?";

describe("targeted semantic refinement", () => {
  it("keeps the provider prompt language-independent without name-recognition or regression examples", () => {
    expect(QUESTION_UNDERSTANDING_SYSTEM_PROMPT).not.toContain(DUTCH);
    expect(QUESTION_UNDERSTANDING_SYSTEM_PROMPT).not.toContain(ENGLISH);
    expect(QUESTION_UNDERSTANDING_SYSTEM_PROMPT).not.toMatch(/known-name dictionary|unfamiliar|regression example|grammar/i);
    expect(QUESTION_UNDERSTANDING_SYSTEM_PROMPT).toMatch(/Translate the question into natural English, preserving its meaning, tense and intent/i);
    expect(QUESTION_UNDERSTANDING_SYSTEM_PROMPT).toMatch(/question:/);
    expect(QUESTION_UNDERSTANDING_SYSTEM_PROMPT).toMatch(/subject:/);
    expect(QUESTION_UNDERSTANDING_SYSTEM_PROMPT).toMatch(/intent:/);
    expect(QUESTION_UNDERSTANDING_SYSTEM_PROMPT).not.toMatch(/JSON|semanticRoles|proposition|alternatives/i);
  });

  it("recognises the unfamiliar name Mahican in local grammatical extraction", () => {
    const entities = extractNamedEntities(ENGLISH);
    expect(entities).toContainEqual({ text: "Mahican", type: "person" });
    expect(entities.find((entity) => entity.text === "Netherlands")?.type).toBe("place");
  });

  it("accepts a plain-text normalized question without metadata validation", () => {
    expect(parseQuestionUnderstandingText(`  "${ENGLISH}"  `)).toBe(ENGLISH);
    expect(parseQuestionUnderstandingText("   ")).toBeNull();
  });

  it("instructs the rewrite editor to preserve names and meaning in plain text", () => {
    expect(RESULTS_NARRATIVE_SYSTEM_PROMPT).toMatch(/natural, concise language/i);
    expect(RESULTS_NARRATIVE_SYSTEM_PROMPT).toMatch(/Preserve its meaning and certainty/i);
    expect(RESULTS_NARRATIVE_SYSTEM_PROMPT).toMatch(/Remove jargon and repetition/i);
    expect(RESULTS_NARRATIVE_SYSTEM_PROMPT).toMatch(/Return only the answer/i);
  });
});

describe("mobile results presentation refinement", () => {
  it("removes the duplicate answer avatar while retaining the Your reading portrait", () => {
    const answer = read("components/AnswerSection.tsx");
    expect(answer).not.toContain("<ReaderAvatar");
    expect(answer).not.toContain("reader-avatar");
    expect(answer).toContain("<h2");
    expect(answer).toContain("reading-answer space-y-1.5 sm:space-y-2.5");
    expect(read("app/read/new/page.tsx")).toContain("<ReaderRevealPortrait />");
    const css = read("app/globals.css");
    expect(css).toMatch(/@media \(max-width: 639px\)\s*\{\s*\.reading-answer\s*\{[^}]*border-left:\s*0;[^}]*padding-left:\s*0;/);
  });

  it("reduces nested mobile padding and spacing on the results surface", () => {
    const display = read("components/NativeReadingDisplay.tsx");
    expect(display).toContain("space-y-4 sm:space-y-6");
    expect(display).toContain("space-y-5 px-3 py-4 sm:space-y-8 sm:px-8 sm:py-8");
    expect(display).toContain("pt-4 sm:pt-6");
    const page = read("app/read/new/page.tsx");
    expect(page).toContain("mb-3 sm:mb-5");
    expect(page).toContain("step-enter space-y-3 sm:space-y-6");
    expect(read("components/ReadingViewer.tsx")).toContain("space-y-3 sm:space-y-4");
  });
});
