import { readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { CARD_CATALOG } from "../../lib/card-catalog";
import {
  buildInterpretationPrompt,
  INTERPRETATION_PROMPT_VERSION,
} from "../../lib/interpretation/prompt";
import { readInterpretationConfig } from "../../lib/interpretation/config";
import { generateInterpretation } from "../../lib/interpretation/service";
import type { InterpretationUsage } from "../../lib/interpretation/types";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const cases = JSON.parse(
  readFileSync(resolve(root, "experiments/shadow/gt-depth-cases.json"), "utf8"),
) as { id: string; spreadId: "grand-tableau"; question: string; cardIds: number[]; note: string }[];
const config = readInterpretationConfig();
if (!config.enabled) throw new Error("DeepSeek is not configured.");

function cost(usage: InterpretationUsage, multiplier: number): number {
  return (
    (usage.cachedInputTokens * config.pricing.cacheHitInputPerMillionUsd * multiplier +
      usage.uncachedInputTokens * config.pricing.cacheMissInputPerMillionUsd * multiplier +
      usage.outputTokens * config.pricing.outputPerMillionUsd * multiplier) /
    1_000_000
  );
}
const round = (n: number, d = 10) => Number(n.toFixed(d));

const rows: any[] = [];
for (const item of cases) {
  const prompt = buildInterpretationPrompt({
    spreadId: item.spreadId,
    question: item.question,
    cardIds: item.cardIds,
    significatorPreference: "both",
  });
  const result = await generateInterpretation({
    spreadId: item.spreadId,
    question: item.question,
    cardIds: item.cardIds,
    significatorPreference: "both",
  });
  if (!result.ok) {
    rows.push({
      id: item.id,
      status: "failed",
      reason: result.reason,
      failureCategory: result.failureCategory,
      usage: result.usage,
      maxOutputTokens: prompt.maxOutputTokens,
    });
    console.log(`${item.id}: FAILED ${result.reason}`);
    continue;
  }
  const text = `${result.value.answer}\n${result.value.reading}`;
  const localizedNames: Record<string, string[]> = {
    Rider: ["Ruiter", "Jinete", "Caballo", "Reiter"], Clover: ["Klaver", "Trébol", "Trebol", "Kleeblatt"], Ship: ["Schip", "Barco", "Schiff"], House: ["Huis", "Casa", "Haus"], Tree: ["Boom", "Árbol", "Arbol", "Baum"],
    Clouds: ["Wolken", "Nubes"], Snake: ["Slang", "Serpiente", "Schlange"], Coffin: ["Doodskist", "Ataúd", "Ataud", "Sarg"], Bouquet: ["Boeket", "Ramo", "Blumenstrauß", "Strauß"], Scythe: ["Sikkel", "Guadaña", "Guadana", "Sense"],
    Whip: ["Zweep", "Látigo", "Latigo", "Peitsche"], Birds: ["Vogels", "Pájaros", "Pajaros", "Vögel", "Voegel"], Child: ["Kind", "Niño", "Nino"], Fox: ["Vos", "Zorro", "Fuchs"], Bear: ["Beer", "Oso", "Bär", "Baer"],
    Stars: ["Sterren", "Estrella", "Estrellas", "Stern", "Sterne"], Stork: ["Ooievaar", "Cigüeña", "Ciguena", "Storch"], Dog: ["Hond", "Perro", "Hund"], Tower: ["Toren", "Torre", "Turm"], Garden: ["Tuin", "Jardín", "Jardin", "Garten"],
    Mountain: ["Berg", "Montaña", "Montana"], Paths: ["Paden", "Caminos", "Wege"], Mice: ["Muizen", "Ratones", "Mäuse", "Maeuse"], Heart: ["Hart", "Corazón", "Corazon", "Herz"], Ring: ["Ring", "Anillo"],
    Book: ["Boek", "Libro", "Buch"], Letter: ["Brief", "Carta"], Man: ["Man", "Hombre", "Mann"], Woman: ["Vrouw", "Mujer", "Frau"], Lily: ["Lelie", "Lirio", "Lilie"],
    Sun: ["Zon", "Sol", "Sonne"], Moon: ["Maan", "Luna", "Mond"], Key: ["Sleutel", "Llave", "Schlüssel", "Schluessel"], Fish: ["Vis", "Pez", "Fisch"], Anchor: ["Anker", "Ancla"], Cross: ["Kruis", "Cruz", "Kreuz"],
  };
  const names = new Set(CARD_CATALOG.map((card) => card.name));
  const mentioned = new Set(
    CARD_CATALOG.filter((card) =>
      [card.name, ...(localizedNames[card.name] ?? [])].some((name) =>
        new RegExp(`(?<!\\p{L})${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?!\\p{L})`, "iu").test(text),
      ),
    ).map((card) => card.name),
  );
  const words = text.split(/\s+/).filter(Boolean).length;
  const costPeak = cost(result.value.usage, 1);
  const costOffpeak = cost(result.value.usage, config.pricing.offPeakMultiplier);
  rows.push({
    id: item.id,
    status: "completed",
    promptVersion: INTERPRETATION_PROMPT_VERSION,
    questionLanguage: item.id.endsWith("-nl") ? "nl" : item.id.endsWith("-de") ? "de" : item.id.endsWith("-es") ? "es" : "en",
    targetWords: prompt.targetWords,
    maxOutputTokens: prompt.maxOutputTokens,
    answer: result.value.answer,
    reading: result.value.reading,
    wordCount: words,
    cardNamesMentioned: mentioned.size,
    missingCardNames: [...names].filter((name) => !mentioned.has(name)),
    usage: result.value.usage,
    finishReason: result.value.meta.finishReason,
    latencyMs: result.value.meta.latencyMs,
    costPeakUsd: round(costPeak),
    costOffpeakUsd: round(costOffpeak),
    costPer10000PeakUsd: round(costPeak * 10000, 4),
    costPer10000OffpeakUsd: round(costOffpeak * 10000, 4),
  });
  console.log(
    `${item.id}: ${words} words, ${result.value.usage.outputTokens} out tokens, ${mentioned.size}/36 cards, $${(costOffpeak * 10000).toFixed(2)}/10k offpeak`,
  );
}

const completed = rows.filter((r) => r.status === "completed");
const avg = (fn: (r: (typeof completed)[number]) => number) =>
  completed.reduce((sum, r) => sum + fn(r), 0) / completed.length;
const summary = {
  attempts: rows.length,
  completed: completed.length,
  failed: rows.length - completed.length,
  avgWords: Math.round(avg((r) => r.wordCount)),
  avgOutputTokens: Math.round(avg((r) => r.usage.outputTokens)),
  avgCostPeakUsd: round(avg((r) => r.costPeakUsd)),
  avgCostOffpeakUsd: round(avg((r) => r.costOffpeakUsd)),
  avgCostPer10000PeakUsd: round(avg((r) => r.costPeakUsd) * 10000, 4),
  avgCostPer10000OffpeakUsd: round(avg((r) => r.costOffpeakUsd) * 10000, 4),
};
let baseline: unknown = null;
try {
  const old = JSON.parse(
    readFileSync(resolve(root, "experiments/shadow/production-d-validation-warm.json"), "utf8"),
  );
  const gt = old.bySpread?.["grand-tableau"];
  baseline = {
    promptVersion: old.promptVersion,
    avgOutputTokens: gt?.avgOutputTokens,
    avgCostPer10000PeakUsd: gt?.costPer10000PeakUsd,
    avgCostPer10000OffpeakUsd: gt?.costPer10000OffpeakUsd,
    avgWords: null,
  };
} catch {}
writeFileSync(
  resolve(root, "experiments/shadow/gt-depth-validation.json"),
  `${JSON.stringify(
    {
      generatedAt: new Date().toISOString(),
      promptVersion: INTERPRETATION_PROMPT_VERSION,
      model: config.model,
      pricing: config.pricing,
      summary,
      baselineV7: baseline,
      rows,
    },
    null,
    2,
  )}\n`,
);
console.log(JSON.stringify({ summary, baseline }, null, 2));
