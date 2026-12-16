export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 20;

import { z } from "zod";
import { corsHeaders, handleCorsPreflight } from "@/lib/cors";
import { readBodyWithLimit, BodyTooLargeError, rateLimit, getClientIP } from "@/lib/rate-limit";
import { readEditorialConfig } from "@/lib/editorial/config";
import { normalizeQuestionWithDeepSeek } from "@/lib/editorial/question-understanding";

const requestSchema = z.object({
  question: z.string().min(1).max(1000),
});

export async function OPTIONS() {
  return handleCorsPreflight();
}

export async function POST(request: Request) {
  try {
    const config = readEditorialConfig();
    if (config.enabled) {
      const limited = await rateLimit(getClientIP(request), 20, "question-understanding");
      if (!limited.success) {
        return new Response(JSON.stringify({ error: "Too many requests." }), {
          status: 429,
          headers: { "Content-Type": "application/json", ...corsHeaders },
        });
      }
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

    const result = await normalizeQuestionWithDeepSeek({ question: parsed.data.question });
    return new Response(JSON.stringify(result), {
      status: 200,
      headers: {
        "Content-Type": "application/json",
        "Cache-Control": "private, no-store",
        ...corsHeaders,
      },
    });
  } catch (error) {
    console.error("question understanding route failed", {
      message: error instanceof Error ? error.message : String(error),
    });
    return new Response(JSON.stringify({ error: "Question understanding unavailable." }), {
      status: 500,
      headers: { "Content-Type": "application/json", ...corsHeaders },
    });
  }
}
