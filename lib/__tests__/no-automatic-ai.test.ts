import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { readdirSync, statSync } from "node:fs";
import { resolve, join, extname } from "node:path";

const root = resolve(__dirname, "..", "..");
const read = (rel: string) => readFileSync(resolve(root, rel), "utf8");

/** Every .ts/.tsx source file under the app, excluding tests, node_modules and build output. */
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
 * Architecture guard: interpretation is fully local. No runtime model dependency may be
 * reintroduced anywhere in the application source.
 */
describe("no runtime model dependency", () => {
  it("never imports an AI SDK or calls an external inference endpoint", () => {
    for (const rel of allSources(resolve(root, "app"), "app").concat(
      allSources(resolve(root, "lib"), "lib"),
      allSources(resolve(root, "components"), "components"),
      allSources(resolve(root, "hooks"), "hooks"),
    )) {
      const source = read(rel);
      expect(source, rel).not.toMatch(/from ["']ai["']|@ai-sdk|openai|anthropic|deepseek|DEEPSEEK/);
      expect(source, rel).not.toMatch(/generateText\(|streamText\(|generateObject\(/);
    }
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

  it("runs the native reading automatically when cards are placed, with no server round-trip", () => {
    expect(read("app/read/new/page.tsx")).toMatch(/useNativeReading\(/);
    expect(read("app/read/new/page.tsx")).not.toMatch(/\/api\/readings\/interpret|\/api\/readings\/followup/);
    expect(read("hooks/useNativeReading.ts")).not.toMatch(/fetch\(/);
  });
});
