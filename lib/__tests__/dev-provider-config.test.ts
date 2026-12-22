import { describe, expect, it } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { readQuestionUnderstandingConfig } from "@/lib/question-understanding-service";

const root = resolve(__dirname, "../..");
const read = (path: string) => readFileSync(resolve(root, path), "utf8");

function parseEnvFile(path: string): Record<string, string> {
  const values: Record<string, string> = {};
  for (const raw of read(path).split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#") || !line.includes("=")) continue;
    const index = line.indexOf("=");
    const key = line.slice(0, index).trim();
    const value = line.slice(index + 1).trim().replace(/^['"]|['"]$/g, "");
    values[key] = value;
  }
  return values;
}

describe("DEV question-understanding provider configuration", () => {
  it("keeps the example environment aligned with the 700-token measured default", () => {
    const example = parseEnvFile(".env.example");
    expect(example.QUESTION_UNDERSTANDING_MAX_OUTPUT_TOKENS).toBe("700");
    expect(example.QUESTION_UNDERSTANDING_KILL_SWITCH).toBe("false");
    expect(example.DEEPSEEK_THINKING).toBe("false");
    expect(read(".env.example")).not.toMatch(/^QUESTION_UNDERSTANDING_MAX_OUTPUT_TOKENS=300$/m);

    const config = readQuestionUnderstandingConfig({
      ...example,
      DEEPSEEK_API_KEY: "test-key",
    });
    expect(config.enabled).toBe(true);
    expect(config.maxOutputTokens).toBe(700);
    expect(config.thinking).toBe("disabled");
    expect(config.model).toBe("deepseek-flash");
  });

  it("keeps the deterministic E2E server off the DEV port and isolates kill-switch overrides", () => {
    const playwright = read("playwright.config.ts");
    expect(playwright).toContain("E2E_PORT");
    expect(playwright).toContain("4100");
    expect(playwright).toContain("NEXT_DIST_DIR: E2E_DIST_DIR");
    expect(playwright).toContain("QUESTION_UNDERSTANDING_KILL_SWITCH");
    expect(playwright).not.toContain('baseURL: "http://localhost:4000"');
    expect(playwright).not.toContain("command: \"bun run dev -- --port 4000\"");
    expect(playwright).not.toContain('url: "http://localhost:4000"');
  });

  it("ships an unmocked uncached DeepSeek deployment smoke test", () => {
    const scriptPath = "scripts/smoke-question-understanding.ts";
    expect(existsSync(resolve(root, scriptPath))).toBe(true);
    const script = read(scriptPath);
    expect(script).toContain('fetch(`${baseUrl}/api/readings/question-understanding`');
    expect(script).toContain("cached === true");
    expect(script).toContain("meta.providerCalled === true");
    expect(script).toContain("meta.providerStatus === 200");
    expect(script).toContain("provider-balance");
    expect(script).toContain("truncated-response");
    expect(script).toContain("schema-validation");
    expect(script).toContain("kill-switch");
    expect(script).not.toMatch(/route\.fulfill|vi\.mock|fetchImpl/);

    const pkg = JSON.parse(read("package.json")) as { scripts?: Record<string, string> };
    expect(pkg.scripts?.["smoke:question-understanding"]).toContain(scriptPath);
    expect(pkg.scripts?.["smoke:deployment"]).toContain(scriptPath);
  });
});
