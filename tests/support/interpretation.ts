import type { Page } from "@playwright/test";

export const DEFAULT_READING =
  "The cards are read together in their spread positions and in the context of the question.";

export function interpretationPayload(
  answer = "The cards support a measured yes.",
  reading = DEFAULT_READING,
) {
  return {
    source: "deepseek",
    readingSource: "deterministic",
    answer,
    reading,
    model: "deepseek-flash",
    usage: {
      inputTokens: 1000,
      cachedInputTokens: 800,
      uncachedInputTokens: 200,
      outputTokens: 120,
    },
    meta: {
      model: "deepseek-flash",
      providerCalled: true,
      providerStatus: 200,
      failureCategory: null,
      finishReason: "stop",
      latencyMs: 120,
      peakPeriod: false,
      estimatedCostUsd: 0.0001,
    },
  };
}

export async function mockInterpretation(
  page: Page,
  options: {
    answer?: string | ((body: { question: string; [key: string]: unknown }) => string);
    reading?: string | ((body: { question: string; [key: string]: unknown }) => string);
    delayMs?: number;
    onRequest?: (body: { question: string; [key: string]: unknown }) => void;
  } = {},
) {
  await page.route("**/api/readings/interpretation", async (route) => {
    const body = route.request().postDataJSON() as { question: string; [key: string]: unknown };
    options.onRequest?.(body);
    if (options.delayMs) {
      await new Promise((resolve) => setTimeout(resolve, options.delayMs));
    }
    const answer =
      typeof options.answer === "function"
        ? options.answer(body)
        : options.answer ?? "The cards support a measured yes.";
    const reading =
      typeof options.reading === "function"
        ? options.reading(body)
        : options.reading ?? DEFAULT_READING;
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(interpretationPayload(answer, reading)),
    });
  });
}
