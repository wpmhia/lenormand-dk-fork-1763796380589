export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 35;

import { z } from "zod";
import { corsHeaders, handleCorsPreflight } from "@/lib/cors";
import {
  BodyTooLargeError,
  getClientIP,
  rateLimit,
  readBodyWithLimit,
} from "@/lib/rate-limit";
import { SPREAD_IDS, getDefinition } from "@/lib/spread-definitions";
import { generateInterpretation } from "@/lib/interpretation/service";
import {
  INTERPRETATION_UNAVAILABLE_MESSAGE,
  type InterpretationRequest,
} from "@/lib/interpretation/types";

const requestSchema = z.object({
  spreadId: z.enum(SPREAD_IDS as [string, ...string[]]),
  question: z.string().trim().min(1).max(1000),
  originalQuestion: z.string().trim().max(1000).optional(),
  cardIds: z.array(z.number().int().min(1).max(36)).min(1).max(36),
  significatorPreference: z.enum(["woman", "man", "both"]).optional(),
});

export async function OPTIONS() {
  return handleCorsPreflight();
}

function json(body: unknown, status: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "private, no-store",
      ...corsHeaders,
    },
  });
}

export async function POST(request: Request) {
  try {
    const limited = await rateLimit(getClientIP(request), 20, "interpretation");
    if (!limited.success) {
      return json({ error: "Too many requests.", retryable: true }, 429);
    }

    let body: unknown;
    try {
      body = JSON.parse(await readBodyWithLimit(request, 12_000));
    } catch (error) {
      return json(
        {
          error: error instanceof BodyTooLargeError ? error.message : "Invalid JSON body",
          retryable: false,
        },
        error instanceof BodyTooLargeError ? 413 : 400,
      );
    }
    const parsed = requestSchema.safeParse(body);
    if (!parsed.success) {
      return json({ error: "Invalid interpretation request.", retryable: false }, 400);
    }
    const spreadId = parsed.data.spreadId as InterpretationRequest["spreadId"];
    const spread = getDefinition(spreadId);
    if (!spread || parsed.data.cardIds.length !== spread.cardCount) {
      return json({ error: "Cards do not match the selected spread.", retryable: false }, 400);
    }
    if (new Set(parsed.data.cardIds).size !== parsed.data.cardIds.length) {
      return json({ error: "A spread cannot contain the same card twice.", retryable: false }, 400);
    }

    const result = await generateInterpretation(
      {
        spreadId,
        question: parsed.data.question,
        originalQuestion: parsed.data.originalQuestion,
        cardIds: parsed.data.cardIds,
        significatorPreference: parsed.data.significatorPreference ?? "both",
      },
      { signal: request.signal },
    );

    if (!result.ok) {
      const invalid = result.failureCategory === "invalid-input";
      console.error("[interpretation] request failed", {
        stage: invalid ? "validation" : "provider",
        reason: result.reason,
        failureCategory: result.failureCategory,
        model: result.meta.model,
        providerCalled: result.meta.providerCalled,
        providerStatus: result.meta.providerStatus,
        finishReason: result.meta.finishReason,
        latencyMs: result.meta.latencyMs,
      });
      return json(
        {
          error: invalid ? "Invalid interpretation request." : INTERPRETATION_UNAVAILABLE_MESSAGE,
          retryable: !invalid,
          reason: result.reason,
          failureCategory: result.failureCategory,
        },
        invalid ? 400 : 503,
      );
    }

    return json(
      {
        source: result.value.source,
        readingSource: result.value.readingSource,
        answer: result.value.answer,
        reading: result.value.reading,
        model: result.value.meta.model,
        usage: result.value.usage,
        meta: result.value.meta,
      },
      200,
    );
  } catch (error) {
    console.error("[interpretation] route exception", {
      errorName: error instanceof Error ? error.name : "unknown",
    });
    return json(
      {
        error: INTERPRETATION_UNAVAILABLE_MESSAGE,
        retryable: true,
        reason: "route-exception",
      },
      500,
    );
  }
}
