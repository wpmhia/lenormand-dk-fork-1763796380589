import { describe, expect, it } from "vitest";
import { readInterpretationConfig } from "@/lib/interpretation/config";
import { generateInterpretation } from "@/lib/interpretation/service";

const config = readInterpretationConfig({
  DEEPSEEK_API_KEY: "test-key",
  DEEPSEEK_MODEL: "deepseek-flash",
});

function providerResponse(
  content: string,
  usage = { prompt_tokens: 1000, completion_tokens: 80, prompt_cache_hit_tokens: 900, prompt_cache_miss_tokens: 100 },
  finishReason = "stop",
) {
  return new Response(
    JSON.stringify({
      choices: [{ message: { content }, finish_reason: finishReason }],
      usage,
    }),
    { status: 200, headers: { "Content-Type": "application/json" } },
  );
}

const input = {
  spreadId: "sentence-3" as const,
  question: "Will my relationship improve?",
  cardIds: [24, 21, 33],
};

describe("D interpretation service: one provider call, no repair/fallback", () => {
  it("makes exactly one provider call and returns complete Answer + Reading in the question language", async () => {
    const bodies: Record<string, unknown>[] = [];
    const result = await generateInterpretation(
      { ...input, question: "Zal mijn relatie verbeteren?" },
      {
        config,
        fetchImpl: (async (_url, init) => {
          bodies.push(JSON.parse(String(init?.body ?? "{}")));
          return providerResponse("Answer: Ja, met voorwaarden.\n\nExplanation: Hart ontmoet Berg, dan Sleutel.");
        }) as typeof fetch,
      },
    );

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(bodies).toHaveLength(1);
    expect(result.value.answer).toBe("Ja, met voorwaarden.");
    expect(result.value.reading).toBe("Hart ontmoet Berg, dan Sleutel.");
    expect(result.value.usage).toEqual({
      inputTokens: 1000,
      cachedInputTokens: 900,
      uncachedInputTokens: 100,
      outputTokens: 80,
    });
    expect(JSON.stringify(bodies[0]?.messages)).toContain("Zal mijn relatie verbeteren?");
    expect(JSON.stringify(bodies[0]?.messages)).toContain("Heart, Mountain, Key");
    expect(bodies[0]?.max_tokens).toBe(240);
  });

  it("handles both cold (uncached) and warm (cached) usage without changing behaviour", async () => {
    const cold = await generateInterpretation(input, {
      config,
      fetchImpl: (async () =>
        providerResponse(
          "Answer: Yes.\n\nExplanation: Heart to Key.",
          { prompt_tokens: 1000, completion_tokens: 70, prompt_cache_hit_tokens: 0, prompt_cache_miss_tokens: 1000 },
        )) as typeof fetch,
    });
    const warm = await generateInterpretation(input, {
      config,
      fetchImpl: (async () =>
        providerResponse(
          "Answer: Yes.\n\nExplanation: Heart to Key.",
          { prompt_tokens: 1000, completion_tokens: 70, prompt_cache_hit_tokens: 900, prompt_cache_miss_tokens: 100 },
        )) as typeof fetch,
    });
    expect(cold.ok && warm.ok).toBe(true);
    if (!cold.ok || !warm.ok) return;
    expect(cold.value.usage.cachedInputTokens).toBe(0);
    expect(cold.value.usage.uncachedInputTokens).toBe(1000);
    expect(warm.value.usage.cachedInputTokens).toBe(900);
    expect(warm.value.usage.uncachedInputTokens).toBe(100);
    expect(warm.value.meta.estimatedCostUsd).toBeLessThan(cold.value.meta.estimatedCostUsd);
  });

  it("supports concurrent requests without cross-contamination", async () => {
    const questions = ["Q one?", "Q two?", "Q three?", "Q four?"];
    const results = await Promise.all(
      questions.map((question) =>
        generateInterpretation(
          { ...input, question },
          {
            config,
            fetchImpl: (async (_url, init) => {
              const body = JSON.parse(String(init?.body ?? "{}"));
              const prompt = JSON.stringify(body.messages);
              const index = questions.findIndex((q) => prompt.includes(q));
              await new Promise((resolve) => setTimeout(resolve, 4 - index));
              return providerResponse(`Answer: Answer ${index + 1}.\n\nExplanation: Explanation ${index + 1}.`);
            }) as typeof fetch,
          },
        ),
      ),
    );
    expect(results.every((result) => result.ok)).toBe(true);
    results.forEach((result, index) => {
      expect(result.ok && result.value.answer).toBe(`Answer ${index + 1}.`);
      expect(result.ok && result.value.reading).toBe(`Explanation ${index + 1}.`);
    });
  });

  it("returns explicit provider failures with one attempt and no fallback", async () => {
    let calls = 0;
    const result = await generateInterpretation(input, {
      config,
      fetchImpl: (async () => {
        calls += 1;
        return new Response("unavailable", { status: 503 });
      }) as typeof fetch,
    });
    expect(calls).toBe(1);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.failureCategory).toBe("provider-unavailable");
    expect(result.meta.providerCalled).toBe(true);
  });

  it("treats truncated and structurally incomplete output as failures", async () => {
    for (const [content, finishReason] of [
      ["Answer: partial", "stop"],
      ["Answer: partial...", "length"],
      ["Answer: full.\n\nExplanation:", "stop"],
    ] as const) {
      let calls = 0;
      const result = await generateInterpretation(input, {
        config,
        fetchImpl: (async () => {
          calls += 1;
          return providerResponse(content, undefined, finishReason);
        }) as typeof fetch,
      });
      expect(calls).toBe(1);
      expect(result.ok).toBe(false);
    }
  });

  it("does not call the provider when empty, disabled or invalid", async () => {
    let calls = 0;
    const fetchImpl = (async () => {
      calls += 1;
      return providerResponse("Answer: X.\n\nExplanation: Y.");
    }) as typeof fetch;
    const empty = await generateInterpretation({ ...input, question: "  " }, { config, fetchImpl });
    const disabled = await generateInterpretation(input, {
      config: readInterpretationConfig({ DEEPSEEK_API_KEY: "test", INTERPRETATION_KILL_SWITCH: "true" }),
      fetchImpl,
    });
    const invalid = await generateInterpretation(
      { ...input, cardIds: [24, 21] },
      { config, fetchImpl },
    );
    expect(empty.ok || disabled.ok || invalid.ok).toBe(false);
    expect(calls).toBe(0);
    expect(!disabled.ok && disabled.meta.providerCalled).toBe(false);
  });

  it("surfaces network errors without retrying", async () => {
    let calls = 0;
    const result = await generateInterpretation(input, {
      config,
      fetchImpl: (async () => {
        calls += 1;
        throw new TypeError("network down");
      }) as typeof fetch,
    });
    expect(calls).toBe(1);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.failureCategory).toBe("network-error");
  });
});
