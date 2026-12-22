import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const root = resolve(__dirname, "../..");
const read = (path: string) => readFileSync(resolve(root, path), "utf8");

describe("dark themed scrollbars", () => {
  const css = read("app/globals.css");

  it("declares dark color-scheme at the document root and in head metadata", () => {
    expect(css).toMatch(/:root\s*\{[\s\S]*?color-scheme:\s*dark;/);
    expect(css).toMatch(/html\s*\{[\s\S]*?color-scheme:\s*dark;/);
    expect(css).toMatch(/html\s*\{[\s\S]*?background-color:\s*hsl\(var\(--background\)\);/);
    expect(read("app/layout.tsx")).toContain('<meta name="color-scheme" content="dark" />');
  });

  it("uses a navy track, muted bronze thumb and standards-based scrollbar properties", () => {
    expect(css).toContain("scrollbar-color: hsl(var(--gold) / 0.36) hsl(var(--background))");
    expect(css).toContain("scrollbar-color: hsl(var(--gold) / 0.42) hsl(var(--background))");
    expect(css).toContain(".scrollbar-themed");
    expect(css).toMatch(/@media \(hover: hover\) and \(pointer: fine\)/);
    expect(css).toMatch(/scrollbar-width:\s*thin;/);
    expect(css).toMatch(/::-webkit-scrollbar\s*\{[\s\S]*?width:\s*8px;/);
    expect(css).toMatch(/::-webkit-scrollbar-track\s*\{[\s\S]*?background-color:\s*hsl\(var\(--background\)\);/);
    expect(css).toMatch(/::-webkit-scrollbar-thumb\s*\{[\s\S]*?background-color:\s*hsl\(var\(--gold\) \/ 0\.38\);/);
    expect(css).toMatch(/::-webkit-scrollbar-thumb:hover\s*\{[\s\S]*?background-color:\s*hsl\(var\(--gold\) \/ 0\.56\);/);
    expect(css).toMatch(/::-webkit-scrollbar-corner\s*\{[\s\S]*?background-color:\s*hsl\(var\(--background\)\);/);
  });

  it("keeps native mobile overlay scrolling by scoping thin WebKit styles to fine-pointer desktop browsers", () => {
    const desktopBlockStart = css.indexOf("@media (hover: hover) and (pointer: fine)");
    expect(desktopBlockStart).toBeGreaterThan(-1);
    const beforeDesktop = css.slice(0, desktopBlockStart);
    expect(beforeDesktop).not.toContain("::-webkit-scrollbar");
    expect(beforeDesktop).not.toContain("scrollbar-width: thin");
    expect(css).not.toMatch(/overflow\s*:\s*hidden[^;}]*;?\s*\/\*.*scrollbar/i);
    expect(css).not.toContain("scrollbar-width: none");
    expect(css).not.toContain("display: none;\n  }\n  ::-webkit-scrollbar");
  });

  it("themes internal scrollable menus, modals, galleries and horizontal spread regions", () => {
    expect(read("components/CardLightbox.tsx")).toMatch(/scrollbar-themed[^"]*overflow-auto/);
    expect(read("components/ReadingDiagnostics.tsx")).toMatch(/scrollbar-themed[^"]*overflow-auto/);
    expect(read("app/learn/error.tsx")).toMatch(/scrollbar-themed[^"]*overflow-auto/);
    expect(read("components/DailyCardModal.tsx")).toMatch(/scrollbar-themed[^"]*overflow-y-auto/);
    expect(read("components/ReadingViewer.tsx")).toMatch(/scrollbar-themed[^"]*overflow-y-auto/);
    expect(read("components/ui/select.tsx")).toContain("scrollbar-themed");
    expect(read("components/reading/SpreadSelect.tsx")).toMatch(/scrollbar-themed[^"]*overflow-y-auto/);
    expect(read("components/reading/LinearCardLayout.tsx")).toContain("scrollbar-themed");
    expect(read("components/reading/GrandTableauLayout.tsx")).toContain("scrollbar-themed");
  });
});
