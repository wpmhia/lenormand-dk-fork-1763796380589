/** Common English Lenormand vocabulary for deterministic short-word spelling repair in the native fallback. */
const DOMAIN_VOCABULARY = [
  "relationship", "relationships", "love", "marriage", "partner", "attraction", "communication",
  "message", "messages", "text", "texts", "reply", "answer", "family", "relatives", "friendship",
  "friend", "career", "job", "work", "business", "money", "finance", "finances", "housing",
  "house", "home", "move", "buyer", "purchaser", "seller", "tenant", "landlord", "property",
  "education", "study", "exam", "travel", "trip", "journey", "health", "energy", "stamina",
  "recovery", "decision", "choose", "wait", "contact", "continue", "improve", "improvement",
  "feel", "feeling", "feelings", "intentions", "future", "timing", "obstacle", "opportunity",
  "advice", "problem", "blocked", "stuck", "success", "succeed", "sale", "sell", "buy", "loan",
  "debt", "savings", "salary", "promotion", "deal", "clients", "investor", "apology",
];

const COMMON_WORDS = new Set([
  "want", "went", "sent", "said", "make", "take", "gave", "give", "have", "will", "well",
  "tell", "fall", "feel", "keep", "kept", "left", "lost", "find", "mind", "kind", "time",
  "life", "next", "text", "back", "come", "home", "look", "like", "need", "know", "think",
  "thing", "things", "week", "month", "year", "today", "soon", "wait", "stay", "move",
  "work", "play", "read", "real", "sure", "true", "told", "hold", "hope", "help", "best",
]);

function distance(left: string, right: string): number {
  const rows = Array.from({ length: left.length + 1 }, (_, index) => index);
  for (let column = 1; column <= right.length; column += 1) {
    let previous = rows[0]!;
    rows[0] = column;
    for (let row = 1; row <= left.length; row += 1) {
      const current = rows[row]!;
      rows[row] = Math.min(
        rows[row]! + 1,
        rows[row - 1]! + 1,
        previous + (left[row - 1] === right[column - 1] ? 0 : 1),
      );
      previous = current;
    }
  }
  return rows[left.length]!;
}

/** Correct short lowercase domain words for the deterministic native fallback only. */
export function normalizeDomainSpelling(question: string): string {
  return question
    .split(/([^\p{L}]+)/u)
    .map((part) => {
      if (!/^[\p{Ll}]{2,}$/u.test(part) || DOMAIN_VOCABULARY.includes(part) || COMMON_WORDS.has(part)) return part;
      const limit = 1;
      let best: string | null = null;
      let bestDistance = limit + 1;
      for (const word of DOMAIN_VOCABULARY) {
        if (word[0] !== part[0]) continue;
        if (Math.abs(word.length - part.length) > limit) continue;
        const candidate = distance(part, word);
        if (candidate < bestDistance) {
          best = word;
          bestDistance = candidate;
        }
      }
      return best ?? part;
    })
    .join("");
}
