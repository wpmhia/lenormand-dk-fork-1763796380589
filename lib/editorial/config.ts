import type { SpreadId } from "@/lib/spread-definitions";

export const EDITORIAL_MODEL_DEFAULT = "deepseek-flash";
export const EDITORIAL_BASE_URL_DEFAULT = "https://api.deepseek.com";

export const HARD_MAX_INPUT_TOKENS = 850;
export const HARD_MAX_OUTPUT_TOKENS = 200;
export const TARGET_INPUT_TOKENS_MIN = 500;
export const TARGET_INPUT_TOKENS_MAX = 800;
export const TARGET_OUTPUT_TOKENS = 160;
export const EDITORIAL_MAX_CALLS_PER_READING = 1;

export interface EditorialPricing {
  inputPerMillionUsd: number;
  outputPerMillionUsd: number;
}

export interface EditorialConfig {
  enabled: boolean;
  nativeOnly: boolean;
  killSwitch: boolean;
  hasApiKey: boolean;
  apiKey: string;
  model: string;
  baseUrl: string;
  maxInputTokens: number;
  maxOutputTokens: number;
  timeoutMs: number;
  temperature: number;
  thinking: "disabled" | "enabled";
  cacheTtlMs: number;
  cacheMaxEntries: number;
  pricing: EditorialPricing;
}

function parseBool(value: string | undefined): boolean {
  if (value === undefined) return false;
  return ["1", "true", "yes", "on", "enabled"].includes(value.trim().toLowerCase());
}

function boundedInt(value: string | undefined, fallback: number, min: number, max: number): number {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.max(min, Math.min(max, Math.round(parsed)));
}

function boundedNumber(value: string | undefined, fallback: number, min: number, max: number): number {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.max(min, Math.min(max, parsed));
}

export function readEditorialConfig(env: NodeJS.ProcessEnv = process.env): EditorialConfig {
  const killSwitch =
    parseBool(env.EDITORIAL_AI_KILL_SWITCH) ||
    parseBool(env.DEEPSEEK_EDITORIAL_KILL_SWITCH);
  const nativeOnly =
    parseBool(env.LENORMAND_NATIVE_ONLY) ||
    parseBool(env.NATIVE_ONLY_MODE) ||
    parseBool(env.NATIVE_ONLY);
  const flagValue = env.EDITORIAL_AI_ENABLED ?? env.DEEPSEEK_EDITORIAL_ENABLED;
  // Native interpretation is the zero-cost default in every environment. Paid editorial and
  // question-understanding calls require an explicit opt-in flag AND a server-side key.
  const enabledFlag = flagValue === undefined ? false : parseBool(flagValue);
  const apiKey = (env.DEEPSEEK_API_KEY ?? env.DEEPSEEK_API ?? "").trim();
  const enabled = !nativeOnly && !killSwitch && enabledFlag && apiKey.length > 0;

  return {
    enabled,
    nativeOnly,
    killSwitch,
    hasApiKey: apiKey.length > 0,
    apiKey,
    model: (env.DEEPSEEK_MODEL ?? EDITORIAL_MODEL_DEFAULT).trim() || EDITORIAL_MODEL_DEFAULT,
    baseUrl: (env.DEEPSEEK_BASE_URL ?? EDITORIAL_BASE_URL_DEFAULT).replace(/\/+$/, ""),
    maxInputTokens: boundedInt(env.EDITORIAL_AI_MAX_INPUT_TOKENS, TARGET_INPUT_TOKENS_MAX, 320, HARD_MAX_INPUT_TOKENS),
    maxOutputTokens: boundedInt(env.EDITORIAL_AI_MAX_OUTPUT_TOKENS, HARD_MAX_OUTPUT_TOKENS, 80, HARD_MAX_OUTPUT_TOKENS),
    timeoutMs: boundedInt(env.EDITORIAL_AI_TIMEOUT_MS, 12_000, 1_000, 25_000),
    temperature: boundedNumber(env.EDITORIAL_AI_TEMPERATURE, 0.25, 0, 1),
    thinking:
      parseBool(env.EDITORIAL_AI_THINKING ?? env.DEEPSEEK_THINKING) ? "enabled" : "disabled",
    cacheTtlMs: boundedInt(env.EDITORIAL_AI_CACHE_TTL_MS, 24 * 60 * 60 * 1000, 0, 7 * 24 * 60 * 60 * 1000),
    cacheMaxEntries: boundedInt(env.EDITORIAL_AI_CACHE_MAX_ENTRIES, 400, 0, 5000),
    pricing: {
      inputPerMillionUsd: boundedNumber(env.EDITORIAL_AI_INPUT_USD_PER_MILLION, 0.05, 0, 1000),
      outputPerMillionUsd: boundedNumber(env.EDITORIAL_AI_OUTPUT_USD_PER_MILLION, 0.2, 0, 1000),
    },
  };
}

export interface EditorialStatus {
  enabled: boolean;
  nativeOnly: boolean;
  killSwitch: boolean;
  hasApiKey: boolean;
  model: string;
  limits: {
    maxInputTokens: number;
    maxOutputTokens: number;
    maxCallsPerReading: number;
    timeoutMs: number;
  };
  pricing: EditorialPricing;
}

export function editorialStatus(config: EditorialConfig = readEditorialConfig()): EditorialStatus {
  return {
    enabled: config.enabled,
    nativeOnly: config.nativeOnly,
    killSwitch: config.killSwitch,
    hasApiKey: config.hasApiKey,
    model: config.model,
    limits: {
      maxInputTokens: config.maxInputTokens,
      maxOutputTokens: config.maxOutputTokens,
      maxCallsPerReading: EDITORIAL_MAX_CALLS_PER_READING,
      timeoutMs: config.timeoutMs,
    },
    pricing: config.pricing,
  };
}

export function estimateCostUsd(inputTokens: number, outputTokens: number, pricing: EditorialPricing): number {
  return (
    (Math.max(0, inputTokens) * pricing.inputPerMillionUsd) / 1_000_000 +
    (Math.max(0, outputTokens) * pricing.outputPerMillionUsd) / 1_000_000
  );
}
