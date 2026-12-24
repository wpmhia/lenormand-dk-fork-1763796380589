export const DEEPSEEK_MODEL_DEFAULT = "deepseek-flash";
export const DEEPSEEK_BASE_URL_DEFAULT = "https://api.deepseek.com";
export const DEFAULT_INTERPRETATION_TIMEOUT_MS = 30_000;
export const MIN_INTERPRETATION_TIMEOUT_MS = 5_000;
export const MAX_INTERPRETATION_TIMEOUT_MS = 30_000;

export interface DeepSeekPricing {
  cacheHitInputPerMillionUsd: number;
  cacheMissInputPerMillionUsd: number;
  outputPerMillionUsd: number;
  offPeakMultiplier: number;
}

export interface InterpretationConfig {
  enabled: boolean;
  killSwitch: boolean;
  hasApiKey: boolean;
  apiKey: string;
  model: string;
  baseUrl: string;
  timeoutMs: number;
  pricing: DeepSeekPricing;
}

// Chinese statutory public holidays through 2027 (UTC dates). DeepSeek treats these days as
// off-peak in full. Weekends are already off-peak.
const CHINESE_PUBLIC_HOLIDAYS = new Set([
  "2025-01-01", "2025-01-28", "2025-01-29", "2025-01-30", "2025-01-31", "2025-02-01",
  "2025-02-02", "2025-02-03", "2025-02-04", "2025-04-04", "2025-04-05", "2025-04-06",
  "2025-05-01", "2025-05-02", "2025-05-03", "2025-05-04", "2025-05-05", "2025-05-31",
  "2025-06-01", "2025-06-02", "2025-10-01", "2025-10-02", "2025-10-03", "2025-10-04",
  "2025-10-05", "2025-10-06", "2025-10-07", "2025-10-08",
  "2026-01-01", "2026-01-02", "2026-01-03", "2026-02-15", "2026-02-16", "2026-02-17",
  "2026-02-18", "2026-02-19", "2026-02-20", "2026-02-21", "2026-02-22", "2026-02-23",
  "2026-04-04", "2026-04-05", "2026-04-06", "2026-05-01", "2026-05-02", "2026-05-03",
  "2026-05-04", "2026-05-05", "2026-06-19", "2026-06-20", "2026-06-21", "2026-09-25",
  "2026-09-26", "2026-09-27", "2026-10-01", "2026-10-02", "2026-10-03", "2026-10-04",
  "2026-10-05", "2026-10-06", "2026-10-07",
  "2027-01-01", "2027-02-05", "2027-02-06", "2027-02-07", "2027-02-08", "2027-02-09",
  "2027-02-10", "2027-02-11", "2027-04-05", "2027-05-01", "2027-05-02", "2027-05-03",
  "2027-06-09", "2027-09-15", "2027-10-01", "2027-10-02", "2027-10-03", "2027-10-04",
  "2027-10-05", "2027-10-06", "2027-10-07",
]);

export function isDeepSeekPeakTime(at: Date | number = Date.now()): boolean {
  const date = at instanceof Date ? at : new Date(at);
  if (!Number.isFinite(date.getTime())) return true;
  const day = date.getUTCDay();
  if (day === 0 || day === 6) return false;
  const dateKey = date.toISOString().slice(0, 10);
  if (CHINESE_PUBLIC_HOLIDAYS.has(dateKey)) return false;
  const hour = date.getUTCHours() + date.getUTCMinutes() / 60;
  return (hour >= 1 && hour < 4) || (hour >= 6 && hour < 10);
}

function parseBool(value: string | undefined): boolean {
  if (value === undefined) return false;
  return ["1", "true", "yes", "on", "enabled"].includes(value.trim().toLowerCase());
}

function boundedInt(value: string | undefined, fallback: number, min: number, max: number): number {
  if (value === undefined || value.trim() === "") return fallback;
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.max(min, Math.min(max, Math.round(parsed)));
}

function boundedNumber(value: string | undefined, fallback: number, min: number, max: number): number {
  if (value === undefined || value.trim() === "") return fallback;
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.max(min, Math.min(max, parsed));
}

export function readInterpretationConfig(
  env: Record<string, string | undefined> = process.env,
): InterpretationConfig {
  // The legacy kill switch is honoured so an existing deployment cannot be re-enabled by
  // accident during the migration. New deployments use INTERPRETATION_KILL_SWITCH.
  const killSwitch =
    parseBool(env.INTERPRETATION_KILL_SWITCH) ||
    parseBool(env.QUESTION_UNDERSTANDING_KILL_SWITCH) ||
    parseBool(env.DEEPSEEK_QUESTION_KILL_SWITCH);
  const primaryApiKey = typeof env.DEEPSEEK_API_KEY === "string" ? env.DEEPSEEK_API_KEY.trim() : "";
  const legacyApiKey = typeof env.DEEPSEEK_API === "string" ? env.DEEPSEEK_API.trim() : "";
  const apiKey = primaryApiKey || legacyApiKey;
  const cacheHit = boundedNumber(env.DEEPSEEK_CACHE_HIT_INPUT_USD_PER_MILLION, 0.006, 0, 1000);
  const cacheMiss = boundedNumber(
    env.DEEPSEEK_CACHE_MISS_INPUT_USD_PER_MILLION ?? env.DEEPSEEK_INPUT_USD_PER_MILLION,
    0.3,
    0,
    1000,
  );
  return {
    enabled: !killSwitch && apiKey.length > 0,
    killSwitch,
    hasApiKey: apiKey.length > 0,
    apiKey,
    model: (env.DEEPSEEK_MODEL ?? DEEPSEEK_MODEL_DEFAULT).trim() || DEEPSEEK_MODEL_DEFAULT,
    baseUrl:
      (env.DEEPSEEK_BASE_URL ?? DEEPSEEK_BASE_URL_DEFAULT).trim().replace(/\/+$/, "") ||
      DEEPSEEK_BASE_URL_DEFAULT,
    timeoutMs: boundedInt(
      env.INTERPRETATION_TIMEOUT_MS,
      DEFAULT_INTERPRETATION_TIMEOUT_MS,
      MIN_INTERPRETATION_TIMEOUT_MS,
      MAX_INTERPRETATION_TIMEOUT_MS,
    ),
    pricing: {
      cacheHitInputPerMillionUsd: cacheHit,
      cacheMissInputPerMillionUsd: cacheMiss,
      outputPerMillionUsd: boundedNumber(env.DEEPSEEK_OUTPUT_USD_PER_MILLION, 1.2, 0, 1000),
      offPeakMultiplier: boundedNumber(env.DEEPSEEK_OFF_PEAK_MULTIPLIER, 0.5, 0, 1),
    },
  };
}

export interface TokenUsage {
  inputTokens?: number;
  cachedInputTokens?: number;
  uncachedInputTokens?: number;
  outputTokens?: number;
}

export function estimateCostUsd(
  usage: TokenUsage,
  pricing: DeepSeekPricing,
  at: Date | number = Date.now(),
): number {
  const inputTokens = Math.max(0, usage.inputTokens ?? 0);
  const cached = Math.max(0, Math.min(inputTokens, usage.cachedInputTokens ?? 0));
  const uncached = Math.max(
    0,
    usage.uncachedInputTokens ?? Math.max(0, inputTokens - cached),
  );
  const output = Math.max(0, usage.outputTokens ?? 0);
  const multiplier = isDeepSeekPeakTime(at) ? 1 : pricing.offPeakMultiplier;
  return (
    (cached * pricing.cacheHitInputPerMillionUsd * multiplier +
      uncached * pricing.cacheMissInputPerMillionUsd * multiplier +
      output * pricing.outputPerMillionUsd * multiplier) /
    1_000_000
  );
}
