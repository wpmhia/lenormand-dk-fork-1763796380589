import { KNOWLEDGE_BANK } from "@/lib/interpretation/knowledge/bank";
import { writeFileSync } from "node:fs";

/**
 * Development-time English language check over the knowledge bank, using the public
 * LanguageTool API. Never a production dependency, never receives user readings.
 * Throttled and chunked; prints per-rule counts with the offending entries.
 */

const API_URL = "https://api.languagetool.org/v2/check";
const CHUNK_CHARS = 3_500;
const THROTTLE_MS = 1_300;

interface OffsetEntry {
  key: string;
  start: number;
}

interface Match {
  rule: { id: string; description?: string };
  offset: number;
  length: number;
  context: { text: string; offset: number };
  replacements: { value: string }[];
  message: string;
}

async function checkChunk(text: string, entries: OffsetEntry[]): Promise<Match[]> {
  const body = new URLSearchParams({
    text,
    language: "en-US",
    level: "picky",
    disabledRules: "WHITESPACE_RULE,EN_QUOTES",
  });
  const response = await fetch(API_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });
  if (!response.ok) {
    throw new Error(`LanguageTool returned ${response.status}`);
  }
  const data = (await response.json()) as { matches: Match[] };
  for (const match of data.matches) {
    for (const entry of entries) {
      if (match.offset >= entry.start) {
        (match as Match & { bankKey?: string }).bankKey = entry.key;
        break;
      }
    }
  }
  return data.matches;
}

async function main() {
  const allMatches = new Map<string, Match[]>();
  let chunk = "";
  let entries: OffsetEntry[] = [];

  const flush = async () => {
    if (!chunk.trim()) return;
    const matches = await checkChunk(chunk, entries);
    for (const match of matches) {
      const key = (match as Match & { bankKey?: string }).bankKey ?? "unknown";
      const list = allMatches.get(key) ?? [];
      list.push(match);
      allMatches.set(key, list);
    }
    chunk = "";
    entries = [];
    await new Promise((resolve) => setTimeout(resolve, THROTTLE_MS));
  };

  for (const [key, text] of Object.entries(KNOWLEDGE_BANK)) {
    if (chunk.length + text.length + 1 > CHUNK_CHARS) {
      await flush();
    }
    entries.push({ key, start: chunk.length });
    chunk += (chunk ? "\n" : "") + text;
  }
  await flush();

  const byRule = new Map<string, { count: number; examples: string[] }>();
  for (const [key, matches] of allMatches) {
    for (const match of matches) {
      const ruleId = match.rule.id;
      const entry = byRule.get(ruleId) ?? { count: 0, examples: [] };
      entry.count += 1;
      if (entry.examples.length < 3) {
        entry.examples.push(`${key}: ${match.message} → "${match.context.text.slice(match.context.offset, match.context.offset + match.length)}"`);
      }
      byRule.set(ruleId, entry);
    }
  }

  const lines: string[] = ["LANGUAGETOOL CHECK (development only)", ""];
  for (const [ruleId, info] of [...byRule.entries()].sort((a, b) => b[1].count - a[1].count)) {
    lines.push(`${ruleId}: ${info.count}`);
    for (const example of info.examples) lines.push(`   ${example}`);
  }
  if (byRule.size === 0) lines.push("No findings.");

  writeFileSync("docs/interpretation/languagetool-report.md", lines.join("\n"));
  console.log(lines.slice(0, 40).join("\n"));
}

void main();
