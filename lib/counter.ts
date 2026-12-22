import { Redis } from "@upstash/redis";
import { getEnv } from "./env";

const KEY = "reading_count:total";
const DONE_PREFIX = "reading_count:done:";
const DONE_TTL_SECONDS = 60 * 60 * 24 * 30;
const BASELINE_ENV = "READING_COUNT_BASELINE";

const redisUrl = getEnv("UPSTASH_REDIS_REST_URL");
const redisToken = getEnv("UPSTASH_REDIS_REST_TOKEN");
const redis =
  redisUrl && redisToken ? new Redis({ url: redisUrl, token: redisToken }) : null;

// Local development shares a .env that may point at the production Redis instance. Reads are
// safe and show the real value, but only production/test processes may mutate the counter.
const canMutate = process.env.NODE_ENV !== "development";

export class CounterUnavailableError extends Error {
  constructor(message = "The reading counter is temporarily unavailable.") {
    super(message);
    this.name = "CounterUnavailableError";
  }
}

export class CounterDecreaseError extends Error {
  current: number;

  constructor(current: number) {
    super("The reading counter can only increase.");
    this.name = "CounterDecreaseError";
    this.current = current;
  }
}

function parsePositiveSafeInteger(value: string | undefined): number | null {
  if (!value) return null;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed > 0 && parsed <= 1_000_000_000
    ? parsed
    : null;
}

/**
 * Optional verified baseline used only to recover a missing or accidentally lowered total during
 * an explicit migration. It is never hardcoded and never replaces a higher existing total.
 */
export function getCounterBaseline(): number | null {
  return parsePositiveSafeInteger(getEnv(BASELINE_ENV));
}

/**
 * Atomically counts a completed spread once per random id. A missing total is only bootstrapped
 * from an explicitly configured verified baseline; otherwise the completion fails as unavailable
 * instead of creating a low or process-local value. An existing total is never lowered.
 */
const COUNT_ONCE_SCRIPT = `
local totalRaw = redis.call("GET", KEYS[1])
local baseline = tonumber(ARGV[2]) or 0
local current

if totalRaw == false then
  if baseline <= 0 then
    return redis.error_reply("COUNTER_MISSING")
  end
  current = baseline
  redis.call("SET", KEYS[1], current)
else
  current = tonumber(totalRaw)
  if current == nil or current < 0 then
    return redis.error_reply("COUNTER_INVALID")
  end
  if baseline > current then
    current = baseline
    redis.call("SET", KEYS[1], current)
  end
end

if redis.call("SET", KEYS[2], "1", "NX", "EX", tonumber(ARGV[1])) then
  return redis.call("INCR", KEYS[1])
end
return current
`;

/**
 * Atomically sets a recovery total only when the key is missing or the total increases.
 * Returns {status, count, previous}: status 1 changed, 0 unchanged, -1 invalid, -2 decrease.
 */
const SET_COUNT_SCRIPT = `
local currentRaw = redis.call("GET", KEYS[1])
local requested = tonumber(ARGV[1])

if requested == nil or requested <= 0 then
  local existing = tonumber(currentRaw) or 0
  return {-1, existing, existing}
end
if currentRaw == false then
  redis.call("SET", KEYS[1], requested)
  return {1, requested, 0}
end
local current = tonumber(currentRaw)
if current == nil or current < 0 then
  return {-1, 0, 0}
end
if requested < current then
  return {-2, current, current}
end
if requested > current then
  redis.call("SET", KEYS[1], requested)
  return {1, requested, current}
end
return {0, current, current}
`;

function requireWritableRedis(): Redis {
  if (!redis || !canMutate) {
    throw new CounterUnavailableError();
  }
  return redis;
}

function parseScriptResult(result: unknown): number {
  const value = Number(result);
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new CounterUnavailableError("The reading counter returned an invalid value.");
  }
  return value;
}

export async function markReadingCompleted(id: string): Promise<number> {
  const client = requireWritableRedis();
  const baseline = getCounterBaseline() ?? 0;
  try {
    const result = await client.eval(
      COUNT_ONCE_SCRIPT,
      [KEY, DONE_PREFIX + id],
      [String(DONE_TTL_SECONDS), String(baseline)],
    );
    return parseScriptResult(result);
  } catch (error) {
    if (error instanceof CounterUnavailableError) throw error;
    throw new CounterUnavailableError();
  }
}

export async function setReadingCount(
  count: number,
): Promise<{ changed: boolean; previous: number; count: number }> {
  const client = requireWritableRedis();
  if (!Number.isSafeInteger(count) || count <= 0 || count > 1_000_000_000) {
    throw new CounterUnavailableError("Invalid counter value.");
  }
  let result: unknown;
  try {
    result = await client.eval(SET_COUNT_SCRIPT, [KEY], [String(count)]);
  } catch {
    throw new CounterUnavailableError();
  }
  if (!Array.isArray(result) || result.length < 3) {
    throw new CounterUnavailableError("The reading counter returned an invalid response.");
  }
  const status = Number(result[0]);
  const current = Number(result[1]);
  const previous = Number(result[2]);
  if (status === -2) {
    throw new CounterDecreaseError(Number.isSafeInteger(current) ? current : 0);
  }
  if (status === -1) {
    throw new CounterUnavailableError("The reading counter contains an invalid value.");
  }
  if (!Number.isSafeInteger(current) || current <= 0 || !Number.isSafeInteger(previous)) {
    throw new CounterUnavailableError("The reading counter returned an invalid value.");
  }
  return { changed: status === 1, previous, count: current };
}

export async function getReadingCount(): Promise<number | null> {
  if (!redis) return null;
  try {
    const raw = await redis.get<string | number>(KEY);
    if (raw === null || raw === undefined || raw === "") return null;
    const value = Number(raw);
    return Number.isSafeInteger(value) && value >= 0 && value <= 1_000_000_000
      ? value
      : null;
  } catch {
    return null;
  }
}

export function formatReadingCount(count: number): string {
  if (!Number.isFinite(count) || count <= 0) return "0";
  if (count >= 1000000) return (count / 1000000).toFixed(1) + "M";
  if (count >= 1000) return (count / 1000).toFixed(1) + "k";
  return Math.floor(count).toString();
}
