import { beforeEach, describe, expect, it } from "vitest";
import { readEditorialConfig, editorialStatus, estimateCostUsd, HARD_MAX_INPUT_TOKENS, HARD_MAX_OUTPUT_TOKENS, TARGET_INPUT_TOKENS_MIN } from "@/lib/editorial/config";
import { buildEditorialBrief, EDITORIAL_SYSTEM_PROMPT } from "@/lib/editorial/brief";
import { estimateTokens } from "@/lib/editorial/tokens";
import { parseEditorialResponse, validateEditorialResponse } from "@/lib/editorial/validation";
import { enhanceReadingWithEditorial } from "@/lib/editorial/service";
import { resetEditorialCache, editorialCacheSize } from "@/lib/editorial/cache";
import { getEditorialMetrics, resetEditorialMetrics } from "@/lib/editorial/metrics";
import type { EditorialInput } from "@/lib/editorial/types";

process.env.EDITORIAL_AI_ENABLED = "true";
process.env.DEEPSEEK_API = "test-key";
process.env.DEEPSEEK_MODEL = "deepseek-flash";
process.env.EDITORIAL_AI_INPUT_USD_PER_MILLION = "0.05";
process.env.EDITORIAL_AI_OUTPUT_USD_PER_MILLION = "0.2";

const QUESTION =
  "How will communication and emotional closeness between Mahican and me develop over the coming weeks, particularly after her visit to Denmark?";

const NATIVE: EditorialInput = {
  question: QUESTION,
  spreadId: "sentence-3",
  cardIds: [27, 24, 33],
  native: {
    answer:
      "Looking ahead, the cards trace movement toward a clearer opening for communication and emotional closeness over the coming weeks, with her visit to Denmark as the frame: Letter opens with a written message or reply, Heart holds the centre with warmth and affection, and Key closes with a breakthrough that opens the bond. The cards describe the quality of the connection rather than confirming another person's private thoughts.",
    reading:
      "Letter opens this three-card line and Key closes it, with Heart at the centre. Letter brings a written message or reply; Heart brings warmth, affection or an emotional connection; and Key closes with a breakthrough that opens the bond. The movement runs from a message through feeling to an opening, so communication and emotional closeness support one another rather than pulling apart.\n\nTaken as a whole, the line points toward an opening. Letter and Heart agree on the direction, and Key completes the line by turning the exchange into a clearer step forward. The question places the reading around her visit to Denmark as relevant context rather than a fixed milestone.",
  },
};

const VALID_CONTENT = JSON.stringify({
  answer:
    "Communication and emotional closeness look set to open up over the coming weeks, with her visit to Denmark as useful context rather than a fixed turning point.",
  reading:
    "Letter opens the line with a written message or reply, Heart brings warmth and emotional connection at the centre, and Key closes with a breakthrough that opens the bond. Read together, the movement from a message through feeling to an opening is constructive: communication supports closeness rather than competing with it. The cards describe the quality of the connection rather than claiming another person's private thoughts.",
});

function completion(content = VALID_CONTENT, usage = { prompt_tokens: 612, completion_tokens: 142, total_tokens: 754 }) {
  return new Response(
    JSON.stringify({
      choices: [{ message: { content } }],
      usage,
    }),
    { status: 200, headers: { "Content-Type": "application/json" } },
  );
}

function reset() {
  resetEditorialCache();
  resetEditorialMetrics();
  delete process.env.EDITORIAL_AI_KILL_SWITCH;
  process.env.EDITORIAL_AI_ENABLED = "true";
  process.env.DEEPSEEK_API = "test-key";
  process.env.DEEPSEEK_MODEL = "deepseek-flash";
}

beforeEach(reset);

describe("editorial config and boundaries", () => {
  it("defaults to native-only in every environment, requires explicit opt-in, and native-only/kill switch cannot be bypassed", () => {
    expect(readEditorialConfig({}).enabled).toBe(false);
    expect(readEditorialConfig({ EDITORIAL_AI_ENABLED: "true" }).enabled).toBe(false);
    expect(readEditorialConfig({ EDITORIAL_AI_ENABLED: "true", DEEPSEEK_API: "k" }).enabled).toBe(true);
    expect(readEditorialConfig({ DEEPSEEK_API: "k" }).enabled).toBe(false);
    expect(readEditorialConfig({ NODE_ENV: "production", DEEPSEEK_API_KEY: "k" }).enabled).toBe(false);
    expect(readEditorialConfig({ NODE_ENV: "production", EDITORIAL_AI_ENABLED: "true", DEEPSEEK_API_KEY: "k" }).enabled).toBe(true);
    expect(readEditorialConfig({ EDITORIAL_AI_ENABLED: "true", DEEPSEEK_API_KEY: "k", LENORMAND_NATIVE_ONLY: "true" }).enabled).toBe(false);
    expect(readEditorialConfig({ EDITORIAL_AI_ENABLED: "true", DEEPSEEK_API_KEY: "k", NATIVE_ONLY_MODE: "true" }).enabled).toBe(false);
    const killed = readEditorialConfig({ EDITORIAL_AI_ENABLED: "true", DEEPSEEK_API: "k", EDITORIAL_AI_KILL_SWITCH: "true" });
    expect(killed.enabled).toBe(false);
    expect(killed.killSwitch).toBe(true);
  });

  it("clamps hard token limits and never exposes the API key in status", () => {
    const config = readEditorialConfig({
      EDITORIAL_AI_ENABLED: "true",
      DEEPSEEK_API: "secret",
      EDITORIAL_AI_MAX_INPUT_TOKENS: "99999",
      EDITORIAL_AI_MAX_OUTPUT_TOKENS: "99999",
    });
    expect(config.maxInputTokens).toBeLessThanOrEqual(HARD_MAX_INPUT_TOKENS);
    expect(config.maxOutputTokens).toBeLessThanOrEqual(HARD_MAX_OUTPUT_TOKENS);
    expect(config.maxOutputTokens).toBeLessThanOrEqual(200);
    const status = JSON.stringify(editorialStatus(config));
    expect(status).not.toContain("secret");
  });

  it("targets under $0.01 per 100 readings at the default Flash budget", () => {
    const config = readEditorialConfig({ EDITORIAL_AI_ENABLED: "true", DEEPSEEK_API: "k" });
    const cost = estimateCostUsd(800, 180, config.pricing);
    expect(cost * 100).toBeLessThan(0.01);
  });
});

describe("compact evidence brief", () => {
  it("fits the 500–800 token target with hard caps and carries question, cards, relationships and native reading", () => {
    const config = readEditorialConfig({ EDITORIAL_AI_ENABLED: "true", DEEPSEEK_API: "k" });
    const brief = buildEditorialBrief(NATIVE, config.maxInputTokens);
    expect(brief.withinBudget).toBe(true);
    expect(brief.inputTokens).toBeLessThanOrEqual(HARD_MAX_INPUT_TOKENS);
    expect(brief.inputTokens).toBeGreaterThanOrEqual(TARGET_INPUT_TOKENS_MIN);
    expect(brief.user).toContain(QUESTION);
    expect(brief.user).toContain("KEY RELATIONSHIPS");
    expect(brief.user).toContain("NATIVE ANSWER");
    expect(brief.user).toContain("NATIVE READING");
    expect(brief.user).toContain("temporalContext=her visit to Denmark");
    expect(brief.user).toContain("timeframe=over the coming weeks");
    expect(brief.user).toContain("1.Letter");
    expect(brief.drawnCardNames).toEqual(["Letter", "Heart", "Key"]);
    expect(brief.system).toContain("Return strict JSON");
    expect(estimateTokens(EDITORIAL_SYSTEM_PROMPT + brief.user)).toBeLessThanOrEqual(HARD_MAX_INPUT_TOKENS);
  });

  it("condenses a long Grand Tableau native reading into the budget", () => {
    const ids = Array.from({ length: 36 }, (_, i) => i + 1);
    const longReading = Array.from({ length: 60 }, (_, i) =>
      `Paragraph ${i + 1}: Sun, Ring, Woman, Snake and Clover form a long exposition about movement, obstacle and resolution in the grid.`,
    ).join("\n\n");
    const brief = buildEditorialBrief(
      {
        question: "How is the coming month?",
        spreadId: "grand-tableau",
        cardIds: ids,
        native: { answer: "The cards describe movement across the grid with both support and resistance.", reading: longReading },
      },
      HARD_MAX_INPUT_TOKENS,
    );
    expect(brief.inputTokens).toBeLessThanOrEqual(HARD_MAX_INPUT_TOKENS);
    expect(brief.withinBudget).toBe(true);
  });
});

describe("editorial validation and fallback", () => {
  it("accepts a grounded concise rewrite", () => {
    const brief = buildEditorialBrief(NATIVE, 800);
    const parsed = parseEditorialResponse(`\`\`\`json\n${VALID_CONTENT}\n\`\`\``);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) expect(validateEditorialResponse(parsed.value, brief).ok).toBe(true);
  });

  it("rejects undrawn cards, invented relationships, unsupported certainty, percentages and dates", () => {
    const brief = buildEditorialBrief(NATIVE, 800);
    const bad = (answer: string, reading: string) => {
      const result = validateEditorialResponse({ answer, reading }, brief);
      expect(result.ok).toBe(false);
      return result.issues.join(" ");
    };
    expect(bad("The Tower shows a clear yes.", "The reading is simple and grounded in the spread without adding anything else.")).toMatch(/undrawn-card:Tower/);
    expect(bad("Yes, communication opens.", "Letter and Mountain show a real obstacle between the two cards and the spread stays difficult for a while.")).toMatch(/undrawn-card:Mountain/);
    expect(bad("Yes, it is guaranteed.", "Letter and Heart point toward a clear opening over the coming weeks and the bond grows warmer.")).toMatch(/absolute-claim/);
    expect(bad("Yes, it opens by 85%.", "Letter and Heart point toward a clear opening over the coming weeks and the bond grows warmer.")).toMatch(/percentage|unsupported/);
    expect(bad("Yes, it opens on Tuesday.", "Letter and Heart point toward a clear opening over the coming weeks and the bond grows warmer.")).toMatch(/invented-date/);
    expect(bad("Yes, it opens.", "The difficulty holds its place in the line while the reading continues with the same tone across cards.")).toMatch(/banned-prose/);
  });

  it("rejects invented relationships between non-adjacent drawn cards", () => {
    const input: EditorialInput = { ...NATIVE, spreadId: "sentence-5", cardIds: [27, 24, 33, 25, 31] };
    const brief = buildEditorialBrief(input, 800);
    // Letter (pos 1) and Key (pos 3) are not adjacent in a five-card line.
    const result = validateEditorialResponse(
      {
        answer: "Communication opens over the coming weeks and the connection becomes warmer.",
        reading: "Letter and Key meet directly in this line, which is the central fact of the reading and points to a clear opening.",
      },
      brief,
    );
    expect(result.ok).toBe(false);
    expect(result.issues.join(" ")).toMatch(/invented-relationship/);
  });

  it("preserves safety and epistemic limits from the native reading", () => {
    const input: EditorialInput = {
      ...NATIVE,
      native: {
        answer:
          "This is a symbolic reading, not a medical assessment; health concerns belong with a doctor. It cannot establish another person's private thoughts.",
        reading: "The cards describe the quality of the connection rather than confirming another person's private thoughts.",
      },
    };
    const brief = buildEditorialBrief(input, 800);
    const missing = validateEditorialResponse(
      {
        answer: "The connection looks likely to open over the coming weeks and communication becomes easier.",
        reading: "Letter and Heart point toward a warmer exchange and Key closes with a clear opening in the bond.",
      },
      brief,
    );
    expect(missing.ok).toBe(false);
    expect(missing.issues.join(" ")).toMatch(/missing-symbolic-limit/);
  });
});

describe("editorial service: one call, cache, metrics and immediate fallback", () => {
  it("makes no provider call when disabled or killed", async () => {
    let calls = 0;
    process.env.EDITORIAL_AI_KILL_SWITCH = "true";
    const killed = await enhanceReadingWithEditorial(NATIVE, {
      fetchImpl: async () => {
        calls += 1;
        return completion();
      },
    });
    expect(calls).toBe(0);
    expect(killed.enhanced).toBe(false);
    expect(killed.fallback).toBe(true);
    expect(killed.reason).toBe("kill-switch");
    expect(killed.reading).toEqual(NATIVE.native);
  });

  it("sends one compact request with hard output limits and records usage and cost", async () => {
    const requests: { url: string; body: Record<string, unknown>; auth: string | null }[] = [];
    const result = await enhanceReadingWithEditorial(NATIVE, {
      fetchImpl: async (url, init) => {
        requests.push({
          url: String(url),
          body: JSON.parse(String(init?.body)) as Record<string, unknown>,
          auth: new Headers(init?.headers).get("Authorization"),
        });
        return completion();
      },
    });
    expect(requests).toHaveLength(1);
    expect(requests[0]!.url).toContain("/chat/completions");
    expect(requests[0]!.auth).toBe("Bearer test-key");
    expect(requests[0]!.body.model).toBe("deepseek-flash");
    const body = requests[0]!.body as { max_tokens: number; messages: { content: string }[] };
    expect(body.max_tokens).toBeLessThanOrEqual(200);
    expect((body as { thinking?: { type?: string } }).thinking).toEqual({ type: "disabled" });
    const promptTokens = estimateTokens(body.messages.map((m) => m.content).join("\n"));
    expect(promptTokens).toBeLessThanOrEqual(HARD_MAX_INPUT_TOKENS);
    expect(result.enhanced).toBe(true);
    expect(result.fallback).toBe(false);
    expect(result.reading.answer).toContain("Communication and emotional closeness");
    expect(result.meta?.inputTokens).toBe(612);
    expect(result.meta?.outputTokens).toBe(142);
    expect(result.meta?.estimatedCostUsd).toBeLessThan(0.0001);
    const summary = getEditorialMetrics();
    expect(summary.requests).toBe(1);
    expect(summary.totalTokens).toBe(754);
    expect(summary.estimatedCostUsd).toBeLessThan(0.0001);
  });

  it("caches identical requests and never calls the provider twice", async () => {
    let calls = 0;
    const fetchImpl = async () => {
      calls += 1;
      return completion();
    };
    const first = await enhanceReadingWithEditorial(NATIVE, { fetchImpl });
    const second = await enhanceReadingWithEditorial(NATIVE, { fetchImpl });
    expect(calls).toBe(1);
    expect(first.cached).toBe(false);
    expect(second.enhanced).toBe(true);
    expect(second.cached).toBe(true);
    expect(second.reading).toEqual(first.reading);
    expect(editorialCacheSize()).toBe(1);
    expect(getEditorialMetrics().cacheHits).toBe(1);
  });

  it("falls back immediately on provider failure, timeout or validation failure", async () => {
    const cases: { name: string; fetchImpl: typeof fetch; pattern: RegExp }[] = [
      {
        name: "http 500",
        fetchImpl: (async () => new Response("down", { status: 500 })) as unknown as typeof fetch,
        pattern: /provider-failure/,
      },
      {
        name: "network error",
        fetchImpl: (async () => {
          throw new Error("offline");
        }) as unknown as typeof fetch,
        pattern: /provider-failure/,
      },
      {
        name: "invalid json body",
        fetchImpl: (async () => new Response("not json", { status: 200 })) as unknown as typeof fetch,
        pattern: /provider-invalid-json/,
      },
      {
        name: "invalid content",
        fetchImpl: (async () => completion(JSON.stringify({ answer: "", reading: "x" }))) as unknown as typeof fetch,
        pattern: /validation-failed/,
      },
      {
        name: "invented card",
        fetchImpl: (async () =>
          completion(JSON.stringify({ answer: "Tower decides the outcome for you.", reading: "Letter, Heart and Key stay in view as the spread moves forward." }))) as unknown as typeof fetch,
        pattern: /validation-failed/,
      },
    ];
    for (const testCase of cases) {
      reset();
      const result = await enhanceReadingWithEditorial(NATIVE, { fetchImpl: testCase.fetchImpl });
      expect(result.enhanced, testCase.name).toBe(false);
      expect(result.fallback, testCase.name).toBe(true);
      expect(result.reason, testCase.name).toMatch(testCase.pattern);
      expect(result.reading, testCase.name).toEqual(NATIVE.native);
    }
  });

  it("does not double-call or cache a failed enhancement", async () => {
    let calls = 0;
    const fail = await enhanceReadingWithEditorial(NATIVE, {
      fetchImpl: async () => {
        calls += 1;
        return new Response("down", { status: 500 });
      },
    });
    expect(fail.fallback).toBe(true);
    expect(editorialCacheSize()).toBe(0);
    const ok = await enhanceReadingWithEditorial(NATIVE, {
      fetchImpl: async () => {
        calls += 1;
        return completion();
      },
    });
    expect(ok.enhanced).toBe(true);
    expect(calls).toBe(2);
  });
});
