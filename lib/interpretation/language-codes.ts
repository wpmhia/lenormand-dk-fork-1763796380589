/**
 * ISO-639-3 normalisation for language names and codes reported by the question-understanding
 * service. Kept local so the browser bundle does not need a full language-detection package.
 */
const LANGUAGES: [string, string, ...string[]][] = [
  ["afr", "af", "afrikaans"],
  ["sqi", "sq", "albanian"],
  ["amh", "am", "amharic"],
  ["ara", "ar", "arabic"],
  ["hye", "hy", "armenian"],
  ["aze", "az", "azerbaijani"],
  ["eus", "eu", "basque"],
  ["bel", "be", "belarusian"],
  ["ben", "bn", "bengali"],
  ["bos", "bs", "bosnian"],
  ["bul", "bg", "bulgarian"],
  ["mya", "my", "burmese"],
  ["cat", "ca", "catalan"],
  ["zho", "zh", "chinese", "mandarin"],
  ["hrv", "hr", "croatian"],
  ["ces", "cs", "czech"],
  ["dan", "da", "danish"],
  ["nld", "nl", "dutch", "flemish"],
  ["eng", "en", "english"],
  ["epo", "eo", "esperanto"],
  ["est", "et", "estonian"],
  ["fil", "fil", "filipino"],
  ["fin", "fi", "finnish"],
  ["fra", "fr", "french"],
  ["glg", "gl", "galician"],
  ["kat", "ka", "georgian"],
  ["deu", "de", "german"],
  ["ell", "el", "greek"],
  ["guj", "gu", "gujarati"],
  ["haw", "haw", "hawaiian"],
  ["heb", "he", "hebrew"],
  ["hin", "hi", "hindi"],
  ["hun", "hu", "hungarian"],
  ["isl", "is", "icelandic"],
  ["ind", "id", "indonesian"],
  ["gle", "ga", "irish"],
  ["ita", "it", "italian"],
  ["jpn", "ja", "japanese"],
  ["kan", "kn", "kannada"],
  ["kaz", "kk", "kazakh"],
  ["khm", "km", "khmer"],
  ["kor", "ko", "korean"],
  ["lao", "lo", "lao"],
  ["lat", "la", "latin"],
  ["lav", "lv", "latvian"],
  ["lit", "lt", "lithuanian"],
  ["mkd", "mk", "macedonian"],
  ["msa", "ms", "malay"],
  ["mal", "ml", "malayalam"],
  ["mri", "mi", "maori"],
  ["mar", "mr", "marathi"],
  ["mon", "mn", "mongolian"],
  ["nep", "ne", "nepali"],
  ["nor", "no", "norwegian"],
  ["fas", "fa", "persian", "farsi"],
  ["pol", "pl", "polish"],
  ["por", "pt", "portuguese"],
  ["pan", "pa", "punjabi"],
  ["ron", "ro", "romanian"],
  ["rus", "ru", "russian"],
  ["smo", "sm", "samoan"],
  ["srp", "sr", "serbian"],
  ["sin", "si", "sinhala"],
  ["slk", "sk", "slovak"],
  ["slv", "sl", "slovenian"],
  ["som", "so", "somali"],
  ["spa", "es", "spanish", "castilian"],
  ["swa", "sw", "swahili"],
  ["swe", "sv", "swedish"],
  ["tgl", "tl", "tagalog"],
  ["tam", "ta", "tamil"],
  ["tel", "te", "telugu"],
  ["tha", "th", "thai"],
  ["ton", "to", "tongan"],
  ["tur", "tr", "turkish"],
  ["ukr", "uk", "ukrainian"],
  ["urd", "ur", "urdu"],
  ["uzb", "uz", "uzbek"],
  ["vie", "vi", "vietnamese"],
  ["cym", "cy", "welsh"],
  ["fij", "fj", "fijian"],
];

const BY_ALIAS = new Map<string, string>();
for (const [code3, code1, ...names] of LANGUAGES) {
  BY_ALIAS.set(code3, code3);
  BY_ALIAS.set(code1, code3);
  for (const name of names) BY_ALIAS.set(name, code3);
}

/** Normalise a language name or ISO-639 code reported by the understanding service to ISO-639-3. */
export function normalizeLanguageCode(value: string | null | undefined): string | null {
  const trimmed = value?.trim().toLowerCase();
  if (!trimmed) return null;
  const base = trimmed.split(/[-_]/)[0] ?? trimmed;
  return BY_ALIAS.get(trimmed) ?? BY_ALIAS.get(base) ?? null;
}
