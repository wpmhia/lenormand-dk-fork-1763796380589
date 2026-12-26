import { describe, expect, it } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { readInterpretationConfig } from "@/lib/interpretation/config";

const root = resolve(__dirname, "../..");
const read = (path: string) => readFileSync(resolve(root, path), "utf8");

function parseEnvFile(path: string): Record<string, string> {
  const values: Record<string, string> = {};
  for (const raw of read(path).split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#") || !line.includes("=")) continue;
    const index = line.indexOf("=");
    values[line.slice(0, index).trim()] = line.slice(index + 1).trim().replace(/^['"]|['"]$/g, "");
  }
  return values;
}

describe("DEV interpretation provider configuration", () => {
  it("keeps the example environment aligned with the one-call D contract", () => {
    const example = parseEnvFile(".env.example");
    expect(example.INTERPRETATION_KILL_SWITCH).toBe("false");
    expect(example.INTERPRETATION_TIMEOUT_MS).toBe("30000");
    expect(example.QUESTION_UNDERSTANDING_KILL_SWITCH).toBeUndefined();
    expect(read(".env.example")).toMatch(/^DEEPSEEK_CACHE_HIT_INPUT_USD_PER_MILLION=0.006$/m);

    const config = readInterpretationConfig({ ...example, DEEPSEEK_API_KEY: "test-key" });
    expect(config.enabled).toBe(true);
    expect(config.timeoutMs).toBe(30_000);
    expect(config.model).toBe("deepseek-flash");
  });

  it("keeps the deterministic E2E server off the DEV port and disables provider calls", () => {
    const playwright = read("playwright.config.ts");
    expect(playwright).toContain("E2E_PORT");
    expect(playwright).toContain("4100");
    expect(playwright).toContain("INTERPRETATION_KILL_SWITCH");
    expect(playwright).not.toContain('baseURL: "http://localhost:4000"');
    expect(playwright).not.toContain("command: \"bun run dev -- --port 4000\"");
    expect(playwright).not.toContain('url: "http://localhost:4000"');
  });

  it("ships an unmocked DeepSeek deployment smoke test for the interpretation endpoint", () => {
    const scriptPath = "scripts/smoke-interpretation.ts";
    expect(existsSync(resolve(root, scriptPath))).toBe(true);
    const script = read(scriptPath);
    expect(script).toContain('fetch(`${baseUrl}/api/readings/interpretation`');
    expect(script).toContain("providerCalled");
    expect(script).toContain("providerStatus");
    expect(script).not.toMatch(/route\.fulfill|vi\.mock/);

    const pkg = JSON.parse(read("package.json")) as { scripts?: Record<string, string> };
    expect(pkg.scripts?.["smoke:interpretation"]).toContain(scriptPath);
    expect(pkg.scripts?.["smoke:deployment"]).toContain(scriptPath);
  });
});
