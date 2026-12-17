import { CARD_PROFILES } from "@/lib/interpretation/knowledge/cards";
import { pairKey } from "@/lib/interpretation/structured-facts";
import type { EditorialBrief } from "./brief";
import type { EditorialReading } from "./types";
import { estimateTokens } from "./tokens";

const ALL_CARD_NAMES = Object.values(CARD_PROFILES).map((profile) => profile.name);
const CARD_BY_NAME = new Map(
  Object.values(CARD_PROFILES).map((profile) => [profile.name, profile.id] as const),
);
const CARD_NAME_REGEX = new RegExp(
  `\\b(?:${[...ALL_CARD_NAMES].sort((a, b) => b.length - a.length).join("|")})\\b`,
  "g",
);
const CAPITALISED_CARD_REGEX = new RegExp(
  `\\b(?:${[...ALL_CARD_NAMES].sort((a, b) => b.length - a.length).join("|")})\\b`,
);
const PAIR_WORDS =
  "and|with|plus|beside|next to|near|against|meets|meet|joins|combines with|followed by|into";

const BANNED_PROSE = [
  /the difficulty holds its place/i,
  /without relief/i,
  /the way through arrives after the obstacle/i,
  /the other positions make room for it/i,
  /the centre card remains the point to return to/i,
  /the cards give a divided answer/i,
  /holds the centre with/i,
  /completes the grid with/i,
  /the forces at work/i,
  /more support than resistance/i,
  /the friendly side/i,
  /the weight of the story/i,
  /within these three positions/i,
  /your journey/i,
  /holding space/i,
  /unlock your potential/i,
  /trust the process/i,
  /align with your truth/i,
  /rule fired/i,
  /priority level/i,
  /selection order/i,
];

const ABSOLUTE_CLAIMS = [
  /\b(?:is|are|will be|remains?|stands?)\s+guaranteed\b/i,
  /\bguarantees?\s+(?:that|you|it|this|the)\b/i,
  /\bwill definitely\b/i,
  /\bdefinitely will\b/i,
  /\binevitable\b/i,
  /\bcannot fail\b/i,
  /\bcan't fail\b/i,
  /\bwithout a doubt\b/i,
  /\b100\s*%/,
];

const UNSUPPORTED_PRIVATE_CLAIMS = [
  /\b(?:is|has been)\s+cheating\b/gi,
  /\bwill cheat\b/gi,
  /\bhas cheated\b/gi,
  /\bis having an affair\b/gi,
  /\b(?:he|she|your partner)\s+(?:loves you|does not love you|is lying to you|is hiding something)\b/gi,
];
const NEGATED_CLAIM_PREFIX = /\b(?:not|cannot|can't|never|doesn't|does not|do not|don't|no evidence|without|rather than|not establish|not confirm|not prove)\b[^.]{0,90}$/i;

const DATE_PATTERN =
  /\b(?:January|February|March|April|May|June|July|August|September|October|November|December|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)\b|\b\d{1,2}[/.]\d{1,2}(?:[/.]\d{2,4})?\b|\b20\d{2}\b/;

export interface EditorialCandidate extends EditorialReading {}

export type ParseResult =
  | { ok: true; value: EditorialCandidate }
  | { ok: false; issues: string[] };

export function parseEditorialResponse(content: string): ParseResult {
  let raw = content.trim();
  if (!raw) return { ok: false, issues: ["empty-response"] };
  raw = raw.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return { ok: false, issues: ["response-not-object"] };
    }
    const record = parsed as Record<string, unknown>;
    const answer = typeof record.answer === "string" ? record.answer.trim() : "";
    const reading = typeof record.reading === "string" ? record.reading.trim() : "";
    const issues: string[] = [];
    if (!answer) issues.push("answer-missing");
    if (!reading) issues.push("reading-missing");
    if (issues.length) return { ok: false, issues };
    return { ok: true, value: { answer, reading } };
  } catch {
    return { ok: false, issues: ["response-not-json"] };
  }
}

function cardNamesIn(text: string): string[] {
  return [...new Set(text.match(CARD_NAME_REGEX) ?? [])];
}

function relationPairsIn(text: string): [string, string][] {
  const names = [...ALL_CARD_NAMES].sort((a, b) => b.length - a.length).join("|");
  const regex = new RegExp(
    `\\b(${names})\\b\\s*(?:${PAIR_WORDS})\\s*\\b(${names})\\b`,
    "g",
  );
  const pairs: [string, string][] = [];
  let match: RegExpExecArray | null;
  while ((match = regex.exec(text)) !== null) {
    if (match[1] !== match[2]) pairs.push([match[1]!, match[2]!]);
  }
  return pairs;
}

function words(text: string): number {
  return text.split(/\s+/).filter(Boolean).length;
}

export function validateEditorialResponse(
  candidate: EditorialCandidate,
  brief: EditorialBrief,
): { ok: boolean; issues: string[] } {
  const issues: string[] = [];
  const answer = candidate.answer.trim();
  const reading = candidate.reading.trim();
  if (!answer) issues.push("answer-empty");
  if (!reading) issues.push("reading-empty");
  if (issues.length) return { ok: false, issues };

  const combined = `${answer}\n${reading}`;
  const sourceCombined = `${brief.question}\n${brief.normalizedQuestion ?? ""}\n${brief.native.answer}\n${brief.native.reading}`;
  const drawn = new Set(brief.drawnCardNames);

  if (words(answer) > 65) issues.push("answer-too-long");
  if (words(reading) > 170) issues.push("reading-too-long");
  if (words(answer) + words(reading) < 12) issues.push("too-short");
  if (estimateTokens(combined) > 240) issues.push("output-token-budget-exceeded");

  for (const pattern of BANNED_PROSE) {
    if (pattern.test(combined)) issues.push(`banned-prose:${pattern.source}`);
  }
  for (const pattern of ABSOLUTE_CLAIMS) {
    if (pattern.test(combined)) issues.push(`absolute-claim:${pattern.source}`);
  }
  if (/\d+(?:\.\d+)?\s*%/.test(combined)) issues.push("unsupported-percentage");
  for (const pattern of UNSUPPORTED_PRIVATE_CLAIMS) {
    pattern.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = pattern.exec(combined)) !== null) {
      const prefix = combined.slice(Math.max(0, match.index - 100), match.index);
      if (!NEGATED_CLAIM_PREFIX.test(prefix)) {
        issues.push(`unsupported-private-claim:${match[0]}`);
        break;
      }
    }
  }
  if (brief.analysis.nuances?.includes("fear-framed") && !/\b(fear|feared|fearful|afraid|concern|worry|worried|anxiety|anxious)\b/i.test(combined)) {
    issues.push("missing-fear-distinction");
  }
  if (brief.analysis.nuances?.includes("recurrence") && !/\b(again|repeat|repeating|recurrence|recurring|resurface|resurfacing|same pattern|return)\b/i.test(combined)) {
    issues.push("missing-recurrence-distinction");
  }
  if (brief.analysis.nuances?.includes("trust-restoration") && !/\b(trust|rebuild|restore|recover)\b/i.test(combined)) {
    issues.push("missing-trust-distinction");
  }
  if (brief.analysis.nuances?.includes("present-love") && !/\b(love|affection|feeling|feelings|warmth|care)\b/i.test(combined)) {
    issues.push("missing-love-distinction");
  }

  const mentioned = cardNamesIn(combined);
  for (const name of mentioned) {
    if (!drawn.has(name)) issues.push(`undrawn-card:${name}`);
  }
  // Capitalised Lenormand card names that are not in the drawn spread are an invention.
  const capitalised = combined.match(CAPITALISED_CARD_REGEX) ?? [];
  for (const name of new Set(capitalised)) {
    if (!drawn.has(name)) issues.push(`undrawn-card:${name}`);
  }

  const allowedPairs = new Set(brief.allowedPairs);
  for (const [left, right] of relationPairsIn(combined)) {
    const leftId = CARD_BY_NAME.get(left);
    const rightId = CARD_BY_NAME.get(right);
    if (!leftId || !rightId) continue;
    if (!allowedPairs.has(pairKey(leftId, rightId))) {
      issues.push(`invented-relationship:${left}+${right}`);
    }
  }

  const dateMatch = DATE_PATTERN.exec(combined);
  if (dateMatch && !sourceCombined.toLowerCase().includes(dateMatch[0].toLowerCase())) {
    issues.push(`invented-date:${dateMatch[0]}`);
  }

  if (/\bsymbolic reading\b/i.test(sourceCombined) && !/\bsymbolic reading\b/i.test(combined)) {
    issues.push("missing-symbolic-limit");
  }
  if (/\bnot a medical assessment\b/i.test(sourceCombined) && !/\b(?:medical assessment|doctor)\b/i.test(combined)) {
    issues.push("missing-medical-limit");
  }
  if (/\bnot legal advice\b/i.test(sourceCombined) && !/\blawyer\b/i.test(combined)) {
    issues.push("missing-legal-limit");
  }
  if (/\bnot a financial assessment\b/i.test(sourceCombined) && !/\b(?:financial assessment|adviser|advisor)\b/i.test(combined)) {
    issues.push("missing-financial-limit");
  }
  if (/\bprivate thoughts\b/i.test(sourceCombined) && !/\b(?:private thoughts|cannot establish|does not establish|rather than confirming)\b/i.test(combined)) {
    issues.push("missing-epistemic-limit");
  }
  if (/\brephras/i.test(sourceCombined) && !/\b(?:rephras|general picture)\b/i.test(combined)) {
    issues.push("missing-general-question-honesty");
  }

  const sentences = combined
    .split(/(?<=[.!?])\s+/)
    .map((sentence) => sentence.trim().toLowerCase())
    .filter((sentence) => sentence.length > 30);
  if (sentences.length !== new Set(sentences).size) issues.push("duplicate-sentence");

  if (/<[^>]+>|\[[^\]]*\]\([^)]*\)/.test(combined)) issues.push("markdown-not-allowed");

  return { ok: issues.length === 0, issues: [...new Set(issues)] };
}
