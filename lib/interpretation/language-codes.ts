import ISO639 from "languagedetect/lib/ISO639";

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
