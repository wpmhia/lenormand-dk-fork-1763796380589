import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { generateHybridAnswer } from "./answer";
import { buildDeterministicReading } from "./nlg";
import { getDailyCardContent } from "../../../lib/daily-card-content";
import type { SpreadId } from "../../../lib/spread-definitions";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const outDir = resolve(root, "experiments/shadow/hybrid/results");
mkdirSync(outDir, { recursive: true });
const corpus = JSON.parse(readFileSync(resolve(root, "experiments/shadow/corpus.json"), "utf8")) as {
  id: string; spreadId: SpreadId; question: string; originalQuestion?: string; cardIds: number[];
}[];
const gtDepth = JSON.parse(readFileSync(resolve(root, "experiments/shadow/gt-depth-cases.json"), "utf8")) as {
  id: string; spreadId: SpreadId; question: string; cardIds: number[];
}[];
const followUp = { id: "follow-up-obstacle", spreadId: "sentence-5" as SpreadId, question: "What stands in the way?", originalQuestion: "Will my relationship improve?", cardIds: [24, 21, 33, 2, 25] };

interface HybridRow {
  id: string;
  spreadId: SpreadId;
  question: string;
  answer: string | null;
  reading: string;
  answerUsage: { inputTokens: number; cachedInputTokens: number; uncachedInputTokens: number; outputTokens: number };
  answerCostPeakUsd: number;
  answerCostOffpeakUsd: number;
  answerLatencyMs: number;
  readingWordCount: number;
  nlgProviderCostUsd: 0;
}

async function runCase(c: typeof corpus[number]): Promise<HybridRow> {
  if (c.spreadId === "daily-card") {
    const daily = getDailyCardContent(c.cardIds[0] ?? 0);
    const nlg = buildDeterministicReading({ spreadId: c.spreadId, cardIds: c.cardIds, significatorPreference: "both" });
    return {
      id: c.id,
      spreadId: c.spreadId,
      question: c.question,
      answer: daily ? `${daily.headline} ${daily.interpretation}` : null,
      reading: nlg.reading,
      answerUsage: { inputTokens: 0, cachedInputTokens: 0, uncachedInputTokens: 0, outputTokens: 0 },
      answerCostPeakUsd: 0,
      answerCostOffpeakUsd: 0,
      answerLatencyMs: 0,
      readingWordCount: nlg.wordCount,
      nlgProviderCostUsd: 0,
    };
  }
  const answer = await generateHybridAnswer({
    spreadId: c.spreadId,
    question: c.question,
    originalQuestion: c.originalQuestion,
    cardIds: c.cardIds,
    significatorPreference: "both",
    houseFacts: "none",
  });
  const nlg = buildDeterministicReading({
    spreadId: c.spreadId,
    cardIds: c.cardIds,
    significatorPreference: "both",
  });
  return {
    id: c.id,
    spreadId: c.spreadId,
    question: c.question,
    answer: answer.answer,
    reading: nlg.reading,
    answerUsage: answer.usage,
    answerCostPeakUsd: answer.costPeakUsd,
    answerCostOffpeakUsd: answer.costOffpeakUsd,
    answerLatencyMs: answer.latencyMs,
    readingWordCount: nlg.wordCount,
    nlgProviderCostUsd: 0,
  };
}

const rows: HybridRow[] = [];
for (const c of [...corpus, followUp]) {
  const row = await runCase(c);
  rows.push(row);
  console.log(`${c.id} answer=${row.answerUsage.outputTokens} out, reading=${row.readingWordCount} words`);
}

const multilingualQuestions = [
  ["English", "Will my relationship improve?"],
  ["Dutch", "Zal mijn relatie verbeteren?"],
  ["German", "Wird sich meine Beziehung verbessern?"],
  ["Danish", "Vil mit forhold blive bedre?"],
  ["French", "Ma relation va-t-elle s'améliorer ?"],
  ["Spanish", "¿Mejorará mi relación?"],
  ["Japanese", "私の恋愛関係は改善しますか？"],
] as const;
const languageSamples: HybridRow[] = [];
for (const [label, question] of multilingualQuestions) {
  const row = await runCase({ id: `sample-${label.toLowerCase()}`, spreadId: "sentence-3", question, cardIds: [24, 21, 33] });
  languageSamples.push(row);
}
const gtSamples: HybridRow[] = [];
for (const id of ["real-world-nl", "real-world-de", "real-world-es"]) {
  const item = gtDepth.find((c) => c.id === id)!;
  const row = await runCase({ id: item.id, spreadId: item.spreadId, question: item.question, cardIds: item.cardIds });
  gtSamples.push(row);
}

function summarize(rows: HybridRow[]) {
  const completed = rows.filter((r) => r.answer);
  const avg = (fn: (r: HybridRow) => number) => completed.reduce((sum, r) => sum + fn(r), 0) / completed.length;
  return {
    attempts: rows.length,
    completed: completed.length,
    avgInputTokens: Math.round(avg((r) => r.answerUsage.inputTokens)),
    avgCachedInputTokens: Math.round(avg((r) => r.answerUsage.cachedInputTokens)),
    avgUncachedInputTokens: Math.round(avg((r) => r.answerUsage.uncachedInputTokens)),
    avgOutputTokens: Math.round(avg((r) => r.answerUsage.outputTokens)),
    avgAnswerWords: Math.round(avg((r) => (r.answer ?? "").split(/\s+/).filter(Boolean).length)),
    avgReadingWords: Math.round(avg((r) => r.readingWordCount)),
    avgCostPeakUsd: Number(avg((r) => r.answerCostPeakUsd).toFixed(10)),
    avgCostOffpeakUsd: Number(avg((r) => r.answerCostOffpeakUsd).toFixed(10)),
    costPer10000PeakUsd: Number((avg((r) => r.answerCostPeakUsd) * 10000).toFixed(4)),
    costPer10000OffpeakUsd: Number((avg((r) => r.answerCostOffpeakUsd) * 10000).toFixed(4)),
    nlgProviderCostUsd: 0,
  };
}
const bySpread: Record<string, unknown> = {};
for (const spread of [...new Set(corpus.map((c) => c.spreadId))]) {
  bySpread[spread] = summarize(rows.filter((r) => r.spreadId === spread));
}
const report = {
  generatedAt: new Date().toISOString(),
  architecture: "hybrid-english-answer-plus-deterministic-english-nlg",
  interfaceLanguage: "en",
  answerLanguage: "en",
  readingLanguage: "en",
  summary: summarize(rows),
  bySpread,
  languageSamples,
  gtSamples,
  rows,
};
writeFileSync(resolve(outDir, "hybrid-results.json"), `${JSON.stringify(report, null, 2)}\n`);

const sampleParts = [
  "# Hybrid prototype — complete sample Answers and Readings (English content)",
  "",
  `Generated ${report.generatedAt}. The application interface, DeepSeek Answer and deterministic NLG Reading are English-only. The original question is preserved in the result data (and in the app in history/Copy for AI); it is shown below in its original language.`,
  "",
  "## Same 3-card spread asked in seven languages",
  "",
];
for (const row of languageSamples) {
  sampleParts.push(`### ${row.id.replace("sample-", "")} question`, "", `Question (original): ${row.question}`, "", `**Answer (English):** ${row.answer}`, "", `**Reading (English, deterministic NLG):**`, "", row.reading, "");
}
sampleParts.push("## Grand Tableau samples (English Answer and Reading; original questions preserved)", "");
for (const row of gtSamples) {
  sampleParts.push(`### ${row.id}`, "", `Question (original): ${row.question}`, "", `**Answer (English):** ${row.answer}`, "", `**Reading (English, ${row.readingWordCount} words):**`, "", row.reading, "");
}
writeFileSync(resolve(outDir, "sample-readings.md"), `${sampleParts.join("\n")}\n`);

const oldA = JSON.parse(readFileSync(resolve(root, "experiments/shadow/results/run.json"), "utf8")) as { readings: any[] };
const oldD = JSON.parse(readFileSync(resolve(root, "experiments/shadow/results-d/run.json"), "utf8")) as { readings: any[] };
const comparisonIds = [
  "whip-fox-relationship",
  "love-distant",
  "reg-b-happy-divorce",
  "reg-d-divorce-restore",
  "grand-tableau-finance",
  "multilingual-dutch",
  "multilingual-spanish",
  "multilingual-japanese",
];
function seededOrder<T>(items: T[], seed: string): T[] {
  return items
    .map((item, idx) => ({ item, idx, hash: createHash("sha256").update(`${seed}:${idx}`).digest("hex") }))
    .sort((a, b) => a.hash.localeCompare(b.hash))
    .map((x) => x.item);
}
const blindParts = [
  "# Blind comparison — original NLG vs candidate D vs hybrid (English content)",
  "",
  "Three anonymous texts per case. Score only the supplied text. Original NLG and candidate D are archived results; hybrid is the prototype. All prototype Answers and Readings are English; the original question may be in another language.",
  "",
];
const key: any[] = [];
let sampleIndex = 0;
for (const id of comparisonIds) {
  const c = corpus.find((x) => x.id === id)!;
  const a = oldA.readings.find((r) => r.caseId === id && r.architecture === "A" && r.variant === "production");
  const d = oldD.readings.find((r) => r.caseId === id);
  const h = rows.find((r) => r.id === id)!;
  const candidates = [
    { architecture: "original-nlg", text: `Answer: ${a.answer}\n\nReading: ${a.explanation}` },
    { architecture: "candidate-D", text: `Answer: ${d.answer}\n\nReading: ${d.explanation}` },
    { architecture: "hybrid", text: `Answer: ${h.answer}\n\nReading: ${h.reading}` },
  ];
  const ordered = seededOrder(candidates, `hybrid-blind-${id}`);
  blindParts.push(`## ${id}`, "", `Original question: ${c.question}`, "", `Spread: ${c.spreadId}`, "");
  ordered.forEach((candidate, i) => {
    const blindId = `H${String(sampleIndex).padStart(2, "0")}-${String(i + 1)}`;
    sampleIndex += 1;
    blindParts.push(`### ${blindId}`, "", candidate.text, "");
    key.push({ blindId, caseId: id, architecture: candidate.architecture });
  });
}
writeFileSync(resolve(outDir, "blind-comparison.md"), `${blindParts.join("\n")}\n`);
writeFileSync(resolve(outDir, "blind-comparison-key.json"), `${JSON.stringify(key, null, 2)}\n`);

console.log(JSON.stringify({ summary: report.summary, bySpread }, null, 2));
