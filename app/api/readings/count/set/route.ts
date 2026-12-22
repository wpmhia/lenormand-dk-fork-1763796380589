export const runtime = "nodejs";

import { timingSafeEqual } from "node:crypto";
import {
  setReadingCount,
  CounterDecreaseError,
  CounterUnavailableError,
} from "@/lib/counter";
import { getEnv } from "@/lib/env";
import { corsHeaders, handleCorsPreflight } from "@/lib/cors";
import { readBodyWithLimit, BodyTooLargeError, rateLimit, getClientIP } from "@/lib/rate-limit";

export async function OPTIONS() {
  return handleCorsPreflight();
}

const ADMIN_TOKEN = getEnv("ADMIN_API_TOKEN");

/**
 * Administrative recovery only. The persistent total is monotonic: this endpoint can raise or
 * initialise a missing counter from verified evidence, but it can never lower or reset it.
 */
export async function POST(request: Request) {
  const authHeader = request.headers.get("authorization");
  const expected = ADMIN_TOKEN ? `Bearer ${ADMIN_TOKEN}` : null;
  const expectedBuffer = expected ? Buffer.from(expected) : null;
  const providedBuffer = authHeader ? Buffer.from(authHeader) : null;
  const authorized = Boolean(
    expectedBuffer &&
      providedBuffer &&
      providedBuffer.length === expectedBuffer.length &&
      timingSafeEqual(providedBuffer, expectedBuffer),
  );
  if (!authorized) {
    return new Response(
      JSON.stringify({ error: "Unauthorized" }),
      {
        status: 401,
        headers: { "Content-Type": "application/json", "Cache-Control": "no-store", ...corsHeaders },
      },
    );
  }

  try {
    const limited = await rateLimit(getClientIP(request), 30, "counter-admin");
    if (!limited.success) {
      return new Response(JSON.stringify({ error: "Too many requests." }), {
        status: 429,
        headers: { "Content-Type": "application/json", "Cache-Control": "no-store", ...corsHeaders },
      });
    }
    let body: { count?: unknown };
    try {
      const parsed: unknown = JSON.parse(await readBodyWithLimit(request, 1_000));
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        return new Response(
          JSON.stringify({ error: "Invalid count" }),
          {
            status: 400,
            headers: { "Content-Type": "application/json", "Cache-Control": "no-store", ...corsHeaders },
          },
        );
      }
      body = parsed as { count?: unknown };
    } catch (error) {
      return new Response(
        JSON.stringify({ error: error instanceof BodyTooLargeError ? error.message : "Invalid JSON body" }),
        {
          status: error instanceof BodyTooLargeError ? 413 : 400,
          headers: { "Content-Type": "application/json", "Cache-Control": "no-store", ...corsHeaders },
        },
      );
    }
    const count =
      typeof body.count === "number"
        ? body.count
        : typeof body.count === "string" && /^\d+$/.test(body.count.trim())
          ? Number(body.count.trim())
          : NaN;

    if (!Number.isSafeInteger(count) || count <= 0 || count > 1_000_000_000) {
      return new Response(
        JSON.stringify({ error: "Invalid count" }),
        {
          status: 400,
          headers: { "Content-Type": "application/json", "Cache-Control": "no-store", ...corsHeaders },
        },
      );
    }

    const result = await setReadingCount(count);

    return new Response(
      JSON.stringify({
        success: true,
        changed: result.changed,
        previous: result.previous,
        count: result.count,
      }),
      {
        status: 200,
        headers: { "Content-Type": "application/json", "Cache-Control": "no-store", ...corsHeaders },
      },
    );
  } catch (error) {
    if (error instanceof CounterDecreaseError) {
      return new Response(
        JSON.stringify({ error: "Counter cannot be decreased.", count: error.current }),
        {
          status: 409,
          headers: { "Content-Type": "application/json", "Cache-Control": "no-store", ...corsHeaders },
        },
      );
    }
    if (error instanceof CounterUnavailableError) {
      return new Response(
        JSON.stringify({ error: "Counter unavailable." }),
        {
          status: 503,
          headers: { "Content-Type": "application/json", "Cache-Control": "no-store", ...corsHeaders },
        },
      );
    }
    return new Response(
      JSON.stringify({ error: "Failed to set counter" }),
      {
        status: 500,
        headers: { "Content-Type": "application/json", "Cache-Control": "no-store", ...corsHeaders },
      },
    );
  }
}
