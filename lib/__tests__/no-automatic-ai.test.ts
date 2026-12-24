import { describe, expect, it } from "vitest";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { extname, join, resolve } from "node:path";

const root = resolve(__dirname, "..", "..");
const read = (rel: string) => readFileSync(resolve(root, rel), "utf8");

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

describe("candidate D architecture guard: one server-side model call", () => {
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

  it("keeps provider credentials and transport isolated to the server service boundary", () => {
    const allowed = new Set([
      "lib/deepseek-provider.ts",
      "lib/interpretation/config.ts",
      "lib/interpretation/service.ts",
      "app/api/readings/interpretation/route.ts",
    ]);
    for (const rel of sources) {
      if (allowed.has(rel)) continue;
      const source = read(rel);
      expect(source, rel).not.toMatch(/DEEPSEEK_API_KEY|DEEPSEEK_API\b|api\.deepseek|process\.env\.DEEPSEEK|INTERPRETATION_KILL_SWITCH/);
    }
    expect(read("app/api/readings/interpretation/route.ts")).toMatch(/runtime = "nodejs"/);
  });

  it("removed the old question-understanding, semantic-engine and rewrite stack", () => {
    for (const path of [
      "lib/interpretation/engine.ts",
      "lib/interpretation/narrative.ts",
      "lib/interpretation/contextual-narrative.ts",
      "lib/interpretation/question-router.ts",
      "lib/interpretation/question-understanding.ts",
      "lib/interpretation/ai-context.ts",
      "lib/interpretation/schema.ts",
      "lib/question-understanding-service.ts",
      "lib/question-understanding-client.ts",
      "lib/results-narrative-service.ts",
      "lib/results-narrative-client.ts",
      "lib/reading-orchestration.ts",
      "hooks/useNativeReading.ts",
      "components/ReadingDiagnostics.tsx",
      "app/api/readings/question-understanding/route.ts",
      "app/api/readings/narrative/route.ts",
    ]) {
      expect(existsSync(resolve(root, path)), path).toBe(false);
    }
  });

  it("makes one provider call per reading in the service and never adds a repair call", () => {
    const service = read("lib/interpretation/service.ts");
    expect((service.match(/callDeepSeekChat\(/g) ?? []).length).toBe(1);
    expect(service).not.toMatch(/retry|repair|fallback|generateInterpretation\(.*generateInterpretation/);
    expect(read("lib/interpretation/client.ts")).toContain('/api/readings/interpretation');
    expect(read("hooks/useReading.ts")).not.toMatch(/fetch\(|DeepSeek|api\.deepseek/i);
  });

  it("keeps native facts, prompt building and rendering free of network calls", () => {
    for (const rel of [
      "lib/interpretation/prompt.ts",
      "lib/interpretation/structured-facts.ts",
      "components/ReadingViewer.tsx",
      "components/NativeReadingDisplay.tsx",
    ]) {
      expect(read(rel), rel).not.toMatch(/fetch\(|XMLHttpRequest|WebSocket/);
    }
  });

  it("keeps Daily Card fully local with no provider call", () => {
    const daily = read("components/DailyCardModal.tsx");
    expect(daily).not.toMatch(/buildNativeReading|useReading|fetch\(|DeepSeek/);
    expect(daily).toContain("getDailyCardContent");
  });
});
