export interface SavedReadingSections {
  answer: string | null;
  reading: string | null;
  legacy: string | null;
}

export interface ReadingPlainLine {
  text: string;
  kind: "heading" | "subheading" | "item" | "paragraph" | "blank";
}

const ANSWER_HEADING = /(?:^|\n)#{1,3}\s+Answer\s*\n/i;
const REDUNDANT_READING_HEADING = /^\s*(?:#{1,6}\s+Reading|(?:\*\*)?Reading(?:\*\*)?)\s*(?:\n+|$)/i;

export function stripRedundantReadingHeading(text: string | null | undefined): string {
  let result = (text ?? "").replace(/\r\n/g, "\n").trim();
  for (let pass = 0; pass < 2; pass += 1) {
    const next = result.replace(REDUNDANT_READING_HEADING, "").trim();
    if (next === result) break;
    result = next;
  }
  return result;
}

function stripInlineMarkdown(text: string): string {
  return text
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/\*\*(.+?)\*\*/g, "$1")
    .replace(/__(.+?)__/g, "$1")
    .replace(/\*(.+?)\*/g, "$1")
    .replace(/_(.+?)_/g, "$1")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\\([\\`*_{}\[\]()#+\-.!])/g, "$1")
    .trim();
}

export function markdownToPlainLines(source: string | null | undefined): ReadingPlainLine[] {
  const normalized = stripRedundantReadingHeading(source);
  if (!normalized) return [];
  const output: ReadingPlainLine[] = [];
  for (const rawLine of normalized.split("\n")) {
    const line = rawLine.trim();
    if (!line) {
      if (output.length && output[output.length - 1]!.kind !== "blank") {
        output.push({ text: "", kind: "blank" });
      }
      continue;
    }
    const heading = line.match(/^(#{1,6})\s+(.+)$/);
    if (heading) {
      output.push({
        text: stripInlineMarkdown(heading[2]!),
        kind: (heading[1]?.length ?? 0) <= 3 ? "heading" : "subheading",
      });
      continue;
    }
    const item = line.match(/^[-*+]\s+(.+)$/);
    if (item) {
      output.push({ text: stripInlineMarkdown(item[1]!), kind: "item" });
      continue;
    }
    output.push({ text: stripInlineMarkdown(line), kind: "paragraph" });
  }
  while (output.length && output[output.length - 1]!.kind === "blank") output.pop();
  return output;
}

export function markdownToPlainText(source: string | null | undefined): string {
  return markdownToPlainLines(source)
    .map((line) => {
      if (line.kind === "blank") return "";
      if (line.kind === "item") return `  ${line.text}`;
      return line.text;
    })
    .join("\n");
}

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
      const reading = stripRedundantReadingHeading(
        afterAnswerHeading.slice(readingMatch.index).replace(/^\n?#{1,3}\s+Reading\s*\n/i, ""),
      );
      return {
        answer: afterAnswerHeading.slice(0, readingMatch.index).trim() || null,
        reading: reading || null,
        legacy: null,
      };
    }
    return { answer: afterAnswerHeading.trim() || null, reading: null, legacy: null };
  }

  const legacy = stripRedundantReadingHeading(normalized);
  return { answer: null, reading: null, legacy: legacy || null };
}
