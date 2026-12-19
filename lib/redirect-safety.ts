export type RedirectSafetyFailure =
  | "invalid-protocol"
  | "credentials"
  | "invalid-format";

export type RedirectSafetyResult =
  | { ok: true; path: string }
  | { ok: false; reason: RedirectSafetyFailure };

/**
 * Validates a redirect destination and reduces it to a same-origin absolute path.
 *
 * Absolute http(s) URLs are reduced to their pathname/query/hash, never used as an external
 * destination. Protocol-relative URLs, backslash tricks, control characters, credentials and
 * non-web protocols (javascript:, data:, file:, vbscript:, ...) are rejected.
 */
export function sanitizeRedirectDestination(input: unknown): RedirectSafetyResult {
  if (typeof input !== "string") return { ok: false, reason: "invalid-format" };
  if (/[\u0000-\u001f\u007f]/.test(input)) return { ok: false, reason: "invalid-format" };
  const trimmed = input.trim();
  if (!trimmed || trimmed.includes("\\")) return { ok: false, reason: "invalid-format" };

  const isAbsolute = /^[a-z][a-z0-9+.-]*:/i.test(trimmed);
  if (!isAbsolute && (!trimmed.startsWith("/") || trimmed.startsWith("//"))) {
    return { ok: false, reason: "invalid-format" };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed, "https://internal.invalid");
  } catch {
    return { ok: false, reason: "invalid-format" };
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    return { ok: false, reason: "invalid-protocol" };
  }
  if (parsed.username || parsed.password) {
    return { ok: false, reason: "credentials" };
  }

  return { ok: true, path: `${parsed.pathname}${parsed.search}${parsed.hash}` };
}
