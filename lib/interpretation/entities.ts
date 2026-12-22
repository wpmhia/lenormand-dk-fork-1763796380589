export type EntityType = "person" | "brand" | "platform" | "place" | "organization" | "unknown";

export interface NamedEntity {
  text: string;
  type: EntityType;
}

const KNOWN_BRANDS = new Map<string, EntityType>([
  ["Tesla", "brand"],
  ["Snap", "platform"],
  ["Snapchat", "platform"],
  ["WhatsApp", "platform"],
  ["Instagram", "platform"],
  ["Facebook", "platform"],
  ["TikTok", "platform"],
  ["YouTube", "platform"],
  ["Google", "organization"],
  ["Apple", "brand"],
  ["Amazon", "organization"],
  ["Microsoft", "organization"],
  ["Netflix", "platform"],
  ["Spotify", "platform"],
  ["Uber", "platform"],
  ["iPhone", "brand"],
  ["Android", "brand"],
  ["ChatGPT", "platform"],
  ["OpenAI", "organization"],
]);

const KNOWN_PLACES = new Set([
  "Netherlands", "Denmark", "England", "Scotland", "Wales", "Ireland", "France", "Germany",
  "Spain", "Italy", "Portugal", "Sweden", "Norway", "Finland", "Belgium", "Austria", "Switzerland",
  "Poland", "Greece", "Turkey", "America", "USA", "UK", "Canada", "Australia", "New Zealand",
  "Europe", "Asia", "Africa", "London", "Paris", "Amsterdam", "Copenhagen", "Berlin", "Madrid",
  "Rome", "New York", "California", "Mars", "Jupiter", "Saturn",
]);

const NON_NAME_WORDS = new Set([
  "The", "This", "That", "These", "Those", "There", "Then", "Than", "What", "When", "Where",
  "Why", "How", "Who", "Which", "Whose", "Will", "Would", "Should", "Could", "Can", "Does",
  "Did", "Do", "Is", "Are", "Am", "Was", "Were", "Have", "Has", "Had", "If", "And", "But",
  "Or", "For", "From", "With", "About", "After", "Before", "My", "Our", "Your", "Their",
  "His", "Her", "Its", "I", "We", "You", "They", "He", "She", "It", "Monday", "Tuesday",
  "Wednesday", "Thursday", "Friday", "Saturday", "Sunday", "January", "February", "March",
  "April", "May", "June", "July", "August", "September", "October", "November", "December",
  "Please", "Tell", "Maybe", "Perhaps", "Still", "Also", "Just", "Again", "Now", "Today",
]);

const PERSON_PATTERNS: RegExp[] = [
  /\b(?:will|would|does|did|is|was|has|have|can|could|should)\s+([\p{L}][\p{L}'’-]{1,})\s+(?:become|be|feel|think|want|love|care|miss|see|contact|reply|respond|come|return|say|do|stay|remain|seem|change|improve|fall|recover|act|react)\b/giu,
  /\bbetween\s+([\p{L}][\p{L}'’-]{1,})\s+and\s+(?:me|us|him|her|them)\b/giu,
  /\bbetween\s+(?:me|us)\s+and\s+([\p{L}][\p{L}'’-]{1,})\b/giu,
  /\b([\p{L}][\p{L}'’-]{1,})\s+and\s+(?:I|me|we|us)\b/giu,
  /\b(?:how|what)\s+(?:does|did|is|was|will|would)\s+([\p{L}][\p{L}'’-]{1,})\s+(?:feel|think|love|want|care|miss|see|contact|reply|respond|come|return|say|do)\b/giu,
  /\b(?:my|her|his|their|our)\s+(?:partner|husband|wife|boyfriend|girlfriend|friend|ex|boss|colleague|mother|father|sister|brother|child|son|daughter)\s+([\p{L}][\p{L}'’-]{1,})\b/giu,
  /\b(?:Mr|Mrs|Ms|Miss|Dr)\.?\s+([\p{L}][\p{L}'’-]{1,})\b/giu,
  /\b(?:contact|call|text|message|email|ask|tell|meet|marry|trust|forgive|visit)\s+([\p{L}][\p{L}'’-]{1,})\b/giu,
  /\b(?:with|to|from|towards?|about|for)\s+([\p{L}][\p{L}'’-]{1,})\b/giu,
  /\b([\p{L}][\p{L}'’-]{1,})\s+(?:is|was|will be|seems|feels|thinks|wants|loves|cares|comes back|returns|replies|responds|contacts)\b/giu,
];

function editDistanceAtMostOne(a: string, b: string): boolean {
  const x = a.toLowerCase();
  const y = b.toLowerCase();
  if (Math.abs(x.length - y.length) > 1) return false;
  let i = 0;
  let j = 0;
  let edits = 0;
  while (i < x.length && j < y.length) {
    if (x[i] === y[j]) { i += 1; j += 1; continue; }
    edits += 1;
    if (edits > 1) return false;
    if (x.length > y.length) i += 1;
    else if (y.length > x.length) j += 1;
    else { i += 1; j += 1; }
  }
  if (i < x.length || j < y.length) edits += 1;
  return edits <= 1;
}

function looksLikeKnownEntityMisspelling(candidate: string): boolean {
  for (const known of [...KNOWN_BRANDS.keys(), ...KNOWN_PLACES]) {
    if (Math.abs(candidate.length - known.length) <= 1 && editDistanceAtMostOne(candidate, known)) return true;
  }
  return false;
}

/**
 * Conservative named-entity recognition. Brands, platforms and places are typed explicitly;
 * an unfamiliar capitalised word is left untyped/omitted unless it appears in a clear personal
 * construction. A misspelling is never promoted to a person merely because it is capitalised.
 */
export function extractNamedEntities(question: string): NamedEntity[] {
  const entities: NamedEntity[] = [];
  const seen = new Set<string>();
  const add = (text: string, type: EntityType) => {
    const cleaned = text
      .replace(/[^\p{L}'’-]/gu, "")
      .replace(/['’]s$/u, "")
      .trim();
    if (!cleaned || seen.has(cleaned.toLowerCase())) return;
    if (NON_NAME_WORDS.has(cleaned)) return;
    seen.add(cleaned.toLowerCase());
    entities.push({ text: cleaned, type });
  };

  // Known entities first, with conservative context.
  const wordRegex = /[\p{L}][\p{L}'’-]*/gu;
  for (const match of question.matchAll(wordRegex)) {
    const token = match[0];
    if (!/^[\p{Lu}]/u.test(token)) continue;
    const known = KNOWN_BRANDS.get(token);
    if (known) {
      // Only treat "Snap" as a platform when it is not clearly a person construction.
      if (token === "Snap" && /\bSnap\s+(?:is|was|said|told|replied|feels|thinks)\b/.test(question)) continue;
      add(token, known);
      continue;
    }
    if (KNOWN_PLACES.has(token)) add(token, "place");
  }

  for (const pattern of PERSON_PATTERNS) {
    pattern.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = pattern.exec(question)) !== null) {
      const candidate = match[1];
      if (!candidate || KNOWN_BRANDS.has(candidate) || KNOWN_PLACES.has(candidate) || NON_NAME_WORDS.has(candidate)) continue;
      if (!/^\p{Lu}/u.test(candidate)) continue;
      if (looksLikeKnownEntityMisspelling(candidate)) continue;
      // Possessive/common-noun context is stronger evidence than capitalisation alone.
      const index = match.index + match[0].indexOf(candidate);
      const before = question.slice(Math.max(0, index - 14), index).toLowerCase();
      if (/\b(?:her|his|my|their|our|the|a|an)\s+$/.test(before) && !/\b(?:by|with|to|from)\s+$/.test(before)) {
        // e.g. "her Tesla" / "her new phone" - not a person name unless explicitly known.
        if (!/\b(?:partner|husband|wife|boyfriend|girlfriend|friend|colleague|boss|mother|father|sister|brother)\s*$/.test(question.slice(Math.max(0, index - 12), index).toLowerCase())) continue;
      }
      add(candidate, "person");
    }
  }

  return entities;
}

export function extractPersonNames(question: string): string[] {
  return extractNamedEntities(question)
    .filter((entity) => entity.type === "person")
    .map((entity) => entity.text);
}
