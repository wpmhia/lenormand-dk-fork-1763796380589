import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { CARD_CATALOG } from "../../../lib/card-catalog";
import { KNOWLEDGE_BANK } from "../../../lib/interpretation/knowledge/bank";
import { HOUSE_DEFINITIONS } from "../../../lib/interpretation/knowledge/houses";
import { SPREAD_DEFINITIONS as SPREADS } from "../../../lib/spread-definitions";
import { readInterpretationConfig, estimateCostUsd } from "../../../lib/interpretation/config";
import { callDeepSeekChat } from "../../../lib/deepseek-provider";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const outDir = resolve(root, "experiments/shadow/hybrid/locales");
mkdirSync(outDir, { recursive: true });

const TEMPLATES = {
  sections: {
    overview: "Overview",
    significators: "Significators",
    rows: "Rows",
    columns: "Columns",
    diagonals: "Diagonals",
    combinations: "Combinations",
  },
  roles: { Woman: "Woman", Man: "Man" },
  single: {
    intro: "This single-card reading centres on {card} at position 1.",
    card: "{card}: {meaning}",
  },
  line: {
    intro: "This {spreadLabel} reads from left to right, from {first} to {last}; {center} is the focal card at position {centerPosition}.",
    cards: "Positions {positions}: {cardList}.",
    combination: "{a} meets {b}: {aMeaning} Read together with {bMeaning}",
  },
  petit: {
    intro: "This Petit Tableau is read from its centre, {center}, outward. Its rows, columns, diagonals and neighbouring cards are considered together.",
  },
  grid: {
    row: "Row {index} (positions {positions}): {sentences}",
    column: "Column {index} (positions {positions}): {sentences}",
    diagonal: "Diagonal {index} (positions {positions}): {sentences}",
    rowCard: "{card} at position {position} sits in the house of {houseCard} ({houseTheme}): {meaning}",
    rowCardNoHouse: "{card} at position {position}: {meaning}",
    columnCard: "position {position} is {card}",
    columnCombination: "Within the column, {a} meets {b}: {aMeaning} Read together with {bMeaning}",
  },
  gt: {
    intro: "This Grand Tableau contains all 36 cards. It is read through four rows, nine columns, both significators, and the house each card occupies; position numbers are not time.",
    significatorHouse: "{role} is at position {position}, in the house of {houseCard} ({houseTheme}): {meaning} Its nearest cards are {neighbours}.",
    significatorNoHouse: "{role} is at position {position}: {meaning} Its nearest cards are {neighbours}.",
  },
};

function sourcePack() {
  const cards = Object.fromEntries(
    CARD_CATALOG.slice().sort((a, b) => a.id - b.id).map((card) => [
      String(card.id),
      { name: card.name, meaning: card.meaning.general },
    ]),
  );
  const pairs = Object.fromEntries(
    Object.entries(KNOWLEDGE_BANK)
      .filter(([key]) => key.startsWith("pair."))
      .map(([key, value]) => [key.slice(5), value]),
  );
  const houses = Object.fromEntries(
    HOUSE_DEFINITIONS.map((house) => [
      String(house.house),
      { theme: house.theme, text: house.text },
    ]),
  );
  const spreads = Object.fromEntries(
    (Object.keys(SPREADS) as (keyof typeof SPREADS)[]).map((id) => [
      id,
      { label: SPREADS[id].label, description: SPREADS[id].description },
    ]),
  );
  return { locale: "en", cards, pairs, houses, spreads, ...TEMPLATES };
}

const source = sourcePack();
writeFileSync(resolve(outDir, "en.json"), `${JSON.stringify(source, null, 2)}\n`);

const config = readInterpretationConfig();
if (!config.enabled) throw new Error("DeepSeek is not configured for offline locale generation.");

const LANGUAGES: Record<string, string> = {
  nl: "Dutch",
  de: "German",
  da: "Danish",
  fr: "French",
  es: "Spanish",
};

interface Usage { inputTokens: number; cachedInputTokens: number; uncachedInputTokens: number; outputTokens: number; }
const usageByLocale: Record<string, { calls: number; usage: Usage; costPeakUsd: number; costOffpeakUsd: number }> = {};
function addUsage(locale: string, usage: Usage, at: number) {
  const entry = (usageByLocale[locale] ??= { calls: 0, usage: { inputTokens: 0, cachedInputTokens: 0, uncachedInputTokens: 0, outputTokens: 0 }, costPeakUsd: 0, costOffpeakUsd: 0 });
  entry.calls += 1;
  for (const key of Object.keys(entry.usage) as (keyof Usage)[]) entry.usage[key] += usage[key];
  entry.costPeakUsd += estimateCostUsd(usage, config.pricing, new Date("2026-01-05T08:00:00Z"));
  entry.costOffpeakUsd += estimateCostUsd(usage, config.pricing, new Date("2026-01-05T12:00:00Z"));
}
function parseJson(content: string): any {
  const trimmed = content.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "");
  const start = trimmed.indexOf("{");
  const end = trimmed.lastIndexOf("}");
  if (start < 0 || end < start) throw new Error("No JSON object in translation response");
  return JSON.parse(trimmed.slice(start, end + 1));
}
async function translateObject(locale: string, language: string, section: string, obj: Record<string, unknown>, maxTokens = 5000): Promise<Record<string, unknown>> {
  const system = `You are a professional translator for a traditional Lenormand reading app. Translate all string values of the supplied JSON from English into ${language}. Preserve every JSON key, nesting and placeholder such as {card}, {meaning}, {positions}, {spreadLabel} exactly. Do not add or remove keys. Keep card names natural for ${language}; keep the tone clear, concise and idiomatic, not literal or archaic. Return ONLY valid JSON with the same structure.`;
  const user = JSON.stringify(obj);
  const result = await callDeepSeekChat({
    config: { apiKey: config.apiKey, baseUrl: config.baseUrl, model: config.model, thinking: "disabled" },
    systemPrompt: system,
    userPrompt: user,
    maxOutputTokens: maxTokens,
    timeoutMs: 60_000,
    temperature: 0.2,
  });
  if (!result.ok || !result.content) throw new Error(`Translation failed (${section}/${locale}): ${result.ok ? "empty content" : result.reason}`);
  addUsage(locale, result.metrics, Date.now());
  const parsed = parseJson(result.content);
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error(`Bad translation JSON (${section}/${locale})`);
  return parsed;
}

for (const [locale, language] of Object.entries(LANGUAGES)) {
  console.log(`Translating ${locale}...`);
  const metaSource = {
    cards: source.cards,
    houses: source.houses,
    spreads: source.spreads,
    sections: source.sections,
    roles: source.roles,
    single: source.single,
    line: source.line,
    petit: source.petit,
    grid: source.grid,
    gt: source.gt,
  };
  const meta = await translateObject(locale, language, "meta", metaSource, 6000);
  const pairEntries = Object.entries(source.pairs);
  const translatedPairs: Record<string, string> = {};
  const chunkSize = 35;
  for (let i = 0; i < pairEntries.length; i += chunkSize) {
    const chunk = Object.fromEntries(pairEntries.slice(i, i + chunkSize));
    const translated = await translateObject(locale, language, `pairs-${i}`, chunk, 4000);
    for (const [key, value] of Object.entries(translated)) {
      if (typeof value !== "string" || !value.trim()) throw new Error(`Bad pair translation ${locale}/${key}`);
      translatedPairs[key] = value;
    }
    if (Object.keys(translated).length !== Object.keys(chunk).length) {
      throw new Error(`Pair key mismatch ${locale} chunk ${i}: expected ${Object.keys(chunk).length}, got ${Object.keys(translated).length}`);
    }
    process.stdout.write(`\r${locale}: ${Math.min(i + chunkSize, pairEntries.length)}/${pairEntries.length}`);
  }
  process.stdout.write("\n");
  const pack = {
    locale,
    reviewed: false,
    ...meta,
    pairs: translatedPairs,
  };
  writeFileSync(resolve(outDir, `${locale}.json`), `${JSON.stringify(pack, null, 2)}\n`);
}

const total = Object.values(usageByLocale).reduce(
  (sum, entry) => ({
    calls: sum.calls + entry.calls,
    inputTokens: sum.inputTokens + entry.usage.inputTokens,
    cachedInputTokens: sum.cachedInputTokens + entry.usage.cachedInputTokens,
    outputTokens: sum.outputTokens + entry.usage.outputTokens,
    costPeakUsd: Number((sum.costPeakUsd + entry.costPeakUsd).toFixed(8)),
    costOffpeakUsd: Number((sum.costOffpeakUsd + entry.costOffpeakUsd).toFixed(8)),
  }),
  { calls: 0, inputTokens: 0, cachedInputTokens: 0, outputTokens: 0, costPeakUsd: 0, costOffpeakUsd: 0 },
);
writeFileSync(resolve(root, "experiments/shadow/hybrid/translation-costs.json"), `${JSON.stringify({ model: config.model, pricing: config.pricing, byLocale: usageByLocale, total }, null, 2)}\n`);
console.log(JSON.stringify({ byLocale: usageByLocale, total }, null, 2));
