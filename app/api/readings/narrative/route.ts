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

    let answer = "";
    try {
      answer = (await readBodyWithLimit(request, 16_000)).trim();
    } catch (error) {
      return new Response(
        error instanceof BodyTooLargeError ? "Answer too large." : "Invalid request body.",
        { status: error instanceof BodyTooLargeError ? 413 : 400, headers: TEXT_HEADERS },
      );
    }
    if (!answer) {
      return new Response("Missing native Answer.", { status: 400, headers: TEXT_HEADERS });
    }

    const result = await generateResultsNarrative({ answer }, { signal: request.signal });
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
