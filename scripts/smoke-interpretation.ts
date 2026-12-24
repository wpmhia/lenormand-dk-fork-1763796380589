import { createHash, randomInt } from "node:crypto";

/**
 * Deployment smoke test: makes one real DeepSeek interpretation call through the running app.
 * No provider credentials or mocks are used. The synthetic question is never printed.
 */
const baseUrl = (process.env.SMOKE_BASE_URL ?? "http://localhost:4000").replace(/\/+$/, "");
const timeoutMs = Number(process.env.SMOKE_TIMEOUT_MS ?? 30000);
const plants = ["basil", "rosemary", "lavender", "lemon tree", "mint", "tomato", "fig", "sage"];
const places = ["kitchen windowsill", "balcony", "shared garden", "courtyard", "greenhouse", "porch"];
const goals = ["settle in", "start growing", "recover", "put out leaves", "take root", "open buds"];

function pick<T>(items: readonly T[]): T {
  return items[randomInt(items.length)]!;
}

async function main() {
  const question = `Will my ${pick(plants)} on the ${pick(places)} ${pick(goals)} this month?`;
  const questionHash = createHash("sha256").update(question).digest("hex").slice(0, 12);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  let response: Response;
  try {
    response = await fetch(`${baseUrl}/api/readings/interpretation`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        spreadId: "sentence-3",
        question,
        cardIds: [24, 21, 33],
      }),
      cache: "no-store",
      signal: controller.signal,
    });
  } catch (error) {
    const name = error instanceof Error ? error.name : "unknown";
    console.error(
      JSON.stringify({
        ok: false,
        target: baseUrl,
        questionHash,
        diagnosis: name === "AbortError" || name === "TimeoutError" ? "timeout" : "network-failure",
      }),
    );
    process.exitCode = 1;
    return;
  } finally {
    clearTimeout(timer);
  }

  let body: Record<string, unknown>;
  try {
    body = (await response.json()) as Record<string, unknown>;
  } catch {
    console.error(JSON.stringify({ ok: false, target: baseUrl, httpStatus: response.status, diagnosis: "invalid-json" }));
    process.exitCode = 1;
    return;
  }
  const meta = (body.meta ?? {}) as Record<string, unknown>;
  const success =
    response.ok &&
    body.source === "deepseek" &&
    typeof body.answer === "string" &&
    body.answer.trim().length > 0 &&
    typeof body.reading === "string" &&
    body.reading.trim().length > 0 &&
    meta.providerCalled === true &&
    meta.providerStatus === 200 &&
    meta.finishReason !== "length" &&
    meta.finishReason !== "max_tokens";
  console.log(
    JSON.stringify({
      ok: success,
      target: baseUrl,
      questionHash,
      httpStatus: response.status,
      source: body.source ?? null,
      providerCalled: meta.providerCalled ?? false,
      providerStatus: meta.providerStatus ?? null,
      finishReason: meta.finishReason ?? null,
      model: body.model ?? null,
      reason: body.reason ?? null,
      failureCategory: body.failureCategory ?? null,
    }),
  );
  if (!success) process.exitCode = 1;
}

main().catch((error) => {
  console.error(
    JSON.stringify({
      ok: false,
      target: baseUrl,
      diagnosis: "smoke-script-error",
      errorName: error instanceof Error ? error.name : "unknown",
    }),
  );
  process.exitCode = 1;
});
