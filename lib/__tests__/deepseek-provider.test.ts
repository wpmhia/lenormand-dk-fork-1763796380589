import { describe, expect, it, vi } from "vitest";
import {
  callDeepSeekChat,
  classifyProviderHttpStatus,
  providerTransportFailure,
} from "@/lib/deepseek-provider";

const config = {
  apiKey: "test-key",
  baseUrl: "https://api.deepseek.com",
  model: "deepseek-flash",
  thinking: "disabled" as const,
};

const request = (fetchImpl: typeof fetch, overrides: Partial<Parameters<typeof callDeepSeekChat>[0]> = {}) =>
  callDeepSeekChat({
    config,
    systemPrompt: "system",
    userPrompt: "user",
    maxOutputTokens: 700,
    timeoutMs: 100,
    temperature: 0,
    fetchImpl,
    ...overrides,
  });

describe("shared DeepSeek provider transport", () => {
  it("classifies all diagnostic HTTP categories distinctly", () => {
    expect(classifyProviderHttpStatus(401)).toEqual({ failureCategory: "provider-auth", reason: "provider-auth" });
    expect(classifyProviderHttpStatus(403)).toEqual({ failureCategory: "provider-auth", reason: "provider-auth" });
    expect(classifyProviderHttpStatus(402)).toEqual({ failureCategory: "provider-balance", reason: "provider-balance" });
    expect(classifyProviderHttpStatus(429)).toEqual({ failureCategory: "provider-rate-limit", reason: "provider-rate-limit" });
    expect(classifyProviderHttpStatus(503)).toEqual({ failureCategory: "provider-unavailable", reason: "provider-failure" });
    expect(classifyProviderHttpStatus(400)).toEqual({ failureCategory: "provider-request", reason: "provider-failure" });
    expect(providerTransportFailure(new Error("network"), false)).toEqual({
      failureCategory: "network-error",
      reason: "provider-failure",
    });
    expect(providerTransportFailure(Object.assign(new Error("abort"), { name: "AbortError" }), false)).toEqual({
      failureCategory: "timeout",
      reason: "timeout",
    });
  });

  it.each([
    [401, "provider-auth"],
    [402, "provider-balance"],
    [429, "provider-rate-limit"],
    [503, "provider-unavailable"],
  ] as const)("returns safe metrics for HTTP %i (%s)", async (status, category) => {
    const result = await request(async () => new Response("{}", { status }));
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.failureCategory).toBe(category);
      expect(result.metrics.providerCalled).toBe(true);
      expect(result.metrics.providerStatus).toBe(status);
    }
  });

  it("returns one JSON-object request with disabled thinking and parses usage", async () => {
    let sent: Record<string, unknown> | null = null;
    const result = await request(async (_url, init) => {
      sent = JSON.parse(String(init?.body)) as Record<string, unknown>;
      return new Response(JSON.stringify({
        choices: [{ message: { content: "{\"ok\":true}" }, finish_reason: "stop" }],
        usage: { prompt_tokens: 120, completion_tokens: 40 },
      }), { status: 200, headers: { "Content-Type": "application/json" } });
    }, { jsonObjectMode: true, temperature: 0.4 });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.content).toBe("{\"ok\":true}");
      expect(result.metrics).toMatchObject({
        providerCalled: true,
        providerStatus: 200,
        inputTokens: 120,
        outputTokens: 40,
        finishReason: "stop",
      });
    }
    expect(sent).toMatchObject({
      model: "deepseek-flash",
      thinking: { type: "disabled" },
      stream: false,
      temperature: 0.4,
      max_tokens: 700,
      response_format: { type: "json_object" },
    });
  });

  it("distinguishes malformed provider JSON from a valid envelope with invalid contract content", async () => {
    const malformed = await request(async () => new Response("<html>bad gateway</html>", { status: 200 }));
    expect(malformed.ok).toBe(false);
    if (!malformed.ok) {
      expect(malformed.reason).toBe("provider-invalid-json");
      expect(malformed.failureCategory).toBe("provider-invalid-json");
    }
    const envelope = await request(async () => new Response(JSON.stringify({
      choices: [{ message: { content: "not-json" }, finish_reason: "stop" }],
    }), { status: 200 }));
    expect(envelope.ok).toBe(true);
    if (envelope.ok) expect(envelope.content).toBe("not-json");
  });

  it("keeps the timeout active while reading a stalled response body", async () => {
    const result = await request((async (_url, init) => {
      const signal = init?.signal as AbortSignal;
      return {
        ok: true,
        status: 200,
        text: () =>
          new Promise<string>((_resolve, reject) => {
            signal.addEventListener("abort", () => {
              reject(Object.assign(new Error("aborted"), { name: "AbortError" }));
            });
          }),
      } as unknown as Response;
    }) as typeof fetch, { timeoutMs: 10 });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.reason).toBe("timeout");
      expect(result.failureCategory).toBe("timeout");
      expect(result.metrics.providerStatus).toBe(200);
    }
  });
});
