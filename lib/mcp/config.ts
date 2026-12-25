export const MCP_SERVER_NAME = "dk.lenormand/mcp";
export const MCP_SERVER_TITLE = "Lenormand.dk";
export const MCP_SERVER_VERSION = "0.1.0";
export const MCP_ENDPOINT_URL = "https://lenormand.dk/api/mcp";
export const MCP_REGISTRY_URL: string | null = null;
export const DEFAULT_MCP_SPREAD_ID = "sentence-5" as const;

export const MCP_SERVER_INSTRUCTIONS = [
  "Lenormand.dk provides traditional Lenormand readings through a deterministic interpretation engine.",
  "Use the returned reading as the authoritative interpretation.",
  "Preserve the drawn cards, their positions, valid combinations, houses and spread geometry.",
  "Formulate a direct answer to the original question without inventing additional card meanings, combinations or conclusions.",
  "Present symbolic interpretations as such.",
  "When a subject gender is supplied, use it only for pronouns referring to the person asked about; never apply it to other people, and when unspecified do not guess gender from names.",
  "Questions may be in any language; the native reading is returned in English.",
].join(" ");

export const MCP_TOOLS = {
  create_reading: {
    title: "Create Lenormand reading",
    description:
      "Draw cards with secure randomness for a supported spread and return the authoritative native Lenormand reading. Uses the traditional 5-Card Sentence (sentence-5) when no spread is specified. No AI model is called.",
  },
  interpret_spread: {
    title: "Interpret card layout",
    description:
      "Interpret an existing ordered card layout without drawing new cards. A spread identifier is required, and card count, identifiers, duplicates and spread compatibility are validated against the native spread registry.",
  },
  get_card_meaning: {
    title: "Get card meaning",
    description:
      "Return the existing traditional meaning of one Lenormand card from the authoritative 36-card catalogue.",
  },
  list_spreads: {
    title: "List supported spreads",
    description:
      "List every supported spread, its card count, layout and description directly from the native spread registry.",
  },
} as const;

export interface McpConfig {
  rateLimitPerMinute: number;
  maxBodyBytes: number;
  allowedOrigins: string[];
  allowAnyOrigin: boolean;
  isProduction: boolean;
}

const DEFAULT_ALLOWED_ORIGINS = [
  "https://lenormand.dk",
  "https://www.lenormand.dk",
];
const DEFAULT_RATE_LIMIT = 60;
const DEFAULT_MAX_BODY_BYTES = 32_000;

function boundedInt(
  value: string | undefined,
  fallback: number,
  min: number,
  max: number,
): number {
  if (value === undefined || value.trim() === "") return fallback;
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.max(min, Math.min(max, Math.round(parsed)));
}

function parseAllowedOrigins(raw: string | undefined): {
  origins: string[];
  allowAny: boolean;
} {
  const entries = (raw ?? "")
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean);
  if (!entries.length)
    return { origins: DEFAULT_ALLOWED_ORIGINS, allowAny: false };
  if (entries.includes("*"))
    return { origins: DEFAULT_ALLOWED_ORIGINS, allowAny: true };
  const origins: string[] = [];
  for (const entry of entries) {
    try {
      origins.push(new URL(entry).origin);
    } catch {
      // Invalid origin entries are ignored rather than allowing a malformed match.
    }
  }
  return {
    origins: origins.length ? origins : DEFAULT_ALLOWED_ORIGINS,
    allowAny: false,
  };
}

export function readMcpConfig(
  env: Record<string, string | undefined> = process.env,
): McpConfig {
  const parsed = parseAllowedOrigins(env.MCP_ALLOWED_ORIGINS);
  return {
    rateLimitPerMinute: boundedInt(
      env.MCP_RATE_LIMIT_PER_MINUTE,
      DEFAULT_RATE_LIMIT,
      1,
      10_000,
    ),
    maxBodyBytes: boundedInt(
      env.MCP_MAX_BODY_BYTES,
      DEFAULT_MAX_BODY_BYTES,
      1_024,
      262_144,
    ),
    allowedOrigins: parsed.origins,
    allowAnyOrigin: parsed.allowAny,
    isProduction: env.NODE_ENV === "production",
  };
}

export function isOriginAllowed(
  origin: string | null,
  config: McpConfig,
): boolean {
  // Server-to-server MCP clients do not send an Origin header.
  if (!origin) return true;
  if (config.allowAnyOrigin) return true;
  try {
    const parsed = new URL(origin);
    if (config.allowedOrigins.includes(parsed.origin)) return true;
    if (
      !config.isProduction &&
      (parsed.hostname === "localhost" ||
        parsed.hostname === "127.0.0.1" ||
        parsed.hostname === "[::1]")
    ) {
      return true;
    }
  } catch {
    return false;
  }
  return false;
}
