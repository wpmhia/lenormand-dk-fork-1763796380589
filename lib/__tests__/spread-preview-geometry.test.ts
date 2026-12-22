import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  GRAND_TABLEAU_CARDS,
  SPREAD_PREVIEW_CARDS,
  SPREAD_PREVIEW_GEOMETRY,
} from "@/components/ReadingTypeCard";

const root = resolve(__dirname, "../..");
const read = (path: string) => readFileSync(resolve(root, path), "utf8");

describe("uniform physical spread previews", () => {
  it("uses one fixed shuffled permutation containing all 36 unique cards", () => {
    expect(GRAND_TABLEAU_CARDS).toHaveLength(36);
    expect(new Set(GRAND_TABLEAU_CARDS).size).toBe(36);
    expect([...GRAND_TABLEAU_CARDS].sort((a, b) => a - b)).toEqual(
      Array.from({ length: 36 }, (_, index) => index + 1),
    );
    expect(GRAND_TABLEAU_CARDS).not.toEqual(
      Array.from({ length: 36 }, (_, index) => index + 1),
    );
    expect(SPREAD_PREVIEW_CARDS["grand-tableau"]).toBe(GRAND_TABLEAU_CARDS);
  });

  it("matches each spread's real geometry and example card count", () => {
    const expected = [
      ["single-card", 1, 1],
      ["sentence-3", 3, 1],
      ["sentence-5", 5, 1],
      ["comprehensive", 3, 3],
      ["grand-tableau", 9, 4],
    ] as const;
    for (const [spreadId, columns, rows] of expected) {
      expect(SPREAD_PREVIEW_GEOMETRY[spreadId]).toEqual({ columns, rows });
      expect(SPREAD_PREVIEW_CARDS[spreadId]).toHaveLength(columns * rows);
    }
  });

  it("defines one shared physical card size, spacing and row-aware preview height", () => {
    const component = read("components/ReadingTypeCard.tsx");
    const css = read("app/globals.css");
    const home = read("app/HomeClient.tsx");

    expect(component).toContain("h-[var(--spread-card-height)]");
    expect(component).toContain("w-[var(--spread-card-width)]");
    expect(component).toContain("aspect-[2/3]");
    expect(component).toContain("rounded-[2px]");
    expect(component).toContain('columnGap: "var(--spread-card-gap)"');
    expect(component).toContain('rowGap: "var(--spread-card-gap)"');
    expect(component).not.toContain("max-w-[144px]");
    expect(component).not.toContain("max-w-[240px]");
    expect(component).not.toContain("max-w-[280px]");

    expect(css).toContain("--spread-card-width: clamp(24px, 4vw, 40px)");
    expect(css).toContain("--spread-card-height: calc(var(--spread-card-width) * 1.5)");
    expect(css).toContain("--spread-card-gap: calc(var(--spread-card-width) * 0.1)");
    expect(css).toContain(".spread-preview-stage[data-preview-rows=\"3\"]");
    expect(css).toContain(".spread-preview-stage[data-preview-rows=\"4\"]");
    expect(css).toContain(".spread-row--tail .spread-preview-stage");

    expect(home).toContain("spread-row--lines");
    expect(home).toContain("spread-row--tail");
  });
});
