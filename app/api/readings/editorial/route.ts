export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 20;

import { z } from "zod";
import { corsHeaders, handleCorsPreflight } from "@/lib/cors";
import { getDefinition } from "@/lib/spread-definitions";
import { SPREAD_IDS } from "@/lib/spread-definitions";
import { QUESTION_SUBJECTS, QUESTION_INTENTS } from "@/lib/interpretation/schema";
import { readBodyWithLimit, BodyTooLargeError, rateLimit, getClientIP } from "@/lib/rate-limit";
import { editorialStatus } from "@/lib/editorial/config";
import { enhanceReadingWithEditorial } from "@/lib/editorial/service";
import type { EditorialInput } from "@/lib/editorial/types";

const requestSchema = z.object({
  question: z.string().max(1000),
  spreadId: z.enum(SPREAD_IDS as [string, ...string[]]),
  cardIds: z.array(z.number().int().min(1).max(36)).min(1).max(36),
  significatorPreference: z.enum(["woman", "man", "both"]).optional(),
  native: z.object({
    answer: z.string().min(1).max(16000),
    reading: z.string().min(1).max(60000),
    direction: z.string().max(40).optional(),
    subjects: z.array(z.string().max(40)).max(20).optional(),
    intents: z.array(z.string().max(40)).max(20).optional(),
    temporalContext: z.string().max(200).nullable().optional(),
    timeframe: z.string().max(120).nullable().optional(),
  }),
  focus: z
    .object({
      subject: z.string().max(40).optional(),
      intent: z.string().max(40).optional(),
    })
    .nullable()
    .optional(),
  understanding: z
    .object({
      normalizedQuestion: z.string().min(1).max(320),
      subject: z.enum(QUESTION_SUBJECTS as unknown as [string, ...string[]]).nullable().optional(),
      subjects: z.array(z.enum(QUESTION_SUBJECTS as unknown as [string, ...string[]])).max(10).optional(),
      intent: z.enum(QUESTION_INTENTS as unknown as [string, ...string[]]).nullable().optional(),
      intents: z.array(z.enum(QUESTION_INTENTS as unknown as [string, ...string[]])).max(10).optional(),
      temporalContext: z.string().max(200).nullable().optional(),
      timeframe: z.string().max(120).nullable().optional(),
      requestedAnswerType: z.string().max(40).nullable().optional(),
      temporalOrientation: z.string().max(40).nullable().optional(),
      referencedEvents: z.array(z.string().max(160)).max(6).optional(),
      implicitSubjects: z.array(z.enum(QUESTION_SUBJECTS as unknown as [string, ...string[]])).max(10).optional(),
      embeddedAssumptions: z.array(z.string().max(160)).max(6).optional(),
      unresolvedAmbiguities: z.array(z.string().max(160)).max(6).optional(),
      missingInformation: z.array(z.string().max(160)).max(6).optional(),
      semanticConfidence: z.number().min(0).max(1).optional(),
      uncertain: z.boolean().optional(),
    })
    .nullable()
    .optional(),
});

export async function OPTIONS() {
  return handleCorsPreflight();
}

export async function GET() {
  return new Response(JSON.stringify(editorialStatus()), {
    status: 200,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "private, no-cache, no-store",
      ...corsHeaders,
    },
  });
}

export async function POST(request: Request) {
  const config = editorialStatus();
  try {
    const limited = await rateLimit(getClientIP(request), 15, "editorial");
    if (!limited.success) {
      return new Response(JSON.stringify({ error: "Too many requests." }), {
        status: 429,
        headers: { "Content-Type": "application/json", ...corsHeaders },
      });
    }

    let raw: string;
    try {
      raw = await readBodyWithLimit(request, 90_000);
    } catch (error) {
      return new Response(
        JSON.stringify({ error: error instanceof BodyTooLargeError ? error.message : "Invalid JSON body" }),
        {
          status: error instanceof BodyTooLargeError ? 413 : 400,
          headers: { "Content-Type": "application/json", ...corsHeaders },
        },
      );
    }

    if (!config.enabled) {
      let body: Partial<EditorialInput> | null = null;
      try {
        body = (raw ? JSON.parse(raw) : null) as Partial<EditorialInput> | null;
      } catch {
        body = null;
      }
      const native = body?.native && typeof body.native.answer === "string" && typeof body.native.reading === "string"
        ? { answer: body.native.answer, reading: body.native.reading }
        : { answer: "", reading: "" };
      return new Response(
        JSON.stringify({
          enhanced: false,
          source: "native",
          reading: native,
          fallback: true,
          cached: false,
          reason: config.killSwitch ? "kill-switch" : config.hasApiKey ? "flag-disabled" : "missing-api-key",
        }),
        {
          status: 200,
          headers: { "Content-Type": "application/json", "Cache-Control": "private, no-store", ...corsHeaders },
        },
      );
    }

    let body: unknown;
    try {
      body = raw ? JSON.parse(raw) : null;
    } catch {
      return new Response(
        JSON.stringify({ error: "Invalid JSON body" }),
        {
          status: 400,
          headers: { "Content-Type": "application/json", ...corsHeaders },
        },
      );
    }

    const parsed = requestSchema.safeParse(body);
    if (!parsed.success) {
      return new Response(JSON.stringify({ error: "Invalid editorial request." }), {
        status: 400,
        headers: { "Content-Type": "application/json", ...corsHeaders },
      });
    }

    const data = parsed.data;
    const definition = getDefinition(data.spreadId);
    const uniqueCards = new Set(data.cardIds);
    if (!definition || uniqueCards.size !== data.cardIds.length || definition.cardCount !== data.cardIds.length) {
      return new Response(JSON.stringify({ error: "Cards do not match the selected spread." }), {
        status: 400,
        headers: { "Content-Type": "application/json", ...corsHeaders },
      });
    }

    const result = await enhanceReadingWithEditorial({
      question: data.question,
      spreadId: data.spreadId as EditorialInput["spreadId"],
      cardIds: data.cardIds,
      significatorPreference: data.significatorPreference,
      native: data.native,
      focus: data.focus,
      understanding: data.understanding as never,
    });

    return new Response(JSON.stringify(result), {
      status: 200,
      headers: {
        "Content-Type": "application/json",
        "Cache-Control": "private, no-store",
        ...corsHeaders,
      },
    });
  } catch (error) {
    console.error("editorial route failed", {
      message: error instanceof Error ? error.message : String(error),
    });
    return new Response(JSON.stringify({ error: "Editorial enhancement unavailable." }), {
      status: 500,
      headers: { "Content-Type": "application/json", ...corsHeaders },
    });
  }
}
