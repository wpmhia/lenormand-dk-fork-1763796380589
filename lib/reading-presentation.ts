export interface SavedReadingSections {
  answer: string | null;
  reading: string | null;
  legacy: string | null;
}

const ANSWER_HEADING = /(?:^|\n)#{1,3}\s+Answer\s*\n/i;

export function splitSavedReadingInterpretation(
  full: string | null | undefined,
): SavedReadingSections {
  const normalized = (full ?? "").replace(/\r\n/g, "\n").trim();
  if (!normalized) return { answer: null, reading: null, legacy: null };

  if (ANSWER_HEADING.test(normalized)) {
    const answerHeading = normalized.search(ANSWER_HEADING);
    const afterAnswerHeading = normalized.slice(answerHeading).replace(/^\n?#{1,3}\s+Answer\s*\n/i, "");
    const readingMatch = afterAnswerHeading.match(/\n#{1,3}\s+Reading\s*\n/i);
    if (readingMatch && readingMatch.index !== undefined) {
      return {
        answer: afterAnswerHeading.slice(0, readingMatch.index).trim() || null,
        reading: afterAnswerHeading.slice(readingMatch.index).replace(/^\n?#{1,3}\s+Reading\s*\n/i, "").trim() || null,
        legacy: null,
      };
    }
    return { answer: afterAnswerHeading.trim() || null, reading: null, legacy: null };
  }

  return { answer: null, reading: null, legacy: normalized };
}
