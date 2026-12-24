import { readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { generateHybridAnswer } from "./answer";
const root = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const corpus = JSON.parse(readFileSync(resolve(root, "experiments/shadow/corpus.json"), "utf8")) as any[];
const gtDepth = JSON.parse(readFileSync(resolve(root, "experiments/shadow/gt-depth-cases.json"), "utf8")) as any[];
const cases = [
  { ...gtDepth.find((c) => c.id === "real-world-nl"), id: "real-world-nl" },
  corpus.find((c) => c.id === "reg-d-divorce-restore"),
  corpus.find((c) => c.id === "grand-tableau-finance"),
];
const rows = [];
for (const c of cases) {
  const result = await generateHybridAnswer({
    spreadId: "grand-tableau",
    question: c.question,
    cardIds: c.cardIds,
    significatorPreference: "both",
    locale: c.id === "real-world-nl" ? "nl" : "en",
    houseFacts: "compact",
  });
  rows.push({ id: c.id, ...result });
  console.log(c.id, result.answer);
}
writeFileSync(resolve(root, "experiments/shadow/hybrid/results/compact-house-eval.json"), JSON.stringify(rows, null, 2) + "\n");
