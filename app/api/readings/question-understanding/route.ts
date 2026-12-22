export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 20;

import { z } from "zod";
import { corsHeaders, handleCorsPreflight } from "@/lib/cors";
import { readBodyWithLimit, BodyTooLargeError, rateLimit, getClientIP } from "@/lib/rate-limit";
import { normalizeQuestionWithDeepSeek, questionFailureKind } from "@/lib/question-understanding-service";
import { QUESTION_UNDERSTANDING_UNAVAILABLE_MESSAGE } from "@/lib/interpretation/question-understanding";

const requestSchema = z.object({
  question: z.string().min(1).max(4000),
  originalQuestion: z.string().max(4000).optional(),
  conversationContext: z.string().max(3000).optional(),
});

export async function OPTIONS() {
  return handleCorsPreflight();
}

export async function POST(request: Request) {
  try {
    const limited = await rateLimit(getClientIP(request), 20, "question-understanding");
    if (!limited.success) {
      return new Response(JSON.stringify({ error: "Too many requests.", retryable: true }), {
        status: 429,
        headers: { "Content-Type": "application/json", ...corsHeaders },
      });
    }

    let body: unknown;
    try {
      body = JSON.parse(await readBodyWithLimit(request, 8_000));
    } catch (error) {
      return new Response(
        JSON.stringify({ error: error instanceof BodyTooLargeError ? error.message : "Invalid JSON body" }),
        {
          status: error instanceof BodyTooLargeError ? 413 : 400,
          headers: { "Content-Type": "application/json", ...corsHeaders },
        },
      );
    }
    const parsed = requestSchema.safeParse(body);
    if (!parsed.success) {
      return new Response(JSON.stringify({ error: "Invalid question-understanding request." }), {
        status: 400,
        headers: { "Content-Type": "application/json", ...corsHeaders },
      });
    }

    const result = await normalizeQuestionWithDeepSeek(
      {
        question: parsed.data.question,
        originalQuestion: parsed.data.originalQuestion,
        conversationContext: parsed.data.conversationContext,
      },
      { signal: request.signal },
    );
    if (result.source !== "ai" || result.fallback) {
      const failureKind = questionFailureKind(result.meta?.failureCategory);
      console.error("[question-understanding] request failed", {
        stage: failureKind ?? "provider",
        failureKind,
        reason: result.reason ?? "unknown",
        failureCategory: result.meta?.failureCategory ?? null,
        issues: result.issues ?? [],
        providerStatus: result.meta?.providerStatus ?? null,
        finishReason: result.meta?.finishReason ?? null,
        validationFailed: Boolean(result.meta?.validationFailed),
        providerCalled: Boolean(result.meta?.providerCalled),
        model: result.meta?.model ?? null,
        latencyMs: result.meta?.latencyMs ?? null,
      });
      return new Response(
        JSON.stringify({
          source: "native-neutral",
          fallback: true,
          degraded: true,
          retryable: true,
          error: QUESTION_UNDERSTANDING_UNAVAILABLE_MESSAGE,
          failureKind,
          reason: result.reason ?? "unknown",
          failureCategory: result.meta?.failureCategory ?? null,
          providerCalled: Boolean(result.meta?.providerCalled),
          providerStatus: result.meta?.providerStatus ?? null,
          finishReason: result.meta?.finishReason ?? null,
          validationFailed: Boolean(result.meta?.validationFailed),
          model: result.meta?.model ?? null,
          issues: result.issues ?? result.meta?.issues ?? [],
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
    }
    return new Response(JSON.stringify(result), {
      status: 200,
      headers: {
        "Content-Type": "application/json",
        "Cache-Control": "private, no-store",
        ...corsHeaders,
      },
    });
  } catch (error) {
    console.error("[question-understanding] route exception", {
      stage: "transport",
      failureKind: "transport",
      errorName: error instanceof Error ? error.name : "unknown",
      message: (error instanceof Error ? error.message : String(error)).slice(0, 240),
    });
    return new Response(
      JSON.stringify({
        error: QUESTION_UNDERSTANDING_UNAVAILABLE_MESSAGE,
        retryable: true,
        failureKind: "transport",
        reason: "route-exception",
      }),
      {
        status: 500,
        headers: { "Content-Type": "application/json", ...corsHeaders },
      },
    );
  }
}
