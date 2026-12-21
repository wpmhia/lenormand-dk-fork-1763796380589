export const runtime = "nodejs";

import { timingSafeEqual } from "node:crypto";
import { setReadingCount } from "@/lib/counter";
import { getEnv } from "@/lib/env";
import { corsHeaders, handleCorsPreflight } from "@/lib/cors";
import { readBodyWithLimit, BodyTooLargeError, rateLimit, getClientIP } from "@/lib/rate-limit";

export async function OPTIONS() {
  return handleCorsPreflight();
}

const ADMIN_TOKEN = getEnv("ADMIN_API_TOKEN");

/**
 * POST to set/reset the reading counter
 * Body: { count: number }
 */
export async function POST(request: Request) {
  // Secure admin authentication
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
      { status: 401, headers: { "Content-Type": "application/json", ...corsHeaders } }
    );
  }

  try {
    const limited = await rateLimit(getClientIP(request), 30, "counter-admin");
    if (!limited.success) {
      return new Response(JSON.stringify({ error: "Too many requests." }), {
        status: 429, headers: { "Content-Type": "application/json", ...corsHeaders },
      });
    }
    let body: { count?: unknown };
    try {
      const parsed: unknown = JSON.parse(await readBodyWithLimit(request, 1_000));
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        return new Response(
          JSON.stringify({ error: "Invalid count" }),
          { status: 400, headers: { "Content-Type": "application/json", ...corsHeaders } }
        );
      }
      body = parsed as { count?: unknown };
    } catch (error) {
      return new Response(
        JSON.stringify({ error: error instanceof BodyTooLargeError ? error.message : "Invalid JSON body" }),
        { status: error instanceof BodyTooLargeError ? 413 : 400, headers: { "Content-Type": "application/json", ...corsHeaders } },
      );
    }
    const count =
      typeof body.count === "number"
        ? body.count
        : typeof body.count === "string" && /^\d+$/.test(body.count.trim())
          ? Number(body.count.trim())
          : NaN;

    if (!Number.isSafeInteger(count) || count < 0 || count > 1_000_000_000) {
      return new Response(
        JSON.stringify({ error: "Invalid count" }),
        { status: 400, headers: { "Content-Type": "application/json", ...corsHeaders } }
      );
    }

    await setReadingCount(count);

    return new Response(
      JSON.stringify({ success: true, count }),
      { status: 200, headers: { "Content-Type": "application/json", ...corsHeaders } }
    );
  } catch {
    return new Response(
      JSON.stringify({ error: "Failed to set counter" }),
      { status: 500, headers: { "Content-Type": "application/json", ...corsHeaders } }
    );
  }
}
