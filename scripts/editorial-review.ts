import { KNOWLEDGE_BANK } from "@/lib/interpretation/knowledge/bank";
import { buildNativeReading } from "@/lib/interpretation/narrative";
import type { SpreadId } from "@/lib/spread-definitions";
import { writeFileSync, mkdirSync } from "node:fs";

/**
 * Editorial review: copy-editor heuristics over the knowledge bank and representative
 * generated readings. Ported from AstroDroid's editorial-review.ts and adapted to English.
 * Automated checks cannot prove good prose; they catch the failure modes we know about.
 * Read the generated reports as complete texts as well.
 */

interface Finding {
  category: string;
  key: string;
  detail: string;
}

const HEDGES = [
  "perhaps", "maybe", "possibly", "it might be", "could be that", "it may be that",
  "it seems", "it would seem", "somewhat", "to some extent", "in some ways",
  "it is possible", "arguably", "i think", "not necessarily", "or so",
];

const COACHING = [
  "you will learn", "your journey", "your growth journey", "embrace", "leaning into",
  "holding space", "unlock your potential", "trust the process", "the universe",
  "spiritual journey", "inner work", "do the work", "show up for yourself",
  "you are becoming", "your higher self", "align with your truth",
];

const BANNED_NARRATIVE = [
  "the matter", "the forces at work", "more support than resistance",
  "the friendly side", "the weight of the story", "within these three positions",
];

const ASSUMPTION_PHRASES = [
  "you have learned", "as you know", "you remember when", "back when you",
  "you always", "you never", "as usual", "you are the kind of person",
];

const OPENINGS_TRACKED = 3;
const DUPLICATE_OVERLAP = 0.72;
const MAX_HEDGES = 3;
const MAX_AVG_PARAGRAPH_WORDS = 130;

function tokenSet(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s]/gu, " ")
      .split(/\s+/)
      .filter(Boolean),
  );
}

function overlap(a: string, b: string): number {
  const setA = tokenSet(a);
  const setB = tokenSet(b);
  if (!setA.size || !setB.size) return 0;
  let shared = 0;
  for (const token of setA) if (setB.has(token)) shared += 1;
  return shared / Math.min(setA.size, setB.size);
}

function sentences(text: string): string[] {
  return text.split(/(?<=[.!?])\s+/).filter(Boolean);
}

function overlapThreshold(a: string, b: string): number {
  const tokensA = tokenSet(a).size;
  const tokensB = tokenSet(b).size;
  const shortest = Math.min(tokensA, tokensB);
  if (shortest < 35) return 0.86;
  if (shortest < 80) return 0.8;
  return 0.72;
}

/** Template families that are deliberately parallel: person-card symmetry and subject-factored leads. */
function acceptedParallel(aKey: string, bKey: string): boolean {
  const pairA = aKey.match(/^pair\.(\d+)\.(\d+)$/);
  const pairB = bKey.match(/^pair\.(\d+)\.(\d+)$/);
  if (pairA && pairB) {
    const cardsA = new Set([Number(pairA[1]), Number(pairA[2])]);
    const cardsB = new Set([Number(pairB[1]), Number(pairB[2])]);
    const swapped = new Set([...cardsA].map((card) => (card === 28 ? 29 : card === 29 ? 28 : card)));
    if (cardsA.size === cardsB.size && [...swapped].every((card) => cardsB.has(card))) return true;
    if ([...cardsA].every((card) => cardsB.has(card))) return true;
    return false;
  }
  if (/^house\.28$/.test(aKey) && /^house\.29$/.test(bKey)) return true;
  const intentSuffix = (key: string) => {
    const parts = key.split(".");
    return parts.length >= 3 && parts[0] !== "pair" ? parts.slice(2).join(".") : null;
  };
  if (aKey.startsWith("question.") && bKey.startsWith("question.")) {
    return intentSuffix(aKey) !== null && intentSuffix(aKey) === intentSuffix(bKey);
  }
  if (aKey.startsWith("answer.") && bKey.startsWith("answer.")) {
    return intentSuffix(aKey) !== null && intentSuffix(aKey) === intentSuffix(bKey);
  }
  return false;
}

function reviewTexts(entries: Map<string, string>): Finding[] {
  const findings: Finding[] = [];

  for (const [key, text] of entries) {
    const lower = text.toLowerCase();

    for (const phrase of COACHING) {
      if (lower.includes(phrase)) {
        findings.push({ category: "coaching-language", key, detail: phrase });
      }
    }

    for (const phrase of BANNED_NARRATIVE) {
      if (lower.includes(phrase)) {
        findings.push({ category: "banned-generic-phrase", key, detail: phrase });
      }
    }

    for (const phrase of ASSUMPTION_PHRASES) {
      if (lower.includes(phrase)) {
        findings.push({ category: "unsupported-assumption", key, detail: phrase });
      }
    }

    const hedgeCount = HEDGES.filter((hedge) => new RegExp(`\\b${hedge}\\b`).test(lower)).length;
    if (hedgeCount >= MAX_HEDGES) {
      findings.push({ category: "hedge-density", key, detail: `${hedgeCount} hedges` });
    }

    const paragraphWords = text.split(/\s+/).filter(Boolean).length;
    if (paragraphWords > MAX_AVG_PARAGRAPH_WORDS) {
      findings.push({ category: "excessive-length", key, detail: `${paragraphWords} words` });
    }

    if (/[a-z]\s{2,}[a-z]/.test(text)) {
      findings.push({ category: "formatting", key, detail: "double space" });
    }
  }

  const byText = new Map<string, string[]>();
  for (const [key, text] of entries) {
    const list = byText.get(text) ?? [];
    list.push(key);
    byText.set(text, list);
  }
  for (const [text, keys] of byText) {
    if (keys.length > 1) {
      findings.push({ category: "duplicate-paragraph", key: keys.join(" <-> "), detail: text.slice(0, 60) });
    }
  }

  const keys = [...entries.keys()];
  const accepted: Finding[] = [];
  for (let i = 0; i < keys.length; i++) {
    for (let j = i + 1; j < keys.length; j++) {
      const a = entries.get(keys[i])!;
      const b = entries.get(keys[j])!;
      if (a === b) continue;
      const similarity = overlap(a, b);
      if (similarity > overlapThreshold(a, b)) {
        if (acceptedParallel(keys[i], keys[j])) {
          accepted.push({ category: "template-parallel-accepted", key: `${keys[i]} <-> ${keys[j]}`, detail: `${Math.round(similarity * 100)}% overlap` });
        } else {
          findings.push({ category: "near-duplicate", key: `${keys[i]} <-> ${keys[j]}`, detail: `${Math.round(similarity * 100)}% overlap` });
        }
      }
    }
  }
  findings.push(...accepted);

  const openers = new Map<string, string[]>();
  for (const [key, text] of entries) {
    if (key.startsWith("question.") || key.startsWith("answer.")) continue;
    const opener = text.split(/\s+/).slice(0, OPENINGS_TRACKED).join(" ").toLowerCase();
    const list = openers.get(opener) ?? [];
    list.push(key);
    openers.set(opener, list);
  }
  for (const [opener, keys] of openers) {
    if (keys.length >= 8) {
      findings.push({ category: "repeated-opener", key: opener, detail: `${keys.length} entries` });
    }
  }

  return findings;
}

const EDITORIAL_QUESTIONS: { question: string; label: string }[] = [
  { question: "Will my relationship improve?", label: "love-improve" },
  { question: "Does he still love me?", label: "love-feelings" },
  { question: "Is my partner cheating on me?", label: "love-deception" },
  { question: "Will we get back together?", label: "love-reconcile" },
  { question: "Should I marry him?", label: "marriage-decision" },
  { question: "Is he attracted to me?", label: "attraction" },
  { question: "Will he contact me again?", label: "contact" },
  { question: "Why is she not answering my messages?", label: "messages" },
  { question: "Will I get the job?", label: "job" },
  { question: "Should I change careers?", label: "career-change" },
  { question: "Will my business succeed?", label: "business" },
  { question: "What is happening with my finances?", label: "money" },
  { question: "Should I move house?", label: "housing" },
  { question: "Will I pass my exams?", label: "exams" },
  { question: "Is this trip safe?", label: "travel" },
  { question: "Will we have children soon?", label: "family" },
  { question: "Can this friendship be saved?", label: "friendship" },
  { question: "Am I growing in the right direction?", label: "growth" },
  { question: "Is my illness serious?", label: "health" },
  { question: "Should I stay or leave?", label: "decision" },
  { question: "What does today hold for me?", label: "daily" },
  { question: "What do I need to know right now?", label: "general" },
  { question: "When will I meet someone?", label: "timing" },
  { question: "What stands in the way of my promotion?", label: "obstacles" },
  { question: "What are his intentions?", label: "intentions" },
];

const EDITORIAL_LAYOUTS: { spreadId: SpreadId; cardIds: number[] }[] = [
  { spreadId: "single-card", cardIds: [16] },
  { spreadId: "daily-card", cardIds: [9] },
  { spreadId: "sentence-3", cardIds: [24, 21, 33] },
  { spreadId: "sentence-3", cardIds: [21, 23, 36] },
  { spreadId: "sentence-3", cardIds: [2, 31, 33] },
  { spreadId: "sentence-3", cardIds: [27, 6, 21] },
  { spreadId: "sentence-3", cardIds: [8, 33, 2] },
  { spreadId: "sentence-5", cardIds: [24, 21, 33, 2, 25] },
  { spreadId: "sentence-5", cardIds: [24, 12, 8, 31, 33] },
  { spreadId: "sentence-5", cardIds: [34, 23, 2, 15, 27] },
  { spreadId: "sentence-5", cardIds: [14, 19, 16, 35, 31] },
  { spreadId: "comprehensive", cardIds: [4, 22, 17, 8, 33, 2, 25, 31, 35] },
];

const REPRESENTATIVE_READINGS: { spreadId: SpreadId; question: string; cardIds: number[]; label: string }[] =
  EDITORIAL_QUESTIONS.flatMap((q, qi) =>
    EDITORIAL_LAYOUTS.filter((_, li) => (qi + li) % 5 === 0 || li < 2).map((layout) => ({
      spreadId: layout.spreadId,
      question: q.question,
      cardIds: layout.cardIds,
      label: `${q.label}-${layout.spreadId}-${layout.cardIds.length}`,
    })),
  );

async function main() {
  const bank = new Map(Object.entries(KNOWLEDGE_BANK));
  const findings = reviewTexts(bank);

  const reports: string[] = [];
  const readingFindings: Finding[] = [];

  for (const c of REPRESENTATIVE_READINGS) {
    const reading = await buildNativeReading({ spreadId: c.spreadId, question: c.question, cardIds: c.cardIds });
    reports.push(
      [
        `## ${c.label} — ${c.question}`,
        `Cards: ${reading.facts.cards.map((card) => card.name).join(", ")}`,
        `Direction: ${reading.plan.direction} · words: ${reading.wordCount}`,
        "",
        `ANSWER: ${reading.answer}`,
        "",
        "READING:",
        reading.reading,
        "",
        "TECHNICAL:",
        ...reading.technical.map((line) => `- ${line}`),
        "",
      ].join("\n"),
    );

    const paragraphs = reading.reading.split(/\n\n/).filter(Boolean);
    const entryMap = new Map<string, string>(paragraphs.map((p, i) => [`${c.label}#${i}`, p]));
    readingFindings.push(...reviewTexts(entryMap));
    for (const paragraph of paragraphs) {
      if (paragraph.length > 900) {
        readingFindings.push({ category: "excessive-length", key: c.label, detail: `${paragraph.split(/\s+/).length} words` });
      }
    }
  }

  const byCategory = new Map<string, number>();
  for (const finding of [...findings, ...readingFindings]) {
    byCategory.set(finding.category, (byCategory.get(finding.category) ?? 0) + 1);
  }

  const lines: string[] = [];
  lines.push("EDITORIAL REVIEW");
  lines.push("================");
  lines.push("");
  lines.push("Bank entries reviewed: " + bank.size);
  lines.push("Readings generated: " + REPRESENTATIVE_READINGS.length);
  lines.push("");
  lines.push("Findings by category:");
  for (const [category, count] of [...byCategory.entries()].sort((a, b) => b[1] - a[1])) {
    lines.push(`  ${category}: ${count}`);
  }
  lines.push("");
  const all = [...findings, ...readingFindings];
  for (const finding of all.slice(0, 120)) {
    lines.push(`[${finding.category}] ${finding.key} — ${finding.detail}`);
  }
  if (all.length > 120) lines.push(`… and ${all.length - 120} more`);
  lines.push("");
  lines.push("=== Representative readings (read these as complete texts) ===");
  lines.push("");

  mkdirSync("docs/interpretation", { recursive: true });
  writeFileSync("docs/interpretation/editorial-report.md", lines.join("\n"));
  writeFileSync("docs/interpretation/example-readings.md", reports.join("\n"));

  console.log(`Bank findings: ${findings.length}, reading findings: ${readingFindings.length}`);
  console.log("By category:", JSON.stringify([...byCategory.entries()]));
  console.log("Wrote docs/interpretation/editorial-report.md and docs/interpretation/example-readings.md");
}

void main();
