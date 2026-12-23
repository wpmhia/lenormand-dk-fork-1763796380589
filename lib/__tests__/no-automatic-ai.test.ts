import { describe, expect, it } from "vitest";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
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
 * Architecture guard: DeepSeek only understands the question and may polish the completed
 * native Answer as plain text on the server. The native engine and NLG never call a provider,
 * and the obsolete full-reading editorial rewrite layer is gone.
 */
describe("single server-side question-understanding boundary", () => {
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

  it("keeps the DeepSeek provider isolated to the single server service and its route", () => {
    for (const rel of sources) {
      const isProviderServerModule =
        rel === "lib/question-understanding-service.ts" ||
        rel === "app/api/readings/question-understanding/route.ts";
      if (isProviderServerModule) continue;
      const source = read(rel);
      // User-facing legal copy may name the processor; credentials, endpoints and provider
      // configuration must remain confined to the server service and its route.
      expect(source, rel).not.toMatch(/DEEPSEEK_API_KEY|DEEPSEEK_API\b|api\.deepseek|process\.env\.(?:DEEPSEEK|QUESTION)/);
    }
    expect(read("app/api/readings/question-understanding/route.ts")).toMatch(/runtime = "nodejs"/);
  });

  it("removes the obsolete full-reading editorial rewrite stack", () => {
    expect(existsSync(resolve(root, "lib/editorial"))).toBe(false);
    expect(existsSync(resolve(root, "app/api/readings/editorial"))).toBe(false);
    expect(existsSync(resolve(root, "hooks/useEditorialReading.ts"))).toBe(false);
    expect(existsSync(resolve(root, "scripts/benchmark-editorial.ts"))).toBe(false);
  });

  it("keeps the interpretation engine free of network calls", () => {
    for (const rel of [
      "lib/interpretation/narrative.ts",
      "lib/interpretation/engine.ts",
      "lib/interpretation/question-router.ts",
      "lib/interpretation/structured-facts.ts",
      "lib/interpretation/knowledge/bank.ts",
    ]) {
      const source = read(rel);
      expect(source, rel).not.toMatch(/fetch\(|XMLHttpRequest|WebSocket/);
    }
  });

  it("the understanding hook only posts to its own route and never sends cards or readings", () => {
    const client = read("lib/question-understanding-client.ts");
    expect(client).toContain('fetch("/api/readings/question-understanding"');
    expect(client).not.toMatch(/cardIds|spreadId|reading:|nativeReading/);
    expect(read("hooks/useNativeReading.ts")).not.toMatch(/fetch\(/);
    expect(read("hooks/useNativeReading.ts")).not.toMatch(/DeepSeek|api\.deepseek/i);
  });

  it("does not call the provider for daily cards or blank questions and has no local fallback", () => {
    const hook = read("hooks/useNativeReading.ts");
    expect(hook).toContain('selectedSpreadId !== "daily-card"');
    expect(hook).toContain("question.trim().length > 0");
    expect(hook).not.toMatch(/isReliablyNonEnglishQuestion|nlu\/engine|classifyQuestion/);
    expect(hook).toContain("traditional-reading");
    expect(hook).not.toMatch(/createNeutralQuestionUnderstanding[\s\S]{0,200}subject:/);
    const narrative = read("lib/interpretation/narrative.ts");
    expect(narrative).not.toMatch(/nlu\/engine|classifyQuestion|isReliablyNonEnglishQuestion|createNeutralQuestionUnderstanding/);
  });
});
