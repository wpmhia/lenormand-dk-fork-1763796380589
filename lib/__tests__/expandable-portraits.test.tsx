import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ReaderAvatar, READER_AVATAR_ORIGINAL_URL } from "@/components/ReaderAvatar";
import { ReaderAskAvatar, READER_ASK_ORIGINAL_URL } from "@/components/ReaderAskAvatar";
import { ReaderRevealPortrait, READER_REVEAL_ORIGINAL_URL } from "@/components/ReaderRevealPortrait";
import {
  ReaderDrawIllustration,
  READER_DRAW_DESKTOP_ORIGINAL_URL,
  READER_DRAW_MOBILE_ORIGINAL_URL,
  readerDrawOriginalPortrait,
} from "@/components/ReaderDrawIllustration";
import {
  ReadingPreparation,
  READING_PREPARING_PORTRAIT_ORIGINAL_URL,
  READING_PREPARING_MOBILE_ORIGINAL_URL,
  readingPreparingOriginalPortrait,
} from "@/components/ReadingPreparation";
import { ExpandablePortrait } from "@/components/ExpandablePortrait";
import { CardLightbox } from "@/components/CardLightbox";

globalThis.React = React;

const root = resolve(__dirname, "../..");
const read = (path: string) => readFileSync(resolve(root, path), "utf8");

describe("expandable reader portraits", () => {
  it("reuses the generalized CardLightbox for portrait originals with keyboard and focus support", () => {
    const lightbox = read("components/CardLightbox.tsx");
    expect(lightbox).toContain("portrait?: LightboxPortrait | null");
    expect(lightbox).toContain('data-testid={portraitMode ? "portrait-lightbox" : "card-lightbox"}');
    expect(lightbox).toContain('data-testid="portrait-lightbox-image"');
    expect(lightbox).toContain("object-contain");
    expect(lightbox).toContain("onClick={(event) => {");
    expect(lightbox).toContain("event.target === event.currentTarget");
    expect(lightbox).toContain("<Dialog");

    const trigger = read("components/ExpandablePortrait.tsx");
    expect(trigger).toContain("<CardLightbox");
    expect(trigger).toContain("cards={[]}");
    expect(trigger).toContain("portrait={resolved}");
    expect(trigger).toContain('aria-haspopup="dialog"');
    expect(trigger).toContain("aria-expanded={open}");
    expect(trigger).toContain("cursor-zoom-in");
    expect(trigger).toContain("group-hover:opacity-100");
    expect(trigger).toContain("triggerRef.current?.focus()");
    expect(trigger).toContain("const resolved = open");
  });

  it("uses each portrait's own full-resolution original and renders an accessible zoom trigger", () => {
    const avatarHtml = renderToStaticMarkup(React.createElement(ReaderAvatar));
    const askHtml = renderToStaticMarkup(React.createElement(ReaderAskAvatar));
    const revealHtml = renderToStaticMarkup(React.createElement(ReaderRevealPortrait));
    const drawHtml = renderToStaticMarkup(React.createElement(ReaderDrawIllustration));
    const prepareHtml = renderToStaticMarkup(React.createElement(ReadingPreparation));

    for (const [html, testId] of [
      [avatarHtml, "reader-avatar"],
      [askHtml, "reader-ask-avatar"],
      [revealHtml, "reader-reveal-portrait"],
      [drawHtml, "reader-draw-trigger"],
      [prepareHtml, "reading-preparing-portrait-trigger"],
    ] as const) {
      expect(html, testId).toContain(`data-testid="${testId}"`);
      expect(html, testId).toContain("<button");
      expect(html, testId).toContain('type="button"');
      expect(html, testId).toContain("cursor-zoom-in");
      expect(html, testId).toContain('aria-haspopup="dialog"');
      expect(html, testId).toContain('aria-expanded="false"');
      expect(html, testId).toContain("Enlarge Lenormand reader portrait");
      expect(html, testId).not.toContain("portrait-lightbox");
      expect(html, testId).not.toMatch(/<img[^>]+src="[^"]+\.png"/);
    }

    for (const file of [
      "components/ReaderAvatar.tsx",
      "components/ReaderAskAvatar.tsx",
      "components/ReaderRevealPortrait.tsx",
      "components/ReaderDrawIllustration.tsx",
      "components/ReadingPreparation.tsx",
    ]) {
      const source = read(file);
      expect(source, file).toContain('from "@/components/ExpandablePortrait"');
      expect(source, file).toMatch(/\.png"/);
    }

    expect(READER_AVATAR_ORIGINAL_URL).toContain("lenormand-reader.png");
    expect(READER_ASK_ORIGINAL_URL).toContain("lenormand-reader-ask.png");
    expect(READER_REVEAL_ORIGINAL_URL).toContain("lenormand-reader-reveal.png");
    expect(READER_DRAW_DESKTOP_ORIGINAL_URL).toContain("lenormand-reader-draw-desktop.png");
    expect(READER_DRAW_MOBILE_ORIGINAL_URL).toContain("lenormand-reader-draw-mobile.png");
    expect(READING_PREPARING_PORTRAIT_ORIGINAL_URL).toContain("lenormand-reader-preparing.png");
    expect(READING_PREPARING_MOBILE_ORIGINAL_URL).toContain("lenormand-reader-reveal-mobile.png");

    expect(readerDrawOriginalPortrait(true)).toMatchObject({ width: 1122, height: 1402 });
    expect(readerDrawOriginalPortrait(false)).toMatchObject({ width: 1672, height: 941 });
    expect(readingPreparingOriginalPortrait(true)).toMatchObject({ width: 1086, height: 1448 });
    expect(readingPreparingOriginalPortrait(false)).toMatchObject({ width: 1672, height: 941 });
  });

  it("wires the homepage hero through the same expandable original-image lightbox", () => {
    const home = read("app/HomeClient.tsx");
    expect(home).toContain("<ExpandablePortrait");
    expect(home).toContain('dataTestId="home-hero-portrait-trigger"');
    expect(home).toContain("heroOriginalPortrait");
    expect(home).toContain('from "@/assets/hero/lenormand-hero-desktop.png"');
    expect(home).toContain('from "@/assets/hero/lenormand-hero-mobile-compact.png"');
    expect(home).toContain('from "@/assets/hero/lenormand-hero-mobile.png"');
    const css = read("app/globals.css");
    expect(css).toContain(".portrait-lightbox");
    expect(css).toContain("@keyframes portraitLightboxImage");
    expect(css).toContain("prefers-reduced-motion: reduce");
  });

  it("does not render high-resolution portrait markup until the dialog is open", () => {
    const closed = renderToStaticMarkup(
      React.createElement(
        ExpandablePortrait,
        {
          portrait: { src: "/original.png", alt: "Original", width: 1000, height: 1200, title: "Portrait" },
        },
        React.createElement("img", { src: "/thumb.webp", alt: "Thumb", width: 48, height: 48 }),
      ),
    );
    expect(closed).toContain("/thumb.webp");
    expect(closed).not.toContain("/original.png");
    expect(closed).not.toContain("portrait-lightbox-image");

    const lightboxSource = read("components/CardLightbox.tsx");
    expect(lightboxSource).toContain("portrait ? (");
    expect(lightboxSource).toContain("src={portrait.src}");
  });
});
