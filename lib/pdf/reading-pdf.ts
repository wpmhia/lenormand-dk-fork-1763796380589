import type { ReadingExportData } from "@/lib/reading-export";
import { readingFileName } from "@/lib/reading-export";
import { markdownToPlainLines } from "@/lib/reading-presentation";

export interface PdfLine {
  text: string;
  bold?: boolean;
  size?: number;
  gapBefore?: number;
}

const PAGE_WIDTH = 595.28;
const PAGE_HEIGHT = 841.89;
const MARGIN_X = 54;
const MARGIN_TOP = 64;
const MARGIN_BOTTOM = 58;

function ascii(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/\u2026/g, "...")
    .replace(/\u00a0/g, " ")
    .replace(/[^\x20-\x7e]/g, "?");
}

function pdfString(value: string): string {
  return ascii(value).replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
}

function wrapLine(text: string, size: number, bold: boolean): string[] {
  const maxChars = Math.floor((PAGE_WIDTH - MARGIN_X * 2) / (size * (bold ? 0.56 : 0.52)));
  const words = ascii(text).split(/\s+/).filter(Boolean);
  if (!words.length) return [""];
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    if (word.length > maxChars) {
      if (current) {
        lines.push(current);
        current = "";
      }
      for (let i = 0; i < word.length; i += maxChars) lines.push(word.slice(i, i + maxChars));
      continue;
    }
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length > maxChars) {
      lines.push(current);
      current = word;
    } else {
      current = candidate;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function pdfContentLines(source: string): PdfLine[] {
  return markdownToPlainLines(source).map((line) => {
    if (line.kind === "blank") return { text: "", size: 5 };
    if (line.kind === "heading") return { text: line.text, bold: true, size: 12, gapBefore: 3 };
    if (line.kind === "subheading") return { text: line.text, bold: true, size: 10.5, gapBefore: 2 };
    if (line.kind === "item") return { text: line.text, size: 10.5 };
    return { text: line.text, size: 11 };
  });
}

export function readingPdfLines(data: ReadingExportData): PdfLine[] {
  const lines: PdfLine[] = [
    { text: "LENORMAND INTELLIGENCE", bold: true, size: 16 },
    { text: `${data.spreadLabel} · ${new Date().toISOString().slice(0, 10)}`, size: 10 },
    { text: "", size: 10 },
    { text: "Question", bold: true, size: 11, gapBefore: 6 },
    { text: data.question.trim() || "General reading", size: 11 },
    { text: "", size: 6 },
    { text: "Cards", bold: true, size: 11 },
    { text: data.cards.map((card) => `${card.position}. ${card.name} (#${card.id})`).join("   "), size: 10 },
    { text: "", size: 8 },
    { text: "Answer", bold: true, size: 13, gapBefore: 8 },
    ...pdfContentLines(data.answer),
    { text: "", size: 5 },
    { text: "Your Reading", bold: true, size: 13, gapBefore: 8 },
    ...pdfContentLines(data.reading),
  ];
  return lines;
}

function layoutPages(lines: PdfLine[]): { commands: string[]; y: number }[] {
  const pages: { commands: string[]; y: number }[] = [];
  let commands: string[] = [];
  let y = PAGE_HEIGHT - MARGIN_TOP;

  const pushPage = () => {
    pages.push({ commands, y });
    commands = [];
    y = PAGE_HEIGHT - MARGIN_TOP;
  };

  for (const line of lines) {
    const size = line.size ?? 10.5;
    const leading = size * 1.38;
    const wrapped = wrapLine(line.text, size, Boolean(line.bold));
    if (line.gapBefore) y -= line.gapBefore;
    for (const part of wrapped) {
      if (y - leading < MARGIN_BOTTOM) pushPage();
      commands.push(
        `BT /${line.bold ? "F2" : "F1"} ${size} Tf 1 0 0 1 ${MARGIN_X} ${y.toFixed(2)} Tm (${pdfString(part)}) Tj ET`,
      );
      y -= leading;
      if (line.text === "") break;
    }
  }
  if (commands.length || pages.length === 0) pushPage();
  return pages;
}

export function buildReadingPdf(data: ReadingExportData): Uint8Array {
  const pages = layoutPages(readingPdfLines(data));
  const totalPages = pages.length;
  const objects: string[] = [];
  const add = (body: string) => {
    objects.push(body);
    return objects.length;
  };
  const catalogId = add("<< /Type /Catalog /Pages 2 0 R >>");
  const pagesIndex = objects.length;
  objects.push("");
  const fontRegularId = add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>");
  const fontBoldId = add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>");
  const pageIds: number[] = [];
  const contentIds: number[] = [];
  for (let i = 0; i < totalPages; i += 1) {
    const content = pages[i]!.commands.join("\n");
    const contentId = add(`<< /Length ${content.length} >>\nstream\n${content}\nendstream`);
    contentIds.push(contentId);
    const pageId = add(
      `<< /Type /Page /Parent ${pagesIndex + 1} 0 R /MediaBox [0 0 ${PAGE_WIDTH} ${PAGE_HEIGHT}] /Resources << /Font << /F1 ${fontRegularId} 0 R /F2 ${fontBoldId} 0 R >> >> /Contents ${contentId} 0 R >>`,
    );
    pageIds.push(pageId);
  }
  objects[pagesIndex] = `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${totalPages} >>`;
  objects[catalogId - 1] = `<< /Type /Catalog /Pages ${pagesIndex + 1} 0 R >>`;
  void contentIds;

  let output = "%PDF-1.4\n%\xE2\xE3\xCF\xD3\n";
  const offsets: number[] = [0];
  objects.forEach((body, index) => {
    offsets.push(output.length);
    output += `${index + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xrefOffset = output.length;
  output += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i += 1) {
    output += `${String(offsets[i]!).padStart(10, "0")} 00000 n \n`;
  }
  output += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  const bytes = new Uint8Array(output.length);
  for (let i = 0; i < output.length; i += 1) bytes[i] = output.charCodeAt(i) & 0xff;
  return bytes;
}

export function downloadReadingPdf(data: ReadingExportData, filename = readingFileName(data.spreadLabel)): void {
  const bytes = buildReadingPdf(data);
  const blob = new Blob([bytes], { type: "application/pdf" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}
