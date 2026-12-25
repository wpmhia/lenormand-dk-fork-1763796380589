export const runtime = "nodejs";
export const dynamic = "force-dynamic";

import { Redis } from "@upstash/redis";
import { getEnv } from "@/lib/env";
import { corsHeaders, handleCorsPreflight } from "@/lib/cors";
import { readBodyWithLimit, BodyTooLargeError, rateLimit, getClientIP } from "@/lib/rate-limit";
import { normalizeSubjectGender } from "@/lib/subject-gender";

const redis = getEnv("UPSTASH_REDIS_REST_URL") && getEnv("UPSTASH_REDIS_REST_TOKEN")
  ? new Redis({ url: getEnv("UPSTASH_REDIS_REST_URL")!, token: getEnv("UPSTASH_REDIS_REST_TOKEN")! })
  : null;

const READINGS_KEY = "user_readings";
const MAX_READINGS = 30;

/**
 * The whole read-modify-write runs inside one Lua script so concurrent POSTs/DELETEs cannot
 * interleave a get/set pair and silently drop a reading (Upstash Lua provides cjson).
 */
const APPEND_READING_SCRIPT = `
local raw = redis.call('GET', KEYS[1])
local arr = {}
if raw and raw ~= '' then
  local ok, decoded = pcall(cjson.decode, raw)
  if ok and type(decoded) == 'table' then arr = decoded end
end
local reading = cjson.decode(ARGV[1])
local replaced = false
for index, item in ipairs(arr) do
  if type(item) == 'table' and item.id == reading.id then
    arr[index] = reading
    replaced = true
    break
  end
end
if not replaced then table.insert(arr, reading) end
local max = tonumber(ARGV[2])
if #arr > max then
  table.sort(arr, function(a, b) return (a.timestamp or 0) > (b.timestamp or 0) end)
  while #arr > max do table.remove(arr) end
end
redis.call('SET', KEYS[1], cjson.encode(arr))
return #arr
`;

const DELETE_READING_SCRIPT = `
local raw = redis.call('GET', KEYS[1])
if not raw or raw == '' then return 0 end
local ok, arr = pcall(cjson.decode, raw)
if not ok or type(arr) ~= 'table' then arr = {} end
local out = {}
for _, r in ipairs(arr) do
  if type(r) == 'table' and r.id ~= ARGV[1] then table.insert(out, r) end
end
redis.call('SET', KEYS[1], cjson.encode(out))
return #arr - #out
`;

function getSessionId(request: Request): string | null {
  const cookie = request.headers.get("cookie") || "";
  const sessionId = cookie.match(/(?:^|;\s*)reading_session=([^;]+)/)?.[1];
  if (sessionId && /^[a-f0-9-]{8,64}$/i.test(sessionId)) {
    return sessionId;
  }
  return null;
}

function readingsKey(sessionId: string): string {
  return `user_readings:${sessionId}`;
}

export async function OPTIONS() {
  return handleCorsPreflight();
}

export async function GET(request: Request) {
  try {
    const limited = await rateLimit(getClientIP(request), 60, "history-read");
    if (!limited.success) {
      return new Response(JSON.stringify({ error: "Too many requests." }), {
        status: 429, headers: { "Content-Type": "application/json", ...corsHeaders },
      });
    }
    const sessionId = getSessionId(request);
    if (!sessionId) {
      return new Response(
        JSON.stringify({ error: "Session cookie required" }),
        { status: 401, headers: { "Content-Type": "application/json", ...corsHeaders } }
      );
    }

    if (!redis) {
      return new Response(
        JSON.stringify({ readings: [], warning: "Redis not configured" }),
        { status: 200, headers: { "Content-Type": "application/json", ...corsHeaders } }
      );
    }

    const raw = await redis.get(readingsKey(sessionId));
    const readings = (Array.isArray(raw) ? raw : []).filter(
      (item): item is { timestamp?: number } =>
        Boolean(item) && typeof item === "object" && !Array.isArray(item),
    );
    const sorted = readings.sort(
      (a, b) => Number(b.timestamp ?? 0) - Number(a.timestamp ?? 0),
    );

    return new Response(
      JSON.stringify({ readings: sorted }),
      { status: 200, headers: { 
        "Content-Type": "application/json",
        "Cache-Control": "private, no-store",
        ...corsHeaders 
      } }
    );
  } catch {
    return new Response(
      JSON.stringify({ readings: [], error: "Failed to fetch readings" }),
      { status: 500, headers: { "Content-Type": "application/json", ...corsHeaders } }
    );
  }
}

export async function POST(request: Request) {
  try {
    const limited = await rateLimit(getClientIP(request), 30, "history-write");
    if (!limited.success) {
      return new Response(JSON.stringify({ error: "Too many requests." }), {
        status: 429, headers: { "Content-Type": "application/json", ...corsHeaders },
      });
    }
    const sessionId = getSessionId(request);
    if (!sessionId) {
      return new Response(
        JSON.stringify({ error: "Session cookie required" }),
        { status: 401, headers: { "Content-Type": "application/json", ...corsHeaders } }
      );
    }

    let body: unknown;
    try {
      body = JSON.parse(await readBodyWithLimit(request)) as unknown;
    } catch (error) {
      return new Response(JSON.stringify({ error: error instanceof BodyTooLargeError ? error.message : "Invalid JSON body" }), {
        status: error instanceof BodyTooLargeError ? 413 : 400,
        headers: { "Content-Type": "application/json", ...corsHeaders },
      });
    }
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return new Response(
        JSON.stringify({ error: "Missing required fields" }),
        { status: 400, headers: { "Content-Type": "application/json", ...corsHeaders } }
      );
    }
    const record = body as Record<string, unknown>;
    const { id, timestamp, question, spreadType, cards, interpretationPreview, interpretationFull, subjectGender } = record;

    if (
      typeof id !== "string" ||
      !/^[a-zA-Z0-9_-]{1,100}$/.test(id) ||
      typeof timestamp !== "number" ||
      !Number.isSafeInteger(timestamp) ||
      !Array.isArray(cards) ||
      cards.length < 1 ||
      cards.length > 36 ||
      cards.some((card) => {
        if (!card || typeof card !== "object" || Array.isArray(card)) return true;
        const item = card as Record<string, unknown>;
        return (
          typeof item.id !== "number" ||
          !Number.isInteger(item.id) ||
          item.id < 1 ||
          item.id > 36 ||
          typeof item.position !== "number" ||
          !Number.isInteger(item.position) ||
          item.position < 0 ||
          item.position >= 36 ||
          (item.name !== undefined && (typeof item.name !== "string" || item.name.length > 100))
        );
      }) ||
      (typeof question !== "undefined" && (typeof question !== "string" || question.length > 500)) ||
      (typeof spreadType !== "undefined" && (typeof spreadType !== "string" || spreadType.length > 100)) ||
      (typeof interpretationPreview !== "undefined" && (typeof interpretationPreview !== "string" || interpretationPreview.length > 500)) ||
      (typeof interpretationFull !== "undefined" && (typeof interpretationFull !== "string" || interpretationFull.length > 20000)) ||
      (typeof subjectGender !== "undefined" && subjectGender !== "male" && subjectGender !== "female" && subjectGender !== "unspecified")
    ) {
      return new Response(
        JSON.stringify({ error: "Missing required fields" }),
        { status: 400, headers: { "Content-Type": "application/json", ...corsHeaders } }
      );
    }

    if (!redis) {
      return new Response(
        JSON.stringify({ error: "Redis not configured", success: false }),
        { status: 503, headers: { "Content-Type": "application/json", ...corsHeaders } }
      );
    }

    const newReading = {
      id,
      timestamp,
      question: question || "",
      spreadType: spreadType || "Unknown",
      cards,
      subjectGender: normalizeSubjectGender(subjectGender),
      interpretationPreview: interpretationPreview || "",
      interpretationFull: interpretationFull || "",
    };

    const key = readingsKey(sessionId);
    await redis.eval(APPEND_READING_SCRIPT, [key], [JSON.stringify(newReading), String(MAX_READINGS)]);

    return new Response(
      JSON.stringify({ success: true, reading: newReading }),
      { status: 201, headers: { "Content-Type": "application/json", ...corsHeaders } }
    );
  } catch {
    return new Response(
      JSON.stringify({ error: "Failed to save reading" }),
      { status: 500, headers: { "Content-Type": "application/json", ...corsHeaders } }
    );
  }
}

export async function DELETE(request: Request) {
  try {
    const limited = await rateLimit(getClientIP(request), 30, "history-write");
    if (!limited.success) {
      return new Response(JSON.stringify({ error: "Too many requests." }), {
        status: 429, headers: { "Content-Type": "application/json", ...corsHeaders },
      });
    }
    const sessionId = getSessionId(request);
    if (!sessionId) {
      return new Response(
        JSON.stringify({ error: "Session cookie required" }),
        { status: 401, headers: { "Content-Type": "application/json", ...corsHeaders } }
      );
    }

    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id");

    if (!id || !/^[a-zA-Z0-9_-]{1,100}$/.test(id)) {
      return new Response(
        JSON.stringify({ error: "Invalid reading ID" }),
        { status: 400, headers: { "Content-Type": "application/json", ...corsHeaders } }
      );
    }

    if (!redis) {
      return new Response(
        JSON.stringify({ error: "Redis not configured", success: false }),
        { status: 503, headers: { "Content-Type": "application/json", ...corsHeaders } }
      );
    }

    const key = readingsKey(sessionId);
    await redis.eval(DELETE_READING_SCRIPT, [key], [id]);

    return new Response(
      JSON.stringify({ success: true }),
      { status: 200, headers: { "Content-Type": "application/json", ...corsHeaders } }
    );
  } catch {
    return new Response(
      JSON.stringify({ error: "Failed to delete reading" }),
      { status: 500, headers: { "Content-Type": "application/json", ...corsHeaders } }
    );
  }
}
