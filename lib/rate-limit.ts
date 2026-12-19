import { Redis } from "@upstash/redis";
import { Ratelimit } from "@upstash/ratelimit";
import { getEnv } from "./env";

const redis = getEnv("UPSTASH_REDIS_REST_URL") && getEnv("UPSTASH_REDIS_REST_TOKEN")
  ? new Redis({ url: getEnv("UPSTASH_REDIS_REST_URL")!, token: getEnv("UPSTASH_REDIS_REST_TOKEN")! })
  : null;
const redisConfigured = Boolean(getEnv("UPSTASH_REDIS_REST_URL") && getEnv("UPSTASH_REDIS_REST_TOKEN"));

/**
 * One limiter per route/limit pair. The Redis key includes the prefix but not the limit, so
 * limiters must use distinct prefixes or their counters would be shared across routes.
 */
const ratelimitInstances = new Map<string, Ratelimit>();

function getRatelimit(limit: number, scope: string): Ratelimit | null {
  if (!redis) return null;
  const instanceKey = `${scope}:${limit}`;
  let instance = ratelimitInstances.get(instanceKey);
  if (!instance) {
    instance = new Ratelimit({
      redis,
      limiter: Ratelimit.slidingWindow(limit, "1 m"),
      analytics: true,
      prefix: `lenormand:${scope}`,
    });
    ratelimitInstances.set(instanceKey, instance);
  }
  return instance;
}

const memCache = new Map<string, { count: number; resetTime: number }>();
const MAX_CACHE_SIZE = 5000;

export interface RateLimitResult {
  success: boolean;
  limit: number;
  remaining: number;
  reset: number;
  degraded?: boolean;
}

function hashIP(ip: string): string {
  let hash = 0;
  for (let i = 0; i < ip.length; i++) {
    hash = ((hash << 5) - hash + ip.charCodeAt(i)) | 0;
  }
  return Math.abs(hash).toString(36);
}

/**
 * The per-instance fallback. It still enforces `limit`, so a Redis outage degrades
 * protection to one process rather than disabling it entirely. `degraded: true` lets the
 * routes log/alert and is never reported as a normal, healthy rate-limit decision.
 */
function memoryRateLimit(key: string, limit: number, scope: string = "default"): RateLimitResult {
  const now = Date.now();
  const memKey = `mem:${scope}:${key}:${limit}`;
  const entry = memCache.get(memKey);

  if (entry && entry.resetTime >= now) {
    if (entry.count >= limit) {
      return { success: false, limit, remaining: 0, reset: entry.resetTime, degraded: true };
    }
    entry.count++;
    return { success: true, limit, remaining: limit - entry.count, reset: entry.resetTime, degraded: true };
  }

  const resetTime = now + 60000;
  memCache.set(memKey, { count: 1, resetTime });

  if (memCache.size > MAX_CACHE_SIZE) {
    for (const [k, v] of memCache) {
      if (v.resetTime < now) memCache.delete(k);
    }
    while (memCache.size > MAX_CACHE_SIZE) {
      const oldest = memCache.keys().next().value as string | undefined;
      if (oldest === undefined) break;
      memCache.delete(oldest);
    }
  }

  return { success: true, limit, remaining: limit - 1, reset: resetTime, degraded: true };
}

export async function rateLimit(
  ip: string,
  limit: number = 20,
  scope: string = "default",
): Promise<RateLimitResult> {
  const key = hashIP(ip);

  if (redisConfigured) {
    try {
      const ratelimiter = getRatelimit(limit, scope);
      if (!ratelimiter) throw new Error("Ratelimit instance unavailable");

      const { success, limit: l, remaining, reset } = await ratelimiter.limit(key);
      return { success, limit: l, remaining, reset: reset || Date.now() + 60000 };
    } catch (error) {
      console.error("rate-limit: Redis unavailable; enforcing the in-memory fallback", {
        message: error instanceof Error ? error.message : String(error),
      });
      return memoryRateLimit(key, limit, scope);
    }
  }

  if (!redisConfigured && process.env.NODE_ENV === "production") {
    console.error("rate-limit: Redis is not configured in production; enforcing the in-memory fallback");
  }
  return memoryRateLimit(key, limit, scope);
}

export function getClientIP(request: Request): string {
  const platformIp = request.headers.get("x-vercel-forwarded-for") || request.headers.get("cf-connecting-ip");
  if (platformIp) return platformIp.trim();
  const realIp = request.headers.get("x-real-ip");
  if (realIp) return realIp;
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const ips = forwarded.split(",").map((s) => s.trim()).filter(Boolean);
    return ips[0] || "unknown";
  }
  const ua = request.headers.get("user-agent") || "";
  const lang = request.headers.get("accept-language") || "";
  return `ua:${ua.length}:${lang.length}`;
}

export class BodyTooLargeError extends Error {
  constructor() {
    super("Request body too large");
    this.name = "BodyTooLargeError";
  }
}

export async function readBodyWithLimit(request: Request, maxBytes = 25000): Promise<string> {
  const declared = Number(request.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > maxBytes) throw new BodyTooLargeError();
  if (!request.body) return "";
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) throw new BodyTooLargeError();
      chunks.push(value);
    }
  } catch (error) {
    await reader.cancel();
    throw error;
  } finally { reader.releaseLock(); }
  const body = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) { body.set(chunk, offset); offset += chunk.byteLength; }
  return new TextDecoder().decode(body);
}
