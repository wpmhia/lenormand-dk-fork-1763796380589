export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 20;

import { z } from "zod";
import { corsHeaders, handleCorsPreflight } from "@/lib/cors";
import { getClientIP, rateLimit, readBodyWithLimit, BodyTooLargeError } from "@/lib/rate-limit";
import { interpretationPlanSchema } from "@/lib/interpretation/schema";
import { generateResultsNarrative } from "@/lib/results-narrative-service";
import type { SpreadId } from "@/lib/spread-definitions";

const requestSchema = z.object({
  spreadId: z.string().min(1),
  question: z.string().min(1).max(4000),
  cardIds: z.array(z.number().int().min(1).max(36)).min(1).max(36),
  significatorPreference: z.enum(["woman", "man", "both"]).optional(),
  plan: z.unknown(),
});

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
    const parsedRequest = requestSchema.safeParse(body);
    if (!parsedRequest.success) {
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

    const result = await generateResultsNarrative({
      spreadId: parsedRequest.data.spreadId as SpreadId,
      question: parsedRequest.data.question,
      cardIds: parsedRequest.data.cardIds,
      significatorPreference: parsedRequest.data.significatorPreference,
      analysis: parsedPlan.data.analysis as never,
      plan: parsedPlan.data as never,
    });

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
          reason: result.reason ?? "narrative-unavailable",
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
