export function estimateTokens(text: string): number {
  if (!text) return 0;
  return Math.max(1, Math.ceil(text.length / 4));
}

export function truncateToTokenBudget(text: string, maxTokens: number): string {
  if (maxTokens <= 0) return "";
  const limit = maxTokens * 4;
  if (text.length <= limit) return text;
  const cut = text.slice(0, limit);
  const lastSpace = cut.lastIndexOf(" ");
  const lastSentence = Math.max(cut.lastIndexOf(". "), cut.lastIndexOf("! "), cut.lastIndexOf("? "));
  if (lastSentence > cut.length * 0.55) return cut.slice(0, lastSentence + 1).trim();
  if (lastSpace > cut.length * 0.7) return `${cut.slice(0, lastSpace).trim()}…`;
  return `${cut.trim()}…`;
}
