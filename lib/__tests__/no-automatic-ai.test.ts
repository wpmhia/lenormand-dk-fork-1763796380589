import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { resolve, join, extname } from "node:path";

const root = resolve(__dirname, "..", "..");
const read = (rel: string) => readFileSync(resolve(root, rel), "utf8");

/** Every .ts/.tsx source file under a directory, excluding tests, node_modules and build output. */
function allSources(dir: string, base = ""): string[] {
  const result: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const rel = base ? `${base}/${entry}` : entry;
    if (statSync(full).isDirectory()) {
      if (entry === "node_modules" || entry === ".next" || entry === "__tests__") continue;
      result.push(...allSources(full, rel));
    } else if (/\.(ts|tsx)$/.test(extname(full))) {
      result.push(rel);
    }
  }
  return result;
}

/**
 * Architecture guard: the native engine stays local and deterministic. The optional DeepSeek
 * editorial layer is server-only, feature-flagged and isolated in lib/editorial + its API route;
 * no client component or interpretation module can import an AI SDK or call a provider directly.
 */
describe("no runtime model dependency in the interpretation path", () => {
  const sources = [
    ...allSources(resolve(root, "app"), "app"),
    ...allSources(resolve(root, "lib"), "lib"),
    ...allSources(resolve(root, "components"), "components"),
    ...allSources(resolve(root, "hooks"), "hooks"),
  ];

  it("never imports an AI SDK or uses generateText/streamText anywhere", () => {
    for (const rel of sources) {
      const source = read(rel);
      expect(source, rel).not.toMatch(/from ["']ai["']|@ai-sdk|openai|anthropic/);
      expect(source, rel).not.toMatch(/generateText\(|streamText\(|generateObject\(/);
    }
  });

  it("keeps the DeepSeek provider isolated to server-only editorial modules and the API route", () => {
    for (const rel of sources) {
      const isEditorialServerModule =
        rel.startsWith("lib/editorial/") ||
        rel === "app/api/readings/editorial/route.ts" ||
        rel === "app/api/readings/question-understanding/route.ts";
      if (isEditorialServerModule) continue;
      const source = read(rel);
      expect(source, rel).not.toMatch(/DEEPSEEK|deepseek|api\.deepseek/i);
    }
    expect(read("app/api/readings/editorial/route.ts")).toMatch(/runtime = "nodejs"/);
    expect(read("hooks/useEditorialReading.ts")).not.toMatch(/DEEPSEEK|api\.deepseek|Authorization/i);
  });

  it("keeps the interpretation engine free of network calls", () => {
    for (const rel of [
      "lib/interpretation/narrative.ts",
      "lib/interpretation/engine.ts",
      "lib/interpretation/question-router.ts",
      "lib/interpretation/structured-facts.ts",
      "lib/interpretation/knowledge/bank.ts",
      "lib/nlu/engine.ts",
    ]) {
      const source = read(rel);
      expect(source, rel).not.toMatch(/fetch\(|XMLHttpRequest|WebSocket/);
    }
  });

  it("runs the native reading automatically when cards are placed, with no server round-trip", () => {
    expect(read("app/read/new/page.tsx")).toMatch(/useNativeReading\(/);
    expect(read("app/read/new/page.tsx")).not.toMatch(/\/api\/readings\/interpret|\/api\/readings\/followup/);
    expect(read("hooks/useNativeReading.ts")).not.toMatch(/fetch\(/);
  });

  it("sends no question or card content to analytics, and the editorial hook only posts to its own route", () => {
    const hook = read("hooks/useEditorialReading.ts");
    expect(hook).toContain('fetch("/api/readings/editorial"');
    expect(hook).not.toMatch(/trackEvent|analytics/);
  });
});
