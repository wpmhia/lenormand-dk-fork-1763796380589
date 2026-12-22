import { describe, expect, it } from "vitest";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import sharp from "sharp";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ReaderAskAvatar } from "@/components/ReaderAskAvatar";
import { ReaderDrawIllustration } from "@/components/ReaderDrawIllustration";
import { ReaderRevealPortrait } from "@/components/ReaderRevealPortrait";
import { ReadingSetupHeading } from "@/components/reading/ReadingSetup";

globalThis.React = React;

const root = resolve(__dirname, "../..");
const read = (path: string) => readFileSync(resolve(root, path), "utf8");
const sha = (path: string) => createHash("sha256").update(readFileSync(resolve(root, path))).digest("hex");

describe("supplied reader image pack", () => {
  it("contains the exact supplied attentive, drawing, avatar, and hero assets", () => {
    expect(sha("assets/reader/lenormand-reader-ask.png")).toBe(
      "123d8192f3f12b375f0f6b44c18c013960376a0314b0e98716c27fa0eb719e32",
    );
    expect(sha("assets/reader/lenormand-reader-draw-desktop.png")).toBe(
      "3e6d1f3f0f26cae6fa2e1bb761d271061f4ab6aa9e09b5ed3d21a3450307db66",
    );
    expect(sha("assets/reader/lenormand-reader-draw-mobile.png")).toBe(
      "86e4a8468952e473f0cb76e8b159062c84954e63ab9a01433674de98b64a3ad7",
    );
    expect(sha("assets/reader/lenormand-reader-reveal-mobile.png")).toBe(
      "bfd121a962800e38b970a3a8278fbf4a76bde2a4a0e2de9a3a1aea8bdf45cbf6",
    );
    expect(sha("assets/avatar/lenormand-reader.png")).toBe(
      "579708e1e7a21a9172656b16bf263b49b39f2388209f69c41dddb2d664a0b2f2",
    );
    expect(sha("assets/reader/lenormand-reader-reveal.png")).toBe(
      "579708e1e7a21a9172656b16bf263b49b39f2388209f69c41dddb2d664a0b2f2",
    );
    expect(existsSync(resolve(root, "assets/avatar/lenormand-reader-avatar.webp"))).toBe(true);
    expect(existsSync(resolve(root, "public/images/lenormand-reader-avatar.webp"))).toBe(true);
    expect(existsSync(resolve(root, "public/images/lenormand-reader-ask.webp"))).toBe(true);
    expect(existsSync(resolve(root, "public/images/lenormand-reader-draw-desktop.webp"))).toBe(true);
    expect(existsSync(resolve(root, "public/images/lenormand-reader-draw-mobile.webp"))).toBe(true);
    expect(existsSync(resolve(root, "public/images/lenormand-reader-reveal-mobile.webp"))).toBe(true);
    expect(existsSync(resolve(root, "public/images/lenormand-reader-reveal.webp"))).toBe(true);
  });

  it("optimizes the flow images locally for the bundled build", async () => {
    for (const path of [
      "assets/reader/lenormand-reader-ask.webp",
      "assets/reader/lenormand-reader-reveal.webp",
    ]) {
      const meta = await sharp(resolve(root, path)).metadata();
      expect(meta.width).toBe(512);
      expect(meta.height).toBe(512);
      expect(meta.format).toBe("webp");
    }
  });
});

describe("Ask the cards reader integration", () => {
  it("shows the attentive portrait as a small circular avatar beside the setup heading", () => {
    const headingHtml = renderToStaticMarkup(React.createElement(ReadingSetupHeading));
    expect(headingHtml).toContain('data-testid="reader-ask-avatar"');
    expect(headingHtml).toContain("Ask the cards");
    expect(headingHtml.match(/data-testid="reader-ask-avatar"/g)).toHaveLength(1);
    expect(headingHtml.indexOf("reader-ask-avatar")).toBeLessThan(headingHtml.indexOf("Ask the cards"));
    const avatarHtml = renderToStaticMarkup(React.createElement(ReaderAskAvatar));
    expect(avatarHtml).toContain("rounded-full");
    expect(avatarHtml).toContain("border-primary/75");
    expect(avatarHtml).toContain("lenormand-reader-ask");
    expect(avatarHtml).not.toContain("reader-avatar");

    const setup = read("components/reading/ReadingSetup.tsx");
    expect(read("components/ReaderAskAvatar.tsx")).toContain(
      'import readerAsk from "@/assets/reader/lenormand-reader-ask.webp"',
    );
    const askAvatar = read("components/ReaderAskAvatar.tsx");
    expect(askAvatar).toContain("h-10 w-10");
    expect(askAvatar).toContain("sm:h-12 sm:w-12");
    expect(setup).toContain("text-2xl");
  });

  it("keeps the question, spread, method and primary action at full usable width", () => {
    const setup = read("components/reading/ReadingSetup.tsx");
    expect(setup).toContain('id="question"');
    expect(setup).toContain('className="rr-mask min-h-[104px] resize-none rounded-xl border-border/80 bg-card/60 pb-7 pr-16');
    expect(setup).toContain('<div className="grid gap-4 sm:grid-cols-2">');
    expect(setup).toContain("<SpreadSelect");
    expect(setup).toContain("<MethodToggle");
    expect(setup).toContain("className=\"w-full gap-2 rounded-full text-sm font-medium\"");
    expect(setup).not.toContain("lg:grid-cols-[");
  });

  it("uses the attentive heading only on the setup step and the reveal portrait on results", () => {
    const page = read("app/read/new/page.tsx");
    expect(page).toContain("<ReadingSetupHeading />");
    expect(page).toContain("<ReaderRevealPortrait />");
    expect(page).toContain("Your reading");
    expect(page.indexOf("<ReaderRevealPortrait />")).toBeLessThan(page.indexOf("Your reading"));
    expect(page).not.toContain("ReaderAskAvatar");
  });
});

describe("Draw the cards secondary artwork", () => {
  it("uses the integrated two-column draw stage with a physical interactive deck", () => {
    const page = read("app/read/new/page.tsx");
    const stage = read("components/reading/DrawStage.tsx");
    const deck = read("components/Deck.tsx");
    const drawBlock = page.slice(page.indexOf("{/* Step 2: Drawing */}"), page.indexOf("{/* Step 3: Results */}"));
    expect(drawBlock).toContain("<DrawStage");
    expect(stage).toContain("<ReaderDrawIllustration");
    expect(stage).toContain("<Deck");
    expect(stage).toContain("spreadLabel");
    expect(stage).toContain("lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]");
    const physicalBranch = drawBlock.slice(drawBlock.indexOf("<PhysicalCardInput"));
    expect(physicalBranch).not.toContain("DrawStage");
    expect(physicalBranch).not.toContain("ReaderDrawIllustration");
    expect(physicalBranch).not.toContain("ReaderAskAvatar");
    expect(physicalBranch).not.toContain("ReaderAvatar");

    expect(deck).toContain("crypto.getRandomValues");
    expect(deck).toContain("shuffled.slice(0, drawCount)");
    expect(deck).toContain("Tap the deck or use the button.");
    expect(deck).toContain('data-testid="virtual-deck-button"');
    expect(deck).toContain("drawLockRef");
    expect(deck).not.toContain("setTimeout");
    expect(deck).not.toContain("<Play");
    expect(deck).toContain("Draw {countLabel}");
    expect(deck).not.toMatch(/fan|select individual|pick a card/i);
  });

  it("renders the two supplied responsive compositions with no decorative controls", () => {
    const html = renderToStaticMarkup(React.createElement(ReaderDrawIllustration));
    expect(html).toContain("lenormand-reader-draw-desktop");
    expect(html).toContain("lenormand-reader-draw-mobile");
    expect(html).toContain("reader-draw-illustration");
    expect(html).toContain('media="(min-width: 1024px)"');
    expect(html).toContain("single-strand pearl necklace");
    expect(html).toContain("<button");
    expect(html).toContain('data-testid="reader-draw-trigger"');
    expect(html).toContain('aria-haspopup="dialog"');
  });
});

describe("Reveal portrait integration", () => {
  it("renders the reveal portrait as a local circular reader image with accessible alt text", () => {
    const html = renderToStaticMarkup(React.createElement(ReaderRevealPortrait));
    expect(html).toContain("lenormand-reader-reveal");
    expect(html).toContain('data-testid="reader-reveal-portrait"');
    expect(html).toContain("rounded-full");
    expect(html).toContain("Fictional Victorian Lenormand reader");
    expect(html).not.toContain('src="/images/lenormand-reader-reveal.webp"');
    expect(read("components/ReaderRevealPortrait.tsx")).toContain(
      'import readerReveal from "@/assets/reader/lenormand-reader-reveal.webp"',
    );
  });
});

describe("Answer implementation remains preserved", () => {
  it("keeps AnswerSection free of a duplicate reader avatar while retaining the heading", () => {
    const answer = read("components/AnswerSection.tsx");
    const avatar = read("components/ReaderAvatar.tsx");
    expect(answer).not.toContain("<ReaderAvatar");
    expect(answer).toContain("<h2");
    expect(answer).toContain("reading-answer space-y-1.5 sm:space-y-2.5");
    expect(avatar).toContain('import readerAvatar from "@/assets/avatar/lenormand-reader-avatar.webp"');
    expect(avatar).toContain("unoptimized");
    expect(read("components/NativeReadingDisplay.tsx")).toContain("<AnswerSection");
  });
});
