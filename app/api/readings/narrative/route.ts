export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 20;

import { corsHeaders, handleCorsPreflight } from "@/lib/cors";
import { getClientIP, rateLimit, readBodyWithLimit, BodyTooLargeError } from "@/lib/rate-limit";
import { interpretationPlanSchema } from "@/lib/interpretation/schema";
import {
  narrativeRequestEnvelopeSchema,
  validateNarrativePlanConsistency,
  validateNarrativeRequestShape,
} from "@/lib/interpretation/narrative-request";
import { generateResultsNarrative } from "@/lib/results-narrative-service";

export async function OPTIONS() {
  return handleCorsPreflight();
}

export async function POST(request: Request) {
  try {
    const limited = await rateLimit(getClientIP(request), 30, "results-narrative");
    if (!limited.success) {
      return new Response(JSON.stringify({ error: "Too many requests.", retryable: true }), {
        status: 429,
        headers: { "Content-Type": "application/json", ...corsHeaders },
      });
    }

    let body: unknown;
    try {
      body = JSON.parse(await readBodyWithLimit(request, 250_000));
    } catch (error) {
      return new Response(
        JSON.stringify({ error: error instanceof BodyTooLargeError ? error.message : "Invalid JSON body" }),
        {
          status: error instanceof BodyTooLargeError ? 413 : 400,
          headers: { "Content-Type": "application/json", ...corsHeaders },
        },
      );
    }
    const parsedRequest = narrativeRequestEnvelopeSchema.safeParse(body);
    if (!parsedRequest.success) {
      return new Response(JSON.stringify({ error: "Invalid narrative request." }), {
        status: 400,
        headers: { "Content-Type": "application/json", ...corsHeaders },
      });
    }
    const shapeIssues = validateNarrativeRequestShape(parsedRequest.data);
    if (shapeIssues.length) {
      return new Response(JSON.stringify({ error: "Invalid narrative request." }), {
        status: 400,
        headers: { "Content-Type": "application/json", ...corsHeaders },
      });
    }
    const parsedPlan = interpretationPlanSchema.safeParse(parsedRequest.data.plan);
    if (!parsedPlan.success) {
      return new Response(JSON.stringify({ error: "Invalid interpretation plan." }), {
        status: 400,
        headers: { "Content-Type": "application/json", ...corsHeaders },
      });
    }
    const consistencyIssues = validateNarrativePlanConsistency(parsedPlan.data, parsedRequest.data);
    if (consistencyIssues.length) {
      console.error("[results-narrative] rejected inconsistent plan", {
        stage: "request-validation",
        issues: consistencyIssues.slice(0, 12),
      });
      return new Response(JSON.stringify({ error: "Invalid interpretation plan." }), {
        status: 400,
        headers: { "Content-Type": "application/json", ...corsHeaders },
      });
    }

    const result = await generateResultsNarrative(
      {
        spreadId: parsedRequest.data.spreadId,
        question: parsedRequest.data.question,
        cardIds: parsedRequest.data.cardIds,
        significatorPreference: parsedRequest.data.significatorPreference,
        analysis: parsedPlan.data.analysis,
        plan: parsedPlan.data,
      },
      { signal: request.signal },
    );

    if (result.source !== "ai" || !result.answer || !result.reading) {
      console.error("[results-narrative] generation failed", {
        stage: "narrative",
        failureKind: "narrative",
        reason: result.reason ?? "unknown",
        failureCategory: result.meta?.failureCategory ?? null,
        issues: result.issues ?? [],
        providerStatus: result.meta?.providerStatus ?? null,
        finishReason: result.meta?.finishReason ?? null,
        providerCalled: Boolean(result.meta?.providerCalled),
        model: result.meta?.model ?? null,
        latencyMs: result.meta?.latencyMs ?? null,
      });
      return new Response(
        JSON.stringify({
          error: "Narrative generation unavailable.",
          retryable: true,
          source: result.source,
          fallback: true,
          reason: result.reason ?? "narrative-unavailable",
          failureCategory: result.meta?.failureCategory ?? null,
          providerCalled: Boolean(result.meta?.providerCalled),
          providerStatus: result.meta?.providerStatus ?? null,
          finishReason: result.meta?.finishReason ?? null,
          model: result.meta?.model ?? null,
          issues: result.issues ?? [],
        }),
        {
        status: 503,
        headers: {
          "Content-Type": "application/json",
          "Cache-Control": "private, no-store",
          ...corsHeaders,
        },
      });
    }

    return new Response(
      JSON.stringify({
        source: "ai",
        answer: result.answer,
        reading: result.reading,
        meta: result.meta,
      }),
      {
        status: 200,
        headers: {
          "Content-Type": "application/json",
          "Cache-Control": "private, no-store",
          ...corsHeaders,
        },
      },
    );
  } catch (error) {
    console.error("[results-narrative] route exception", {
      stage: "narrative",
      failureKind: "narrative",
      errorName: error instanceof Error ? error.name : "unknown",
      message: (error instanceof Error ? error.message : String(error)).slice(0, 240),
    });
    return new Response(
      JSON.stringify({ error: "Narrative generation unavailable.", retryable: true, reason: "route-exception" }),
      {
        status: 500,
        headers: { "Content-Type": "application/json", ...corsHeaders },
      },
    );
  }
}
