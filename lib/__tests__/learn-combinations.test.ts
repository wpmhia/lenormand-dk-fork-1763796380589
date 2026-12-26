import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { extname, join, resolve } from "node:path";
import {
  COMBINATION_CONTEXTS,
  getCombinationReading,
  getKnowledgeBankPairNote,
} from "@/lib/learn/combinations";

const root = resolve(__dirname, "../..");
const read = (path: string) => readFileSync(resolve(root, path), "utf8");

function allSources(dir: string, base = ""): string[] {
  const result: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const rel = base ? `${base}/${entry}` : entry;
    if (statSync(full).isDirectory()) {
      if (entry === "__tests__" || entry === "node_modules") continue;
      result.push(...allSources(full, rel));
    } else if (/\.(ts|tsx)$/.test(extname(full))) {
      result.push(rel);
    }
  }
  return result;
}

describe("combination explorer logic", () => {
  it("keeps card order in the explorer while exposing the authored pair note", () => {
    const forward = getCombinationReading(10, 33, "general")!;
    const reverse = getCombinationReading(33, 10, "general")!;
    expect(forward.first.name).toBe("Scythe");
    expect(reverse.first.name).toBe("Key");
    expect(forward.interpretation).toBe(forward.knowledgeBank!.text);
    expect(reverse.interpretation).toBe(reverse.knowledgeBank!.text);
    expect(forward.interpretation).toBe(reverse.interpretation);
    expect(forward.provenance).toContain("original-contextual");
  });

  it("keeps contextual life-area labels without replacing the documented meaning", () => {
    const general = getCombinationReading(24, 6, "general")!;
    const relationship = getCombinationReading(24, 6, "relationships")!;
    expect(relationship.context.label).toBe("Love & relationships");
    expect(relationship.interpretation).toBe(general.interpretation);
  });

  it("rejects selecting the same card and unknown context falls back to general", () => {
    expect(getCombinationReading(7, 7)).toBeNull();
    const fallback = getCombinationReading(10, 33, "not-a-context")!;
    expect(fallback.context.id).toBe("general");
  });

  it("exposes the native knowledge bank note with canonical lower-first labelling", () => {
    expect(COMBINATION_CONTEXTS.length).toBeGreaterThanOrEqual(8);
    const note = getKnowledgeBankPairNote(33, 10)!;
    expect(note.firstCard.id).toBe(10);
    expect(note.secondCard.id).toBe(33);
    expect(note.text.length).toBeGreaterThan(40);
    expect(getKnowledgeBankPairNote(10, 33)?.text).toBe(note.text);
  });
});

describe("Learn makes no AI or network calls", () => {
  const sources = [
    ...allSources(resolve(root, "app/learn"), "app/learn"),
    ...allSources(resolve(root, "components/learn"), "components/learn"),
    ...allSources(resolve(root, "lib/learn"), "lib/learn"),
    "hooks/useLearningProgress.ts",
  ];

  it("never calls fetch, XHR, WebSocket or an AI provider from Learn code", () => {
    for (const rel of sources) {
      const source = read(rel);
      expect(source, rel).not.toMatch(/\bfetch\s*\(/);
      expect(source, rel).not.toMatch(/XMLHttpRequest|WebSocket|EventSource/);
      expect(source, rel).not.toMatch(/DeepSeek|DEEPSEEK|OPENAI|OpenAI|api\.deepseek/i);
      expect(source, rel).not.toMatch(/from ["'](?:ai|openai|@ai-sdk)/);
    }
  });

  it("drives the explorer from the documented knowledge bank without promising order effects", () => {
    const source = read("lib/learn/combinations.ts");
    const page = read("app/learn/combinations/page.tsx");
    expect(source).toContain("KNOWLEDGE_BANK");
    expect(source).toContain("getKnowledgeBankPairNote");
    expect(source).not.toContain("classifyPairRelation");
    expect(page).toContain("getCombinationReading");
    expect(page).toContain("unordered reference note");
    expect(page).not.toMatch(/reverse order|same native engine|ordered relationship/i);
    expect(read("app/learn/card-combinations/page.tsx")).toContain("/learn/combinations");
    expect(read("components/ReadingViewer.tsx")).toContain("getKnowledgeBankPairNote");
    expect(read("components/ReadingViewer.tsx")).not.toContain("No source-reviewed pair note");
  });
});
