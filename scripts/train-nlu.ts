import { writeFileSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { containerBootstrap } from "@nlpjs/core";
import { LangEn } from "@nlpjs/lang-en";
import { NluNeural, type NluJson } from "@nlpjs/nlu";
import { TRAINING_CORPUS, type CorpusItem } from "../lib/nlu/corpus";

const OUTPUT = resolve("lib/nlu/model.json");
const KINDS = ["subject", "intent"] as const;
type Kind = (typeof KINDS)[number];

const SETTINGS = {
  log: false,
  spellCheck: true,
  spellCheckDistance: 1,
  minLength: 6,
  useNoneFeature: true,
  filterZeros: true,
  keepStopwords: true,
} as const;

const container = containerBootstrap();
container.use(LangEn);

function round(value: number): number {
  return Math.round(value * 10_000) / 10_000;
}

async function train(kind: Kind, corpus: CorpusItem[]): Promise<NluJson> {
  const nlu = new NluNeural({ container, locale: "en", ...SETTINGS });
  const trained = await nlu.train(corpus);
  const json = nlu.toJSON();
  if (json.neuralNetwork) {
    json.neuralNetwork.perceptrons = json.neuralNetwork.perceptrons.map((weights) => weights.map(round));
  }
  delete json.featuresToIntent;

  let correct = 0;
  for (const item of corpus) {
    const answer = await nlu.process(item.utterance);
    if (answer.classifications[0]?.intent === item.intent) correct += 1;
  }
  console.log(
    `  en ${kind}: ${corpus.length} utterances, ${Object.keys(json.features).length} stems, `
      + `${trained.status ? `${trained.status.iterations} iterations, error ${trained.status.error.toExponential(2)}, ` : ""}`
      + `${correct}/${corpus.length} read back correctly`,
  );
  return json;
}

console.log("Training the English Lenormand question readers…");
const model: Record<string, unknown> = { version: 1, locale: "en", kinds: {} };
const kinds: Record<string, NluJson> = {};
for (const kind of KINDS) {
  kinds[kind] = await train(kind, TRAINING_CORPUS[kind]);
}
model.kinds = kinds;
mkdirSync(dirname(OUTPUT), { recursive: true });
writeFileSync(OUTPUT, `${JSON.stringify(model)}\n`);
const size = Math.round(JSON.stringify(model).length / 1024);
console.log(`Wrote ${OUTPUT} (${size} kB)`);
