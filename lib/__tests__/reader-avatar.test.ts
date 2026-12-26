import { describe, expect, it } from "vitest";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import sharp from "sharp";
import { AnswerSection } from "@/components/AnswerSection";
import { ReaderAvatar, READER_AVATAR_ALT, READER_AVATAR_URL } from "@/components/ReaderAvatar";
import { splitSavedReadingInterpretation } from "@/lib/reading-presentation";

globalThis.React = React;

const root = resolve(__dirname, "../..");
const read = (path: string) => readFileSync(resolve(root, path), "utf8");

describe("official Élise Laurent reader avatar", () => {
  it("uses the dedicated supplied portrait, not a homepage hero crop", async () => {
    const source = resolve(root, "assets/avatar/lenormand-reader.png");
    const publicAsset = resolve(root, "public/images/lenormand-reader-avatar.webp");
    expect(existsSync(source)).toBe(true);
    expect(existsSync(publicAsset)).toBe(true);
    expect(createHash("sha256").update(readFileSync(source)).digest("hex")).toBe(
      "dd9fb714e9064010f654fd55ee6637f07d73f379fa90180c05b7e86221576d40",
    );
    expect(READER_AVATAR_URL).toContain("lenormand-reader-avatar.webp");
    expect(READER_AVATAR_URL).not.toMatch(/^https?:/);
    expect(READER_AVATAR_ALT).toContain("Élise Laurent");
    expect(READER_AVATAR_ALT).not.toMatch(/fictional/i);
    const bundledSource = resolve(root, "assets/avatar/lenormand-reader-avatar.webp");
    expect(existsSync(bundledSource)).toBe(true);
    for (const file of [publicAsset, bundledSource]) {
      const meta = await sharp(file).metadata();
      expect(meta.width).toBe(512);
      expect(meta.height).toBe(512);
    }
  });

  it("renders a circular gold-bordered avatar with responsive 48-56px mobile and 72px desktop sizes", () => {
    const source = read("components/ReaderAvatar.tsx");
    expect(source).toContain('import readerAvatar from "@/assets/avatar/lenormand-reader-avatar.webp"');
    expect(source).toContain("src={readerAvatar}");
    expect(source).not.toContain('src="/images/lenormand-reader-avatar.webp"');
    expect(source).toContain("unoptimized");
    expect(source).toContain("rounded-full");
    expect(source).toContain("border-primary/75");
    expect(source).toContain("h-12 w-12");
    expect(source).toContain("min-[360px]:h-14 min-[360px]:w-14");
    expect(source).toContain("md:h-[72px] md:w-[72px]");
    expect(source).toContain("object-cover");

    const html = renderToStaticMarkup(React.createElement(ReaderAvatar));
    expect(html).toContain("lenormand-reader-avatar.webp");
    expect(html).toContain('data-testid="reader-avatar"');
    expect(html.match(/data-testid="reader-avatar"/g)).toHaveLength(1);
  });

  it("renders only the Answer heading and text without a duplicate avatar", () => {
    const html = renderToStaticMarkup(
      React.createElement(AnswerSection, { testId: "answer-text" }, "The cards favour the project."),
    );
    const headingAt = html.indexOf(">Answer</h2>");
    const answerAt = html.indexOf("The cards favour the project.");
    expect(headingAt).toBeGreaterThan(-1);
    expect(answerAt).toBeGreaterThan(headingAt);
    expect(html).not.toContain('data-testid="reader-avatar"');
    expect(html).not.toContain("lenormand-reader-avatar");
  });

  it("is wired once into live Answer sections and reused in saved readings", () => {
    const live = read("components/NativeReadingDisplay.tsx");
    expect(live).toContain("<AnswerSection");
    expect(live).toContain('heading="Your reading"');
    expect(live).not.toContain("ReaderAvatar");
    expect(live).toContain("<ReadingMarkdown>{reading.answer}</ReadingMarkdown>");

    const history = read("app/history/page.tsx");
    expect(history).toContain("SavedReadingInterpretation");
    expect(history).toContain("<AnswerSection");
    expect(history).toContain('heading="Your reading"');
    expect(history).toContain("splitSavedReadingInterpretation");

    const shared = read("app/read/shared/[encoded]/SharedReadingClient.tsx");
    expect(shared).toContain("NativeReadingDisplay");
  });
});

describe("saved reading interpretation presentation", () => {
  it("splits the saved native Answer and Reading sections without changing their text", () => {
    const full = "## Answer\nNews arrives soon.\n\n## Reading\nThe Rider in the first position. The Letter follows.";
    expect(splitSavedReadingInterpretation(full)).toEqual({
      answer: "News arrives soon.",
      reading: "The Rider in the first position. The Letter follows.",
      legacy: null,
    });
    expect(splitSavedReadingInterpretation(full.replace(/\n/g, "\r\n"))).toEqual(
      splitSavedReadingInterpretation(full),
    );
  });

  it("strips a redundant leading Reading heading without altering the stored source", () => {
    const full = "## Answer\nNews arrives soon.\n\n## Reading\n\nReading\n\n### Horizontal lines\n\n#### Top row\n\n- **Rider with Clover**: A small stroke of luck.";
    const sections = splitSavedReadingInterpretation(full);
    expect(sections.answer).toBe("News arrives soon.");
    expect(sections.reading).not.toMatch(/^#*\s*Reading\b/i);
    expect(sections.reading).toContain("### Horizontal lines");
    expect(full).toContain("## Reading\n\nReading");
  });

  it("preserves a saved narrative evidence section while stripping only the duplicate Reading heading", () => {
    const full = "## Answer\nDirect answer.\n\n## Reading\n\nReading\n\nMain narrative.\n\n### Explore all card combinations and houses\n\n#### Houses\n\n- **House 1**: Rider in its own house.";
    const sections = splitSavedReadingInterpretation(full);
    expect(sections.answer).toBe("Direct answer.");
    expect(sections.reading).toContain("Main narrative.");
    expect(sections.reading).toContain("### Explore all card combinations and houses");
    expect(sections.reading).toContain("**House 1**");
    expect(sections.reading).not.toMatch(/^Reading\b/);
  });

  it("handles answer-only and legacy plain-text saved interpretations", () => {
    expect(splitSavedReadingInterpretation("## Answer\nOnly the answer.")).toEqual({
      answer: "Only the answer.",
      reading: null,
      legacy: null,
    });
    expect(splitSavedReadingInterpretation("A grounded saved reading.")).toEqual({
      answer: null,
      reading: null,
      legacy: "A grounded saved reading.",
    });
    expect(splitSavedReadingInterpretation("   ")).toEqual({ answer: null, reading: null, legacy: null });
    expect(splitSavedReadingInterpretation(undefined)).toEqual({ answer: null, reading: null, legacy: null });
  });

  it("keeps saved Answer and Reading styling unchanged without a duplicate avatar", () => {
    const full = "## Answer\nDirect answer.\n\n## Reading\nUnchanged reading body.";
    const sections = splitSavedReadingInterpretation(full);
    const html = renderToStaticMarkup(
      React.createElement(
        "div",
        null,
        React.createElement(AnswerSection, { testId: "saved-answer" }, sections.answer),
        React.createElement("section", { "aria-label": "Your reading" }, sections.reading),
      ),
    );
    expect(html).not.toContain('data-testid="reader-avatar"');
    expect(html).toContain('data-testid="saved-answer"');
    expect(html).toContain("Unchanged reading body.");
  });
});
