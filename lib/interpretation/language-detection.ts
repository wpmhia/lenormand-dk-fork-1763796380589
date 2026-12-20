import { franc } from "franc-min";
import LanguageDetect from "languagedetect";
import ISO639 from "languagedetect/lib/ISO639";

const NON_LATIN_SCRIPT = /[^\p{Script=Latin}\p{Script=Common}\p{Script=Inherited}]/u;
const languageDetector = new LanguageDetect();
languageDetector.setLanguageType("iso3");


/** Normalise a language name or ISO-639 code reported by the understanding service to ISO-639-3. */
export function normalizeLanguageCode(value: string | null | undefined): string | null {
  const trimmed = value?.trim();
  if (!trimmed) return null;
  const lower = trimmed.toLowerCase();
  const fromName = ISO639.getCode3(lower);
  if (fromName) return fromName;
  const nameFromCode3 = ISO639.getName3(lower);
  if (nameFromCode3) return ISO639.getCode3(nameFromCode3) ?? nameFromCode3;
  const nameFromCode2 = ISO639.getName2(lower);
  if (nameFromCode2) return ISO639.getCode3(nameFromCode2) ?? null;
  return null;
}

export interface LanguageSignals {
  francCode: string;
  topCode: string | null;
  topScore: number;
  agreementNonEnglish: boolean;
}

export function getLanguageSignals(question: string): LanguageSignals {
  const trimmed = question.trim();
  let francCode = "und";
  try {
    francCode = franc(trimmed, { minLength: 3 });
  } catch {
    francCode = "und";
  }
  let topCode: string | null = null;
  let topScore = 0;
  try {
    const top = languageDetector.detect(trimmed, 1)[0];
    topCode = top?.[0] ?? null;
    topScore = top?.[1] ?? 0;
  } catch {
    topCode = null;
  }
  const agreementNonEnglish =
    francCode !== "eng" && francCode !== "und" && topCode === francCode && topCode !== "eng";
  return { francCode, topCode, topScore, agreementNonEnglish };
}

export function hasNonLatinScript(question: string): boolean {
  return NON_LATIN_SCRIPT.test(question.trim());
}

export function detectQuestionLanguage(question: string): string {
  const trimmed = question.trim();
  if (!/[\p{L}]/u.test(trimmed)) return "und";
  if (NON_LATIN_SCRIPT.test(trimmed)) return "non-latin";
  const signals = getLanguageSignals(trimmed);
  if (signals.topCode === "eng") return "eng";
  if (signals.francCode === "eng" && signals.topScore < 0.3) return "eng";
  const concreteTop =
    signals.topCode && !NON_ENGLISH_TOP_CODES.has(signals.topCode) ? signals.topCode : null;
  if (concreteTop && signals.topScore >= 0.25) return concreteTop;
  if (signals.francCode !== "eng" && signals.francCode !== "und") return signals.francCode;
  return signals.topCode ?? "und";
}

export const NON_ENGLISH_TOP_CODES = new Set(["und", "latin", "lat", "crp", "mul", "zxx"]);
