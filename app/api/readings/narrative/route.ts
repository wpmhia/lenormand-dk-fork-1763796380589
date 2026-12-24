export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 20;

import { corsHeaders, handleCorsPreflight } from "@/lib/cors";
import { getClientIP, rateLimit, readBodyWithLimit, BodyTooLargeError } from "@/lib/rate-limit";
import { generateResultsNarrative } from "@/lib/results-narrative-service";

const TEXT_HEADERS = {
  "Content-Type": "text/plain; charset=utf-8",
  "Cache-Control": "private, no-store",
  ...corsHeaders,
};

export async function OPTIONS() {
  return handleCorsPreflight();
}

export async function POST(request: Request) {
  try {
    const limited = await rateLimit(getClientIP(request), 30, "results-narrative");
    if (!limited.success) {
      return new Response("Too many requests.", { status: 429, headers: TEXT_HEADERS });
    }

    let question = "";
    let findings = "";
    try {
      const parsed = JSON.parse(await readBodyWithLimit(request, 16_000)) as { question?: unknown; findings?: unknown };
      question = typeof parsed.question === "string" ? parsed.question.trim() : "";
      findings = typeof parsed.findings === "string" ? parsed.findings.trim() : "";
    } catch (error) {
      return new Response(
        error instanceof BodyTooLargeError ? "Request too large." : "Invalid request body.",
        { status: error instanceof BodyTooLargeError ? 413 : 400, headers: TEXT_HEADERS },
      );
    }
    if (!question || !findings) {
      return new Response("Missing question or findings.", { status: 400, headers: TEXT_HEADERS });
    }

    const result = await generateResultsNarrative({ question, findings }, { signal: request.signal });
    if (result.source !== "ai" || !result.answer) {
      console.error("[results-narrative] rewrite failed", {
        stage: "rewrite",
        reason: result.reason ?? "unknown",
        failureCategory: result.meta.failureCategory,
        model: result.meta.model,
        latencyMs: result.meta.latencyMs,
      });
      return new Response("Rewrite unavailable.", { status: 503, headers: TEXT_HEADERS });
    }

    return new Response(result.answer, { status: 200, headers: TEXT_HEADERS });
  } catch (error) {
    console.error("[results-narrative] route exception", {
      stage: "rewrite",
      errorName: error instanceof Error ? error.name : "unknown",
    });
    return new Response("Rewrite unavailable.", { status: 500, headers: TEXT_HEADERS });
  }
}
