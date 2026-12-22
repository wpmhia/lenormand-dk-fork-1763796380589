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

describe("official fictional Lenormand reader avatar", () => {
  it("uses the dedicated supplied portrait, not a homepage hero crop", async () => {
    const source = resolve(root, "assets/avatar/lenormand-reader.png");
    const publicAsset = resolve(root, "public/images/lenormand-reader-avatar.webp");
    expect(existsSync(source)).toBe(true);
    expect(existsSync(publicAsset)).toBe(true);
    expect(createHash("sha256").update(readFileSync(source)).digest("hex")).toBe(
      "ab209d2b4805c34cd64207298f07533997b737446c5fb785149561bb2ab16e9a",
    );
    expect(READER_AVATAR_URL).toContain("lenormand-reader-avatar.webp");
    expect(READER_AVATAR_URL).not.toMatch(/^https?:/);
    expect(READER_AVATAR_ALT).toMatch(/fictional/i);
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

  it("keeps the Answer heading above the avatar-left answer row with mobile stacking below 380px", () => {
    const html = renderToStaticMarkup(
      React.createElement(AnswerSection, { testId: "answer-text", children: "The cards favour the project." } as never),
    );
    const headingAt = html.indexOf(">Answer</h2>");
    const avatarAt = html.indexOf('data-testid="reader-avatar"');
    const answerAt = html.indexOf("The cards favour the project.");
    expect(headingAt).toBeGreaterThan(-1);
    expect(avatarAt).toBeGreaterThan(headingAt);
    expect(answerAt).toBeGreaterThan(avatarAt);
    expect(html.match(/data-testid="reader-avatar"/g)).toHaveLength(1);
    expect(html).toContain("min-[380px]:flex-row");
    expect(html).toContain("flex-col");
  });

  it("is wired once into live Answer sections and reused in saved readings", () => {
    const live = read("components/NativeReadingDisplay.tsx");
    expect(live).toContain("<AnswerSection");
    expect(live).not.toContain("ReaderAvatar");
    expect(live).toContain("<ReadingMarkdown>{reading.answer}</ReadingMarkdown>");

    const history = read("app/history/page.tsx");
    expect(history).toContain("SavedReadingInterpretation");
    expect(history).toContain("<AnswerSection");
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

  it("shows one avatar per saved Answer and leaves Reading styling unchanged", () => {
    const full = "## Answer\nDirect answer.\n\n## Reading\nUnchanged reading body.";
    const sections = splitSavedReadingInterpretation(full);
    const html = renderToStaticMarkup(
      React.createElement(
        "div",
        null,
        React.createElement(AnswerSection, { testId: "saved-answer", children: sections.answer } as never),
        React.createElement("section", { "aria-label": "Your reading" }, sections.reading),
      ),
    );
    expect(html.match(/data-testid="reader-avatar"/g)).toHaveLength(1);
    expect(html).toContain('data-testid="saved-answer"');
    expect(html).toContain("Unchanged reading body.");
  });
});
