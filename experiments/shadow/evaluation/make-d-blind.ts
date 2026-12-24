import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const corpus = JSON.parse(
  readFileSync(resolve(root, "experiments/shadow/corpus.json"), "utf8"),
) as { id: string; question: string; originalQuestion?: string; spreadId: string; cardIds: number[] }[];
const cards = JSON.parse(
  readFileSync(resolve(root, "public/data/cards.json"), "utf8"),
) as { id: number; name: string }[];
const cardName = new Map(cards.map((card) => [card.id, card.name]));
const abc = JSON.parse(
  readFileSync(resolve(root, "experiments/shadow/results/run.json"), "utf8"),
) as { readings: Record<string, unknown>[] };
const d = JSON.parse(
  readFileSync(resolve(root, "experiments/shadow/results-d/run.json"), "utf8"),
) as { readings: Record<string, unknown>[] };

interface Output {
  blindId: string;
  caseId: string;
  architecture: string;
  variant: string;
  answer: string;
  explanation: string;
  status: string;
}

function hashId(caseId: string, architecture: string, variant: string): string {
  return createHash("sha256")
    .update(`lenormand-shadow-v1:${caseId}:${architecture}:${variant}`)
    .digest("hex")
    .slice(0, 10);
}

const outputs: Output[] = [];
for (const reading of abc.readings) {
  const architecture = String(reading.architecture);
  const variant = String(reading.variant);
  if (
    (architecture === "A" && variant === "production") ||
    ((architecture === "B" || architecture === "C") && variant === "140")
  ) {
    outputs.push({
      blindId: hashId(String(reading.caseId), architecture, variant),
      caseId: String(reading.caseId),
      architecture,
      variant,
      answer: String(reading.answer ?? ""),
      explanation: String(reading.explanation ?? ""),
      status: String(reading.status),
    });
  }
}
for (const reading of d.readings) {
  outputs.push({
    blindId: hashId(String(reading.caseId), "D", "final"),
    caseId: String(reading.caseId),
    architecture: "D",
    variant: "final",
    answer: String(reading.answer ?? ""),
    explanation: String(reading.explanation ?? ""),
    status: String(reading.status),
  });
}

const outDir = resolve(root, "experiments/shadow/evaluation/d");
mkdirSync(outDir, { recursive: true });
const parts = [
  "# Blinded comparison — A / B / C / D",
  "",
  "Four anonymous complete readings are shown for each case in random order. Architecture labels are withheld. One additional anonymous candidate has been added to the three previously seen texts. Reuse your previously recorded dimension scores for blind IDs already present in primary-scores-e1/e2.csv; score the new IDs with the same rubric, then rerank all four texts per case from 1 (best) to 4 (worst).",
  "",
  "Record scores in d-ratings-e1.csv or d-ratings-e2.csv as instructed. Do not open any key file until scoring is complete.",
  "",
];

for (const caseItem of corpus) {
  const caseOutputs = outputs.filter((output) => output.caseId === caseItem.id);
  parts.push(`## ${caseItem.id}`, "");
  parts.push(`Question: ${caseItem.question}`, "");
  if (caseItem.originalQuestion) parts.push(`Earlier question: ${caseItem.originalQuestion}`, "");
  parts.push(
    `Spread: ${caseItem.spreadId}`,
    `Cards: ${caseItem.cardIds.map((id, index) => `${index + 1} ${cardName.get(id) ?? id}`).join(" | ")}`,
    "",
  );
  const ordered = caseOutputs
    .slice()
    .sort((a, b) =>
      createHash("sha256")
        .update(`order-d:${a.blindId}`)
        .digest("hex")
        .localeCompare(createHash("sha256").update(`order-d:${b.blindId}`).digest("hex")),
    );
  for (const output of ordered) {
    parts.push(`### ${output.blindId}`, "");
    parts.push(
      output.answer && output.explanation
        ? `Answer: ${output.answer}\n\nExplanation: ${output.explanation}`
        : `[no completed reading; status ${output.status}]`,
      "",
    );
  }
}
parts.push(
  "## Rubric notes",
  "",
  "- Directness: does it answer the actual question plainly, including a clear mixed/unclear answer?",
  "- Question fidelity: respects the question, wording, assumptions and context.",
  "- Traditional card fidelity: accurate contextual Lenormand senses; no forced or invented meanings.",
  "- Spread fidelity: exact card identities, positions, order, geometry, significators and houses.",
  "- Coherence: integrated and natural.",
  "- Unsupported claims: 5 = none, 1 = many invented events, motives, causes, facts or guarantees.",
  "- Appropriate uncertainty: calibrated symbolic tendency, neither false certainty nor evasive vagueness.",
  "- Language fidelity: in the original question's language (or English for English questions).",
  "",
  "Rank all four texts per case: 1 = best, 4 = worst, no ties unless truly indistinguishable.",
);
writeFileSync(resolve(outDir, "primary-with-d.md"), `${parts.join("\n")}\n`);

const header =
  "blind_id,case_id,directness,question_fidelity,traditional_card_fidelity,spread_fidelity,coherence,unsupported_claims,appropriate_uncertainty,language_fidelity,rank_within_case,notes";
const rows = corpus.flatMap((caseItem) =>
  outputs
    .filter((output) => output.caseId === caseItem.id)
    .sort((a, b) => a.blindId.localeCompare(b.blindId))
    .map((output) => `${output.blindId},${caseItem.id},,,,,,,,,`),
);
writeFileSync(
  resolve(outDir, "d-ratings-template.csv"),
  `${[header, ...rows].join("\n")}\n`,
);
writeFileSync(
  resolve(root, "experiments/shadow/results-d/combined-blind-key.json"),
  `${JSON.stringify(
    outputs.map(({ blindId, caseId, architecture, variant }) => ({
      blindId,
      caseId,
      architecture,
      variant,
    })),
    null,
    2,
  )}\n`,
);
console.log(JSON.stringify({ cases: corpus.length, outputs: outputs.length }, null, 2));
