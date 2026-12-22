import { createHash, randomInt } from "node:crypto";

/**
 * Deployment smoke test: makes one REAL, uncached DeepSeek question-understanding call
 * through the running application. No provider mocks and no direct provider credentials
 * are used here. The synthetic question is never printed; only a short hash is logged.
 */
const baseUrl = (process.env.SMOKE_BASE_URL ?? "http://localhost:4000").replace(/\/+$/, "");
const timeoutMs = Number(process.env.SMOKE_TIMEOUT_MS ?? 25_000);
const maxAttempts = 4;

const plants = ["basil seedlings", "rosemary cuttings", "lavender pots", "lemon tree", "mint plants", "tomato vines", "fig tree", "sage pots"];
const places = ["kitchen windowsill", "sunny balcony", "shared garden", "south courtyard", "greenhouse", "glass porch", "allotment bed", "front step"];
const moments = ["after a cold night", "after a week of rain", "after being repotted", "after moving into brighter light", "after a dry spell", "after a windy afternoon"];
const goals = ["settle in", "start growing again", "recover their strength", "put out new leaves", "take root", "open their first buds"];

type ResultEnvelope = {
  source?: string;
  fallback?: boolean;
  degraded?: boolean;
  cached?: boolean;
  error?: string;
  reason?: string;
  failureKind?: string;
  issues?: string[];
  normalizedQuestion?: string;
  providerCalled?: boolean;
  providerStatus?: number | null;
  model?: string | null;
  failureCategory?: string | null;
  failureKind?: string | null;
  finishReason?: string | null;
  validationFailed?: boolean;
  issues?: string[];
  meta?: {
    providerCalled?: boolean;
    providerStatus?: number | null;
    model?: string | null;
    failureCategory?: string | null;
    failureKind?: string | null;
    finishReason?: string | null;
    validationFailed?: boolean;
    inputTokens?: number;
    outputTokens?: number;
    latencyMs?: number;
    reason?: string | null;
    issues?: string[];
  };
};

function pick<T>(items: readonly T[]): T {
  return items[randomInt(items.length)]!;
}

function makeQuestion(): string {
  return `Will my ${pick(plants)} on the ${pick(places)} ${pick(moments)} and still ${pick(goals)} this month?`;
}

function diagnose(body: ResultEnvelope) {
  const meta = body.meta ?? {};
  const reason = body.reason ?? meta.reason ?? null;
  const status = meta.providerStatus ?? body.providerStatus ?? null;
  const category = meta.failureCategory ?? body.failureCategory ?? meta.failureKind ?? body.failureKind ?? null;
  let diagnosis = "unknown";
  if (reason === "kill-switch" || reason === "disabled" || reason === "missing-api-key" || reason === "fetch-unavailable") {
    diagnosis = "configuration";
  } else if (category === "provider-auth" || status === 401 || status === 403) {
    diagnosis = "invalid-credentials";
  } else if (status === 402) {
    diagnosis = "provider-balance";
  } else if (category === "provider-rate-limit" || status === 429) {
    diagnosis = "rate-limiting";
  } else if (category === "timeout" || reason === "timeout") {
    diagnosis = "timeout";
  } else if (category === "network-error") {
    diagnosis = "network-failure";
  } else if (category === "output-truncated" || meta.finishReason === "length" || meta.finishReason === "max_tokens") {
    diagnosis = "truncated-response";
  } else if (
    category === "schema-validation" ||
    category === "provider-invalid-json" ||
    category === "empty-response" ||
    meta.validationFailed
  ) {
    diagnosis = "schema-validation";
  } else if (category === "provider-unavailable" || category === "provider-request" || category === "provider-http-error" || (status !== null && status >= 500)) {
    diagnosis = "provider-unavailable";
  }
  return {
    diagnosis,
    reason,
    failureKind: body.failureKind ?? meta.failureKind ?? null,
    failureCategory: meta.failureCategory ?? body.failureCategory ?? null,
    providerStatus: status,
    finishReason: meta.finishReason ?? body.finishReason ?? null,
    validationFailed: Boolean(meta.validationFailed ?? body.validationFailed),
    issues: body.issues ?? meta.issues ?? [],
    providerCalled: Boolean(meta.providerCalled ?? body.providerCalled),
    model: meta.model ?? null,
  };
}

async function main() {
  let last: { body: ResultEnvelope; questionHash: string; cached: boolean } | null = null;
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    const question = makeQuestion();
    const questionHash = createHash("sha256").update(question).digest("hex").slice(0, 12);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    let response: Response;
    try {
      response = await fetch(`${baseUrl}/api/readings/question-understanding`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question }),
        cache: "no-store",
        signal: controller.signal,
      });
    } catch (error) {
      clearTimeout(timer);
      const name = error instanceof Error ? error.name : "unknown";
      const timedOut = name === "AbortError" || name === "TimeoutError";
      console.error(JSON.stringify({
        ok: false,
        target: baseUrl,
        attempt,
        questionHash,
        diagnosis: timedOut ? "timeout" : "network-failure",
        errorName: name,
      }));
      process.exitCode = 1;
      return;
    } finally {
      clearTimeout(timer);
    }

    let body: ResultEnvelope;
    try {
      body = (await response.json()) as ResultEnvelope;
    } catch {
      console.error(JSON.stringify({
        ok: false,
        target: baseUrl,
        attempt,
        questionHash,
        httpStatus: response.status,
        diagnosis: response.ok ? "invalid-response-json" : "http-error",
      }));
      process.exitCode = 1;
      return;
    }

    const meta = body.meta ?? {};
    if (body.cached === true) {
      last = { body, questionHash, cached: true };
      continue;
    }

    const success =
      response.ok &&
      body.source === "ai" &&
      body.fallback !== true &&
      body.degraded !== true &&
      meta.providerCalled === true &&
      meta.providerStatus === 200 &&
      !meta.failureCategory &&
      meta.finishReason !== "length" &&
      meta.finishReason !== "max_tokens" &&
      Boolean(body.normalizedQuestion);

    const summary = {
      ok: success,
      target: baseUrl,
      attempt,
      questionHash,
      httpStatus: response.status,
      source: body.source ?? null,
      cached: false,
      providerCalled: meta.providerCalled ?? false,
      model: meta.model ?? null,
      providerStatus: meta.providerStatus ?? null,
      finishReason: meta.finishReason ?? null,
      outputTokens: meta.outputTokens ?? null,
      latencyMs: meta.latencyMs ?? null,
      normalizedQuestionPresent: Boolean(body.normalizedQuestion),
      ...(success ? {} : diagnose(body)),
    };
    console.log(JSON.stringify(summary));
    if (!success) process.exitCode = 1;
    return;
  }

  console.error(JSON.stringify({
    ok: false,
    target: baseUrl,
    diagnosis: "cache-collision",
    detail: "Could not obtain an uncached question after retries.",
    lastQuestionHash: last?.questionHash ?? null,
  }));
  process.exitCode = 1;
}

main().catch((error) => {
  console.error(JSON.stringify({
    ok: false,
    target: baseUrl,
    diagnosis: "smoke-script-error",
    errorName: error instanceof Error ? error.name : "unknown",
  }));
  process.exitCode = 1;
});
