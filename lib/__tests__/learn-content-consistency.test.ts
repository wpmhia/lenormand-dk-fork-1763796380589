import { describe, expect, it } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { CARD_CATALOG } from "@/lib/card-catalog";
import { SPREAD_DEFINITIONS } from "@/lib/spread-definitions";
import {
  getPracticeAnalysis,
  PRACTICE_EXERCISES,
} from "@/lib/learn/practice";

const root = resolve(__dirname, "../..");
const read = (path: string) => readFileSync(resolve(root, path), "utf8");

describe("Learn uses the canonical card catalog", () => {
  it("removes the duplicate hardcoded card database from card-meanings", () => {
    const source = read("app/learn/card-meanings/page.tsx");
    expect(source).toContain("CARD_CATALOG");
    expect(source).toContain("const cardMeanings = CARD_CATALOG;");
    expect(source).not.toContain("const cardMeanings = [");
    expect(source).not.toContain("The Snake");
    expect(source).not.toContain("Deception, Wisdom, Healing, Transformation");
    expect(source).not.toContain("First person");
    expect(source).not.toContain("Second person");
    expect(source).not.toContain("getCardTimingKnowledge");
  });

  it("uses canonical catalog data in flashcards, practice, case studies and card detail", () => {
    expect(read("app/learn/flashcards/page.tsx")).toContain('from "@/lib/card-catalog"');
    expect(read("app/learn/case-studies/page.tsx")).toContain('from "@/lib/card-catalog"');
    expect(read("lib/learn/practice.ts")).toContain("getCardCatalogMap");
    expect(read("app/learn/card-meanings/[id]/page.tsx")).toContain("CardDetailClient");
    expect(read("app/learn/card-meanings/[id]/page.tsx")).toContain("getCards");
    expect(read("app/cards/[id]/CardDetailClient.tsx")).toContain("CANONICAL_PAIRS");
  });

  it("keeps all practice card ids valid in the catalog and their counts correct", () => {
    const ids = new Set(CARD_CATALOG.map((card) => card.id));
    const spreadIds = PRACTICE_EXERCISES.map((exercise) => exercise.spreadId);
    expect(new Set(spreadIds)).toEqual(
      new Set(["single-card", "sentence-3", "sentence-5", "comprehensive", "grand-tableau"]),
    );
    for (const exercise of PRACTICE_EXERCISES) {
      const definition = SPREAD_DEFINITIONS[exercise.spreadId];
      expect(exercise.cardIds, exercise.id).toHaveLength(definition.cardCount);
      expect(new Set(exercise.cardIds).size, exercise.id).toBe(exercise.cardIds.length);
      for (const id of exercise.cardIds) {
        expect(ids.has(id), `${exercise.id}: card ${id}`).toBe(true);
      }
    }
  });

  it("keeps shuffled examples genuinely shuffled and geometrically consistent", () => {
    const grand = PRACTICE_EXERCISES.find((exercise) => exercise.spreadId === "grand-tableau")!;
    expect(grand.cardIds).toHaveLength(36);
    expect(grand.cardIds).not.toEqual(Array.from({ length: 36 }, (_, i) => i + 1));
    expect([...grand.cardIds].sort((a, b) => a - b)).toEqual(
      Array.from({ length: 36 }, (_, i) => i + 1),
    );

    for (const exercise of PRACTICE_EXERCISES) {
      const analysis = getPracticeAnalysis(exercise);
      expect(analysis.facts.cardCount).toBe(exercise.cardIds.length);
      if (exercise.spreadId === "grand-tableau") {
        expect(analysis.facts.rows).toBe(4);
        expect(analysis.facts.columns).toBe(9);
        expect(analysis.focusPosition).toBe(13);
        expect(analysis.houseNote).toMatch(/House 13/i);
        expect(analysis.notes.length).toBeGreaterThan(0);
      }
      if (exercise.spreadId === "comprehensive") {
        expect(analysis.facts.centre?.position).toBe(5);
        expect(analysis.notes.length).toBeGreaterThan(0);
      }
      if (exercise.spreadId === "sentence-3" || exercise.spreadId === "sentence-5") {
        expect(analysis.notes.length).toBeGreaterThan(0);
      }
    }
  });
});

describe("Learn content matches the interpretation engine", () => {
  it("removes the outdated sentence/outcome and timing rules", () => {
    const fundamentals = read("app/learn/reading-fundamentals/page.tsx");
    expect(fundamentals).not.toMatch(/Card 1 sets the context/i);
    expect(fundamentals).not.toMatch(/central action/i);
    expect(fundamentals).not.toMatch(/Outcome\/Result|Opening\/Context|Central\/Action/);
    expect(fundamentals).not.toMatch(/Subject \+ Verb \+ Object/);
    expect(fundamentals).not.toMatch(/≤10|11-20=weeks|pips of card 5/i);
    expect(fundamentals).not.toMatch(/Woman\s*=\s*another|Man\s*=\s*you/i);
    expect(fundamentals).toMatch(/central card/i);
    expect(fundamentals).toMatch(/not a guaranteed outcome|not fixed|not a fixed/i);
  });

  it("teaches the mathematical centre axis and four-cell convention separately", () => {
    const tableau = read("app/learn/grand-tableau-techniques/page.tsx");
    expect(tableau).toMatch(/centre axis/i);
    expect(tableau).toMatch(/four-cell reference convention/i);
    expect(tableau).toContain("GRAND_TABLEAU_CENTRE_AXIS_POSITIONS");
    expect(tableau).toContain("GRAND_TABLEAU_CENTRE_CONVENTION_POSITIONS");
    expect(tableau).toMatch(/does not, by itself, identify the\s+querent/i);
    expect(tableau).toMatch(/do\s+not\s+have\s+universal\s+past\/future/i);
  });

  it("uses canonical spread definitions and card artwork diagrams in Learn", () => {
    const spreads = read("app/learn/spreads/page.tsx");
    expect(spreads).toContain("SPREAD_DEFINITIONS");
    expect(spreads).toContain("SpreadDiagram");
    expect(spreads).not.toContain("Array.from({ length: 36 }, (_, i) => (\n                    <div\n                      key={i}");
    expect(read("app/learn/reading-fundamentals/page.tsx")).toContain("SpreadDiagram");
    const diagram = read("components/learn/SpreadDiagram.tsx");
    expect(diagram).toContain("aspect-[2/3]");
    expect(diagram).toContain("getCardFaceUrl");
  });
});

describe("Learn routes, metadata and assets", () => {
  it("keeps standalone metadata for each Learn route", () => {
    for (const file of [
      "app/learn/layout.tsx",
      "app/learn/card-meanings/layout.tsx",
      "app/learn/flashcards/layout.tsx",
      "app/learn/practice/layout.tsx",
      "app/learn/case-studies/layout.tsx",
      "app/learn/combinations/layout.tsx",
      "app/learn/history-basics/page.tsx",
      "app/learn/reading-fundamentals/page.tsx",
      "app/learn/card-combinations/page.tsx",
      "app/learn/spreads/page.tsx",
      "app/learn/grand-tableau-techniques/page.tsx",
      "app/learn/advanced/page.tsx",
      "app/learn/marie-annes-system/page.tsx",
      "app/learn/ethics/page.tsx",
    ]) {
      expect(read(file), file).toContain("metadata");
    }
  });

  it("redirects legacy guide URLs and keeps XML sitemap accurate", () => {
    const guide = read("app/cards/guide/[number]/page.tsx");
    expect(guide).toContain("permanentRedirect");
    expect(guide).toContain("/cards/${card.id}");
    const sitemap = read("app/sitemap.ts");
    expect(sitemap).toContain("/learn/combinations");
    expect(sitemap).not.toContain("/cards/guide/");
  });

  it("ships the supplied Élise Laurent hero only for Learn", () => {
    expect(existsSync(resolve(root, "assets/learn/elise-learn-hero.png"))).toBe(true);
    expect(existsSync(resolve(root, "public/images/learn/elise-learn-hero.webp"))).toBe(true);
    expect(existsSync(resolve(root, "public/images/learn/elise-learn-hero.avif"))).toBe(true);
    const landing = read("app/learn/page.tsx");
    expect(landing).toContain("elise-learn-hero");
    expect(landing).toContain("Learn the Art of");
    expect(landing).toContain("Élise Laurent");
    expect(landing).not.toContain("lenormand-hero-desktop");
    expect(landing).not.toContain("fictional editorial guide");
    expect(landing).not.toMatch(/PhD|professor|certified|years of experience/i);
    expect(landing).toContain("Continue learning");
    expect(landing).toContain("Explore the deck");
  });
});
