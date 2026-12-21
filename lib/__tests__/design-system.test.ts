import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const root = resolve(__dirname, "../..");
const css = readFileSync(resolve(root, "app/globals.css"), "utf8");
const read = (path: string) => readFileSync(resolve(root, path), "utf8");

type Hsl = [number, number, number];

function parseTokens(source: string): Record<string, Hsl> {
  const rootBlock = source.slice(source.indexOf(":root {"), source.indexOf("color-scheme: dark;"));
  const tokens: Record<string, Hsl> = {};
  for (const match of rootBlock.matchAll(/--([a-z-]+):\s*([0-9.]+)\s+([0-9.]+)%\s+([0-9.]+)%/g)) {
    tokens[match[1]!] = [Number(match[2]), Number(match[3]), Number(match[4])];
  }
  return tokens;
}

function hslToRgb([h, s, l]: Hsl): [number, number, number] {
  const hue = h / 360;
  const sat = s / 100;
  const lig = l / 100;
  if (sat === 0) return [lig, lig, lig];
  const q = lig < 0.5 ? lig * (1 + sat) : lig + sat - lig * sat;
  const p = 2 * lig - q;
  const channel = (t: number) => {
    let value = t;
    if (value < 0) value += 1;
    if (value > 1) value -= 1;
    if (value < 1 / 6) return p + (q - p) * 6 * value;
    if (value < 1 / 2) return q;
    if (value < 2 / 3) return p + (q - p) * (2 / 3 - value) * 6;
    return p;
  };
  return [channel(hue + 1 / 3), channel(hue), channel(hue - 1 / 3)];
}

function relativeLuminance(rgb: [number, number, number]): number {
  const [r, g, b] = rgb.map((value) =>
    value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4,
  ) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(left: Hsl, right: Hsl): number {
  const a = relativeLuminance(hslToRgb(left));
  const b = relativeLuminance(hslToRgb(right));
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

const tokens = parseTokens(css);

describe("unified Victorian salon design tokens and contrast", () => {
  it("defines one midnight-navy and antique-gold theme with no theme-switching infrastructure", () => {
    expect(css).toContain("color-scheme: dark");
    expect(css).not.toMatch(/\.dark\s*\{/);
    expect(read("app/layout.tsx")).toContain('className="dark"');
    expect(read("app/layout.tsx")).not.toMatch(/lenormand-theme|prefers-color-scheme|THEME_INIT/);
    expect(() => read("components/ThemeToggle.tsx")).toThrow();
    expect(css).toContain("--background: 212 46% 8%");
    expect(css).toContain("--primary: 37 46% 58%");
    expect(css).toContain("--midnight: 212 46% 8%");
    expect(css).toContain("--teal: 188 39% 15%");
    expect(css).toContain("--gold: 37 46% 58%");
    expect(css).toContain("--amber: 27 51% 43%");
    expect(css).toContain("--ivory: 39 47% 87%");
  });

  it("keeps all semantic text and status pairs at WCAG AA or better", () => {
    const textPairs: [string, string, number][] = [
      ["foreground", "background", 7],
      ["foreground", "card", 7],
      ["card-foreground", "card", 7],
      ["muted-foreground", "card", 4.5],
      ["muted-foreground", "background", 4.5],
      ["primary-foreground", "primary", 4.5],
      ["selected-foreground", "selected", 4.5],
      ["selected-foreground", "selected-muted", 4.5],
      ["success-foreground", "success", 4.5],
      ["warning-foreground", "warning", 4.5],
      ["destructive-foreground", "destructive", 4.5],
      ["primary", "background", 4.5],
      ["success", "background", 4.5],
      ["warning", "background", 4.5],
      ["info", "background", 4.5],
      ["destructive", "background", 4.5],
      ["selected-border", "card", 3],
      ["selected-border", "selected", 3],
    ];
    for (const [fg, bg, minimum] of textPairs) {
      expect(tokens[fg], fg).toBeDefined();
      expect(tokens[bg], bg).toBeDefined();
      const ratio = contrast(tokens[fg]!, tokens[bg]!);
      expect(ratio, `${fg} on ${bg} (${ratio.toFixed(2)})`).toBeGreaterThanOrEqual(minimum);
    }
  });

  it("makes selection visibly lighter than card and muted surfaces", () => {
    const cardL = tokens.card![2];
    const mutedL = tokens.muted![2];
    const selectedL = tokens.selected![2];
    expect(selectedL).toBeGreaterThan(cardL + 6);
    expect(selectedL).toBeGreaterThan(mutedL + 3);
    expect(tokens["selected-border"]![1]).toBeGreaterThan(tokens.border![1]);
  });
});

describe("shared selected and interactive state system", () => {
  it("defines shared tokens/classes instead of page-specific fixes", () => {
    for (const snippet of [
      ".interactive-card",
      ".segmented",
      ".segmented-item",
      '.segmented-item[aria-checked="true"]',
      '.interactive-card[data-selected="true"]',
      ".status-success",
      ".status-warning",
      ".status-error",
      ".status-info",
      ".focus-ring",
    ]) {
      expect(css, snippet).toContain(snippet);
    }
  });

  it("uses shared selected styling in the design-system primitives", () => {
    expect(read("components/ui/tabs.tsx")).toContain("data-[state=active]:bg-selected");
    expect(read("components/ui/tabs.tsx")).toContain("data-[state=active]:border-selected-border/80");
    expect(read("components/ui/select.tsx")).toContain("data-[state=checked]:bg-selected");
    expect(read("components/ui/select.tsx")).toContain("data-[state=checked]:border-selected-border/65");
    expect(read("components/ui/button.tsx")).toContain("active:scale-[0.98]");
    expect(read("components/ui/button.tsx")).toContain("disabled:opacity-45");
    expect(read("components/ui/button.tsx")).toContain("aria-busy");
    expect(read("components/ui/dialog.tsx")).toContain("bg-card");
    expect(read("components/ui/alert.tsx")).toContain("bg-success/10");
  });

  it("wires selected states into navigation, method, cards, reading tabs and content controls", () => {
    for (const [file, snippet] of [
      ["components/header.tsx", "aria-current={active ? \"page\" : undefined}"],
      ["components/header.tsx", "bg-selected"],
      ["components/reading/MethodToggle.tsx", "segmented-item"],
      ["components/reading/MethodToggle.tsx", "aria-checked={selected}"],
      ["components/Card.tsx", "border-selected-border"],
      ["app/cards/CardsClient.tsx", "segmented-item"],
      ["app/cards/CardsClient.tsx", "SelectItem"],
      ["app/learn/case-studies/page.tsx", 'data-selected={isExpanded ? "true" : "false"}'],
      ["app/learn/practice/page.tsx", "aria-pressed={currentExercise === index}"],
      ["app/learn/card-meanings/page.tsx", "aria-pressed={viewMode === \"grid\"}"],
      ["components/LearningProgressTracker.tsx", "aria-pressed={isModuleComplete}"],
      ["app/history/page.tsx", 'data-selected={isExpanded ? "true" : "false"}'],
      ["components/reading/GrandTableauLayout.tsx", "aria-pressed={activeRow === row}"],
    ] as const) {
      expect(read(file), `${file}: ${snippet}`).toContain(snippet);
    }
  });

  it("removes legacy low-contrast palette classes from app and component markup", () => {
    const files = [
      "app/HomeClient.tsx",
      "app/cards/CardsClient.tsx",
      "app/cards/[id]/CardDetailClient.tsx",
      "app/learn/page.tsx",
      "app/learn/card-meanings/page.tsx",
      "app/learn/spreads/page.tsx",
      "app/learn/case-studies/page.tsx",
      "app/learn/practice/page.tsx",
      "app/learn/flashcards/page.tsx",
      "app/read/new/page.tsx",
      "app/history/page.tsx",
      "components/header.tsx",
      "components/reading/MethodToggle.tsx",
      "components/ui/button.tsx",
      "components/ui/tabs.tsx",
      "components/ui/select.tsx",
    ];
    for (const file of files) {
      const source = read(file);
      expect(source, `${file} uses raw white-on-gold text`).not.toMatch(/\btext-white\b/);
      expect(source, `${file} uses raw legacy status palette`).not.toMatch(
        /\b(?:bg|text|border)-(?:amber|green|blue|purple|violet)-\d{2,3}\b/,
      );
    }
  });
});
