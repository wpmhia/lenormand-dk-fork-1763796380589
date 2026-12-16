/**
 * Local English question understanding with NLP.js.
 *
 * The classifiers are trained during development (scripts/train-nlu.ts) and
 * loaded here as fixed data. The engine is imported dynamically by the
 * interpretation pipeline, so the runtime only pays for it when a reading is
 * actually generated. Nothing is trained, downloaded or sent at runtime.
 */
import { containerBootstrap, type Container } from "@nlpjs/core";
import { LangEn } from "@nlpjs/lang-en";
import { NluNeural, type NluJson } from "@nlpjs/nlu";
import { z } from "zod";
import { PERSON_TOKEN } from "./corpus";
import model from "./model.json";
import { CARD_PROFILES } from "../interpretation/knowledge/cards";
import { normalizeDomainSpelling } from "./spelling";

export type ClassifierKind = "subject" | "intent";

const scoredSchema = z.object({
  intent: z.string().min(1),
  score: z.number().min(0).max(1),
});

export interface NluClassification {
  intent: string | null;
  score: number;
  classifications: { intent: string; score: number }[];
  firstMention: Record<string, number>;
}

export interface NluResult {
  maskedQuestion: string;
  personNames: string[];
  subject: NluClassification;
  intent: NluClassification;
}

interface ModelFile {
  version: number;
  locale: string;
  kinds: Record<ClassifierKind, NluJson>;
}

const readers = new Map<ClassifierKind, NluNeural>();
let container: Container | null = null;

function reader(kind: ClassifierKind): NluNeural {
  const existing = readers.get(kind);
  if (existing) return existing;
  if (!container) {
    container = containerBootstrap();
    container.use(LangEn);
  }
  const file = model as unknown as ModelFile;
  const stored = file.kinds[kind];
  const nlu = new NluNeural({ container, ...stored.settings });
  nlu.fromJSON(stored);
  readers.set(kind, nlu);
  return nlu;
}

const WORD = /[\p{L}\p{N}'-]+/gu;

const NON_NAME_WORDS = new Set([
  "The", "This", "That", "These", "Those", "There", "Then", "Than", "What", "When", "Where",
  "Why", "How", "Who", "Which", "Whose", "Will", "Would", "Should", "Could", "Can", "Does",
  "Did", "Do", "Is", "Are", "Am", "Was", "Were", "Have", "Has", "Had", "If", "And", "But",
  "Or", "For", "From", "With", "About", "After", "Before", "My", "Our", "Your", "Their",
  "His", "Her", "Its", "I", "We", "You", "They", "He", "She", "It", "Monday", "Tuesday",
  "Wednesday", "Thursday", "Friday", "Saturday", "Sunday", "January", "February", "March",
  "April", "May", "June", "July", "August", "September", "October", "November", "December",
  "Nederland", "Netherlands", "Denmark", "Danmark",
]);

/** Find previously unseen personal names written as capitalised words. */
export function detectPersonNames(question: string): string[] {
  const names: string[] = [];
  const cardNames = new Set(Object.values(CARD_PROFILES).map((profile) => profile.name.toLowerCase()));
  const matches = [...question.matchAll(/[\p{L}][\p{L}'’-]*/gu)];
  matches.forEach((match, index) => {
    const value = match[0];
    if (index === 0 || !/^[\p{Lu}]/u.test(value)) return;
    if (NON_NAME_WORDS.has(value) || cardNames.has(value.toLowerCase())) return;
    if (!names.includes(value)) names.push(value);
  });
  return names;
}

export function maskPersonNames(question: string, names: string[]): string {
  if (!names.length) return question;
  const wanted = new Set(names.map((name) => name.toLowerCase()));
  return question
    .split(/([^\p{L}\p{N}'’-]+)/u)
    .map((part) => (wanted.has(part.toLowerCase()) ? PERSON_TOKEN : part))
    .join("");
}

async function read(nlu: NluNeural, text: string): Promise<NluClassification> {
  const [output, prepared] = await Promise.all([nlu.process(text), nlu.prepare(text)]);
  const stems = Object.keys(prepared);
  const owners = new Map<string, number>();
  for (const features of Object.values(nlu.intentFeatures) as Record<string, number>[]) {
    for (const stem of Object.keys(features)) owners.set(stem, (owners.get(stem) ?? 0) + 1);
  }
  const firstMention: Record<string, number> = {};
  for (const [intent, features] of Object.entries(nlu.intentFeatures) as [string, Record<string, number>][]) {
    let at = -1;
    let fewest = Infinity;
    stems.forEach((stem, index) => {
      if (features[stem] === undefined) return;
      const count = owners.get(stem) ?? 0;
      if (count < fewest) {
        fewest = count;
        at = index;
      }
    });
    if (at !== -1) firstMention[intent] = at;
  }
  const classifications = (output.classifications ?? [])
    .filter((entry) => entry.intent !== "None" && entry.score > 0)
    .map((entry) => scoredSchema.parse({ intent: entry.intent, score: entry.score }))
    .sort((a, b) => b.score - a.score);
  const best = classifications[0] ?? null;
  return {
    intent: best?.intent ?? null,
    score: best?.score ?? 0,
    classifications,
    firstMention,
  };
}

/** Classify an English question into the separate subject and intent readers. */
export async function classifyQuestion(question: string): Promise<NluResult> {
  const personNames = detectPersonNames(question);
  const maskedQuestion = maskPersonNames(normalizeDomainSpelling(question), personNames);
  const [subject, intent] = await Promise.all([
    read(reader("subject"), maskedQuestion),
    read(reader("intent"), maskedQuestion),
  ]);
  return { maskedQuestion, personNames, subject, intent };
}

/** Exposed for tests: clear cached readers so the lazy load can be measured. */
export function resetNluReaders(): void {
  readers.clear();
  container = null;
}
