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
  it("reads the same two cards differently when their order is reversed", () => {
    const forward = getCombinationReading(10, 33, "general")!;
    const reverse = getCombinationReading(33, 10, "general")!;
    expect(forward.first.name).toBe("Scythe");
    expect(reverse.first.name).toBe("Key");
    expect(forward.relation).toBe("closure-then-renewal");
    expect(reverse.relation).toBe("closure-threat");
    expect(forward.direction).toBe("favourable");
    expect(reverse.direction).toBe("unfavourable");
    expect(forward.interpretation).not.toBe(reverse.interpretation);
    expect(forward.reversed.differs).toBe(true);
  });

  it("applies life-context domains to the contextual interpretation", () => {
    const general = getCombinationReading(24, 6, "general")!;
    const relationship = getCombinationReading(24, 6, "relationships")!;
    expect(relationship.context.domain).toBe("relationships");
    expect(relationship.interpretation).toBe(general.interpretation);
    expect(relationship.context.label).toBe("Love & relationships");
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

  it("drives the explorer from the native engine primitives", () => {
    const source = read("lib/learn/combinations.ts");
    expect(source).toContain("classifyPairRelation");
    expect(source).toContain("interpretPairContext");
    expect(source).toContain("KNOWLEDGE_BANK");
    expect(read("app/learn/combinations/page.tsx")).toContain("getCombinationReading");
    expect(read("app/learn/card-combinations/page.tsx")).toContain("/learn/combinations");
  });
});
