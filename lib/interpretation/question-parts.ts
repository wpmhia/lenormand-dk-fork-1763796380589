/** Sentence/clause splitting used only for explicit alternatives and timing choices. */
const INTERROGATIVE = "(?:what|will|would|should|can|could|does|do|is|are|why|how|when|where|who|which|whether)";
const TIME_EXPRESSION =
  "tonight|today|now|tomorrow|later|this (?:evening|morning|afternoon|night|week|weekend)|next (?:day|week|weekend|month|year)";

export function splitQuestionClauses(question: string): string[] {
  const trimmed = question.trim();
  if (!trimmed) return [];
  const sentences = trimmed
    .split(/(?<=[?.!;])\s+|\n+/)
    .map((part) => part.trim())
    .filter(Boolean);
  const clauses: string[] = [];
  const conjunctionBreak = new RegExp(
    `,\\s*and\\s+(?=${INTERROGATIVE}\\b)|\\s+and\\s+(?=${INTERROGATIVE}\\b)`,
    "i",
  );
  for (const sentence of sentences) {
    const pieces = sentence
      .split(conjunctionBreak)
      .map((part) => part.trim().replace(/^and\s+/i, "").replace(/[?]+$/g, "").trim())
      .filter((part) => part.length > 0);
    if (pieces.length) clauses.push(...pieces);
  }
  return clauses;
}

export function isTimingChoice(text: string): boolean {
  return new RegExp(`\\b(?:${TIME_EXPRESSION})\\b`, "i").test(text) && /\bor\b/i.test(text);
}

/** A hypothetical, conditional or merely supposed statement is not an established event. */
export function isHypotheticalReference(text: string, conditional = false): boolean {
  if (
    conditional &&
    /\b(?:say|says|said|tell|tells|told|ask|asks|asked|mention\w*|think\w*|thought|claim\w*|report\w*)\b/i.test(text)
  ) {
    return true;
  }
  return /\b(?:what if|if|whether|suppose|supposing|assuming|imagine|might|maybe|possibly|perhaps|allegedly|rumou?red|supposedly)\b/i.test(
    text,
  );
}
