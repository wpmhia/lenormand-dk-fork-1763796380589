import { mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { buildFollowUpReading, buildNativeReading } from "../lib/interpretation/narrative";
import { classifyQuestion } from "../lib/nlu/engine";
import { resolveQuestionAnalysis, routeQuestion } from "../lib/interpretation/question-router";
import { VALIDATION_CASES } from "../lib/nlu/validation";
import { TRAINING_CORPUS } from "../lib/nlu/corpus";
import { CARD_PROFILES } from "../lib/interpretation/knowledge/cards";
import { interpretPairContext } from "../lib/interpretation/contextual";
import type { SpreadId } from "../lib/spread-definitions";

const BANNED = [
  /the matter/i,
  /the forces at work/i,
  /more support than resistance/i,
  /the friendly side/i,
  /the weight of the story/i,
  /within these three positions/i,
];
const INTERNAL = /\b(confidence|probability|rule fired|selection order|priority level)\b/i;

interface CorpusCase {
  label: string;
  spreadId: SpreadId;
  question: string;
  cardIds: number[];
}

const CORPUS: CorpusCase[] = [
  { label: "love", spreadId: "sentence-3", question: "Will my relationship improve?", cardIds: [24, 21, 33] },
  { label: "love-context", spreadId: "sentence-5", question: "Why does my partner feel distant?", cardIds: [14, 19, 16, 35, 31] },
  { label: "marriage", spreadId: "sentence-3", question: "Is my marriage going to survive?", cardIds: [25, 21, 33] },
  { label: "attraction", spreadId: "sentence-3", question: "Is he attracted to me?", cardIds: [2, 31, 33] },
  { label: "communication", spreadId: "sentence-3", question: "Should I send him a message?", cardIds: [27, 6, 21] },
  { label: "family", spreadId: "sentence-3", question: "Will we have children soon?", cardIds: [13, 9, 31] },
  { label: "friendship", spreadId: "sentence-3", question: "Can this friendship be saved?", cardIds: [8, 33, 2] },
  { label: "career", spreadId: "sentence-3", question: "Will I get the job?", cardIds: [2, 31, 33] },
  { label: "business", spreadId: "sentence-5", question: "Is my business in trouble?", cardIds: [34, 23, 2, 15, 27] },
  { label: "money", spreadId: "sentence-3", question: "Why do my savings keep shrinking?", cardIds: [34, 23, 2] },
  { label: "housing", spreadId: "sentence-3", question: "Will we sell our house soon?", cardIds: [4, 17, 25] },
  { label: "education", spreadId: "sentence-3", question: "Will I pass my exams?", cardIds: [26, 16, 31] },
  { label: "travel", spreadId: "sentence-3", question: "Is this trip safe?", cardIds: [3, 31, 35] },
  { label: "development", spreadId: "sentence-3", question: "Am I growing in the right direction?", cardIds: [5, 16, 31] },
  { label: "health", spreadId: "sentence-3", question: "Will my surgery go well?", cardIds: [5, 8, 31] },
  { label: "decisions", spreadId: "sentence-3", question: "Should I stay or leave?", cardIds: [22, 6, 2] },
  { label: "single", spreadId: "single-card", question: "Does he still love me?", cardIds: [16] },
  { label: "daily", spreadId: "daily-card", question: "What does today hold for me?", cardIds: [9] },
  { label: "five-card", spreadId: "sentence-5", question: "Where is this relationship going?", cardIds: [24, 21, 33, 2, 25] },
  { label: "petit-tableau", spreadId: "comprehensive", question: "What does the next stretch of my career look like?", cardIds: [4, 22, 17, 8, 33, 2, 25, 31, 35] },
  { label: "grand-tableau", spreadId: "grand-tableau", question: "What is the outlook for my finances?", cardIds: Array.from({ length: 36 }, (_, index) => index + 1) },
  { label: "unseen-name", spreadId: "sentence-3", question: "How does Casey feel about me?", cardIds: [24, 18, 25] },
  { label: "ambiguous", spreadId: "sentence-3", question: "Will it work out?", cardIds: [2, 31, 33] },
  { label: "conditional", spreadId: "sentence-3", question: "What happens if I wait a month before deciding?", cardIds: [21, 23, 36] },
  { label: "unrelated", spreadId: "sentence-3", question: "How is the weather on Mars?", cardIds: [2, 31, 33] },
];

interface Comparison {
  label: string;
  cases: CorpusCase[];
}

const COMPARISONS: Comparison[] = [
  {
    label: "Same cards, different questions",
    cases: [
      { label: "love", spreadId: "sentence-5", question: "Will my relationship improve?", cardIds: [14, 19, 16, 35, 31] },
      { label: "career", spreadId: "sentence-5", question: "Will my career improve?", cardIds: [14, 19, 16, 35, 31] },
    ],
  },
  {
    label: "Same question, different cards",
    cases: [
      { label: "bright", spreadId: "sentence-3", question: "Will my relationship improve?", cardIds: [2, 31, 33] },
      { label: "heavy", spreadId: "sentence-3", question: "Will my relationship improve?", cardIds: [21, 23, 36] },
    ],
  },
  {
    label: "Reversed card sequence",
    cases: [
      { label: "forward", spreadId: "sentence-3", question: "Will my relationship improve?", cardIds: [24, 21, 33] },
      { label: "reversed", spreadId: "sentence-3", question: "Will my relationship improve?", cardIds: [33, 21, 24] },
    ],
  },
  {
    label: "Different central card",
    cases: [
      { label: "Mountain centre", spreadId: "sentence-3", question: "Will my relationship improve?", cardIds: [24, 21, 33] },
      { label: "Birds centre", spreadId: "sentence-3", question: "Will my relationship improve?", cardIds: [24, 12, 33] },
    ],
  },
  {
    label: "Positive and negative question formulations",
    cases: [
      { label: "positive", spreadId: "sentence-3", question: "Will my relationship improve?", cardIds: [24, 21, 33] },
      { label: "negative", spreadId: "sentence-3", question: "Is my relationship falling apart?", cardIds: [24, 21, 33] },
    ],
  },
  {
    label: "Ambiguous and unseen-name questions",
    cases: [
      { label: "ambiguous", spreadId: "sentence-3", question: "Will it work out?", cardIds: [2, 31, 33] },
      { label: "named person", spreadId: "sentence-3", question: "How does Casey feel about me?", cardIds: [24, 18, 25] },
    ],
  },
];

function tokens(text: string): Set<string> {
  return new Set(
    text.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, " ").split(/\s+/).filter((word) => word.length > 3),
  );
}

function jaccard(a: string, b: string): number {
  const left = tokens(a);
  const right = tokens(b);
  let shared = 0;
  for (const word of left) if (right.has(word)) shared += 1;
  return shared / Math.max(1, left.size + right.size - shared);
}

function renderReading(c: CorpusCase, result: Awaited<ReturnType<typeof buildNativeReading>>): string {
  return [
    `### ${c.label} — ${c.question}`,
    `Spread: ${c.spreadId} · Cards: ${result.facts.cards.map((card) => `${card.position}. ${card.name}`).join(", ")} · Direction: ${result.plan.direction}`,
    "",
    `**Answer:** ${result.answer}`,
    "",
    "**Your reading:**",
    "",
    result.reading,
    "",
  ].join("\n");
}

async function main() {
  mkdirSync("docs/interpretation", { recursive: true });

  // 1. Representative native readings.
  const exampleParts: string[] = ["# Representative native readings", ""];
  for (const c of CORPUS.slice(0, 16)) {
    const result = await buildNativeReading(c);
    exampleParts.push(renderReading(c, result));
  }
  writeFileSync("docs/interpretation/example-readings.md", exampleParts.join("\n"));

  // 2. Full quality corpus.
  const corpusParts: string[] = [
    "# Complete quality corpus",
    "",
    `${CORPUS.length} complete readings across all supported spreads and life domains.`,
    "",
  ];
  for (const c of CORPUS) {
    const result = await buildNativeReading(c);
    corpusParts.push(renderReading(c, result));
  }
  writeFileSync("docs/interpretation/quality-corpus.md", corpusParts.join("\n"));

  // 3. Controlled comparisons.
  const comparisonParts: string[] = ["# Controlled comparisons", ""];
  for (const comparison of COMPARISONS) {
    comparisonParts.push(`## ${comparison.label}`, "");
    for (const c of comparison.cases) {
      const result = await buildNativeReading(c);
      comparisonParts.push(renderReading(c, result));
    }
  }
  const followOriginal = await buildNativeReading({
    spreadId: "sentence-5",
    question: "Will my relationship improve?",
    cardIds: [24, 21, 33, 2, 25],
  });
  const follow = await buildFollowUpReading({
    spreadId: "sentence-5",
    question: "What stands in the way?",
    originalQuestion: "Will my relationship improve?",
    cardIds: [24, 21, 33, 2, 25],
  });
  comparisonParts.push("## Follow-up on the same cards", "");
  comparisonParts.push(renderReading({ label: "original", spreadId: "sentence-5", question: "Will my relationship improve?", cardIds: [24, 21, 33, 2, 25] }, followOriginal));
  comparisonParts.push(renderReading({ label: "follow-up", spreadId: "sentence-5", question: "What stands in the way?", cardIds: [24, 21, 33, 2, 25] }, follow));
  writeFileSync("docs/interpretation/controlled-comparisons.md", comparisonParts.join("\n"));

  // 4. Before/after comparison from the captured baseline.
  const baseline = JSON.parse(readFileSync("docs/interpretation/before-readings.json", "utf8")) as {
    id: string; spreadId: SpreadId; question: string; cardIds: number[]; originalQuestion?: string; answer: string; reading: string; direction?: string;
  }[];
  const beforeAfterParts: string[] = [
    "# Before and after: complete readings",
    "",
    "Baseline captured from the keyword-router + fixed paragraph bank engine before the semantic rewrite. After readings are generated by the contextual semantic pipeline in this repository.",
    "",
  ];
  for (const item of baseline) {
    const after = item.originalQuestion
      ? await buildFollowUpReading({
          spreadId: item.spreadId,
          question: item.question,
          originalQuestion: item.originalQuestion,
          cardIds: item.cardIds,
        })
      : await buildNativeReading({ spreadId: item.spreadId, question: item.question, cardIds: item.cardIds });
    beforeAfterParts.push(
      `## ${item.id} — ${item.question}`,
      `Spread: ${item.spreadId} · Cards: ${item.cardIds.map((id) => CARD_PROFILES[id]?.name).join(", ")}`,
      "",
      "### Before",
      "",
      `**Answer:** ${item.answer}`,
      "",
      item.reading,
      "",
      "### After",
      "",
      `**Answer:** ${after.answer}`,
      "",
      after.reading,
      "",
    );
  }
  writeFileSync("docs/interpretation/before-after-readings.md", beforeAfterParts.join("\n"));

  // 5. Metrics, validation and limitations.
  let ruleSubjectOk = 0;
  let ruleIntentOk = 0;
  let nluSubjectOk = 0;
  let nluIntentOk = 0;
  let hybridSubjectOk = 0;
  let hybridIntentOk = 0;
  for (const c of VALIDATION_CASES) {
    const rule = routeQuestion(c.question);
    const nlu = await classifyQuestion(c.question);
    const hybrid = resolveQuestionAnalysis(c.question, {}, nlu);

    const ruleSubjectMatch = c.subject === null ? rule.subject === null || rule.ambiguous : rule.subject === c.subject;
    const ruleIntentMatch = c.intent === null ? !rule.understood || rule.intent === null : rule.intent === c.intent;
    if (ruleSubjectMatch) ruleSubjectOk += 1;
    if (ruleIntentMatch) ruleIntentOk += 1;

    const nluSubject = nlu.subject.intent;
    const nluIntent = nlu.intent.intent;
    const nluSubjectMatch = c.subject === null ? nluSubject === "general" || nlu.subject.score < 0.3 : nluSubject === c.subject;
    const nluIntentMatch = c.intent === null ? nluIntent === "general" || nlu.intent.score < 0.3 : nluIntent === c.intent;
    if (nluSubjectMatch) nluSubjectOk += 1;
    if (nluIntentMatch) nluIntentOk += 1;

    const hybridSubject = hybrid.understood ? hybrid.subject : null;
    const hybridIntent = hybrid.understood ? hybrid.intent : null;
    const hybridSubjectMatch = c.subject === null ? hybridSubject === null || hybrid.ambiguous : hybridSubject === c.subject;
    const hybridIntentMatch = c.intent === null ? !hybrid.understood || hybridIntent === null : hybridIntent === c.intent;
    if (hybridSubjectMatch) hybridSubjectOk += 1;
    if (hybridIntentMatch) hybridIntentOk += 1;
  }
  const total = VALIDATION_CASES.length;
  const pct = (value: number) => `${((value / total) * 100).toFixed(1)}%`;

  const coldStart = performance.now();
  await buildNativeReading(CORPUS[0]!);
  const coldMs = performance.now() - coldStart;
  const warmStart = performance.now();
  const warmRuns = 20;
  for (let i = 0; i < warmRuns; i += 1) await buildNativeReading(CORPUS[0]!);
  const warmMs = (performance.now() - warmStart) / warmRuns;
  const classifyStart = performance.now();
  for (let i = 0; i < 50; i += 1) await classifyQuestion(CORPUS[i % CORPUS.length]!.question);
  const classifyMs = (performance.now() - classifyStart) / 50;
  const modelSize = statSync("lib/nlu/model.json").size;

  const generated = [];
  for (const c of CORPUS) generated.push(await buildNativeReading(c));
  let bannedHits = 0;
  let internalHits = 0;
  let undrawnCardHits = 0;
  for (let i = 0; i < generated.length; i += 1) {
    const text = `${generated[i]!.answer}\n${generated[i]!.reading}`;
    for (const pattern of BANNED) if (pattern.test(text)) bannedHits += 1;
    if (INTERNAL.test(text)) internalHits += 1;
    for (const profile of Object.values(CARD_PROFILES)) {
      if (new RegExp(`\\b${profile.name}\\b`).test(text) && !CORPUS[i]!.cardIds.includes(profile.id)) undrawnCardHits += 1;
    }
  }
  const love = await buildNativeReading(COMPARISONS[0]!.cases[0]!);
  const career = await buildNativeReading(COMPARISONS[0]!.cases[1]!);
  const workReduction = interpretPairContext(35, 25, "continuation", "relationships");
  const workCareer = interpretPairContext(35, 25, "continuation", "career");
  let pairCount = 0;
  for (let a = 1; a <= 36; a += 1) for (let b = a + 1; b <= 36; b += 1) {
    interpretPairContext(a, b, "modification", "relationships");
    interpretPairContext(a, b, "modification", "career");
    interpretPairContext(a, b, "modification", "housing");
    pairCount += 1;
  }

  const report = `# Reading quality and NLU report

Generated by \`bun run scripts/reading-quality-review.ts\`.

## What changed structurally

- Question understanding now uses a locally trained English NLP.js neural classifier (two separate readers: life domain and question intent), lazily loaded as a fixed \`lib/nlu/model.json\` artefact. Explicit deterministic rules remain for negation, conditionality, question structure, assumptions, sensitive stakes, out-of-domain rejection and ambiguous references.
- Card meanings are structured contextual semantics (\`lib/interpretation/knowledge/context.ts\`): each of the 36 cards has a domain-neutral core and life-domain expressions for relationships, marriage, friendship, family, communication, career, business, money, housing, education, travel, wellbeing and decisions.
- The 630 unordered pairs are interpreted contextually from the two cards' domain semantics plus the traditional relation class (\`lib/interpretation/contextual.ts\`) rather than by concatenating a fixed paragraph bank.
- Whole-spread narrative planning and realisation (\`lib/interpretation/contextual-narrative.ts\`) now selects the opening, centre, closing, key lines, houses and counter-currents, and writes connected prose with answer, reading and expandable details.
- The standard reading UI no longer exposes Subject/Question Type before the reading. An optional advanced correction sits behind Reading details and re-reads the same cards without redrawing; editing the question clears a manual correction.

## Held-out English validation (${total} cases)

Validation corpus: \`lib/nlu/validation.ts\`. It was never used for training. Some labels are interpretive (for example ambiguous questions legitimately accept a general reading), so these figures measure recognition tendency rather than truth.

| Reader | Subject | Intent |
| --- | --- | --- |
| Keyword router baseline (before) | ${pct(ruleSubjectOk)} | ${pct(ruleIntentOk)} |
| NLP.js classifiers alone | ${pct(nluSubjectOk)} | ${pct(nluIntentOk)} |
| Hybrid runtime pipeline | ${pct(hybridSubjectOk)} | ${pct(hybridIntentOk)} |

Training corpus: ${TRAINING_CORPUS.subject.length} subject utterances and ${TRAINING_CORPUS.intent.length} intent utterances. Model artefact: ${(modelSize / 1024).toFixed(0)} kB.

## Runtime and footprint

- Cold first native reading including lazy NLU model load: ${coldMs.toFixed(1)} ms.
- Warm native reading: ${warmMs.toFixed(1)} ms average over ${warmRuns} runs.
- Warm NLU classification: ${classifyMs.toFixed(1)} ms average over 50 questions.
- Model file: ${(modelSize / 1024).toFixed(0)} kB; no network requests, keys or per-reading cost.

## Narrative quality checks on ${CORPUS.length} complete readings

- Banned generic phrases found: ${bannedHits}.
- Internal machinery terms found: ${internalHits}.
- Undrawn card names found: ${undrawnCardHits}.
- Distinct complete readings: ${new Set(generated.map((item) => item.reading)).size}/${generated.length}.
- Same cards (Fox, Tower, Stars, Anchor, Sun), love vs career reading Jaccard overlap: ${jaccard(love.reading, career.reading).toFixed(2)}.
- Same pair (Anchor + Ring) in relationships vs career: "${workReduction.text}" / "${workCareer.text}".
- Contextual pair coverage swept: ${pairCount} pairs × relationships, career and housing.

## Interpretive limitations

- A deterministic NLG engine still uses authored semantic units and relation frames. The prose is more contextual and coherent than fixed paragraphs, but it cannot match every rhetorical choice of a large language model.
- Unseen idioms, heavy irony and non-English input are not understood. The application is English-only by design.
- Spelling correction covers short domain words within a small edit distance; unusual names or unrelated typos can still misroute a subject.
- Symbolic readings deliberately avoid claiming private thoughts, medical facts, legal outcomes or guaranteed events. Where evidence is ambiguous the reading says so.
- The semantic layer is only as good as the structured card/pair knowledge; adding new life domains requires reviewing both card contextual meanings and the intent corpus, then retraining the fixed model.
`;
  writeFileSync("docs/interpretation/quality-report.md", report);
  console.log("Wrote example-readings.md, quality-corpus.md, controlled-comparisons.md, before-after-readings.md, quality-report.md");
}

void main();
