import { markdownToPlainText, stripRedundantReadingHeading } from "@/lib/reading-presentation";

export interface ExportCard {
  id: number;
  name: string;
  position: number;
}

export interface ReadingExportData {
  question: string;
  spreadLabel: string;
  cards: ExportCard[];
  answer: string;
  reading: string;
}

export function buildReadingPlainText(data: ReadingExportData): string {
  const lines: string[] = [];
  lines.push("LENORMAND INTELLIGENCE");
  lines.push(`Spread: ${data.spreadLabel}`);
  lines.push(`Question: ${data.question.trim() || "General reading"}`);
  lines.push("");
  lines.push("Cards:");
  for (const card of data.cards) {
    lines.push(`  ${card.position}. ${card.name} (#${card.id})`);
  }
  lines.push("");
  lines.push("Answer");
  lines.push(markdownToPlainText(data.answer));
  lines.push("");
  lines.push("Your Reading");
  lines.push(markdownToPlainText(data.reading));
  return lines.join("\n");
}

export function buildReadingMarkdown(data: ReadingExportData): string {
  const lines: string[] = [];
  lines.push(`# ${data.spreadLabel}`);
  lines.push("");
  lines.push(`**Question:** ${data.question.trim() || "General reading"}`);
  lines.push("");
  lines.push(`**Cards:** ${data.cards.map((card) => `${card.position}. ${card.name}`).join(", ")}`);
  lines.push("");
  lines.push("## Answer");
  lines.push("");
  lines.push(data.answer.trim());
  lines.push("");
  lines.push("## Your Reading");
  lines.push("");
  lines.push(stripRedundantReadingHeading(data.reading));
  lines.push("");
  return lines.join("\n");
}

export function readingFileName(spreadLabel: string, date = new Date()): string {
  const safe = spreadLabel.replace(/[^a-z0-9]+/gi, "-").replace(/^-+|-+$/g, "").toLowerCase() || "reading";
  return `lenormand-${safe}-${date.toISOString().slice(0, 10)}.pdf`;
}
