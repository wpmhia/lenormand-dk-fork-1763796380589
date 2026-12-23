import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import sharp from "sharp";
import { describe, expect, it } from "vitest";

const root = resolve(__dirname, "../..");
const read = (path: string) => readFileSync(resolve(root, path), "utf8");
const sha = (path: string) =>
  createHash("sha256").update(readFileSync(resolve(root, path))).digest("hex");

describe("mobile-first responsive artwork", () => {
  it("installs the compact 3:2 hero and the 16:9 mobile reveal composition from the supplied files", async () => {
    expect(sha("assets/hero/lenormand-hero-mobile-compact.png")).toBe(
      "6310396174e8293e9a051cbfc32ddd38326cd56b1ae3db47d2fef6f64191856d",
    );
    expect(sha("assets/reader/lenormand-reader-reveal-mobile.png")).toBe(
      "22e9cd564b3653bdf18f313dbb7175853714fbee51d6771cbcc39d3a7d0141dc",
    );

    const compact = await sharp(resolve(root, "public/images/lenormand-hero-mobile-compact.webp")).metadata();
    expect(compact.width).toBe(1536);
    expect(compact.height).toBe(1024);
    expect(compact.format).toBe("webp");
    expect(existsSync(resolve(root, "public/images/lenormand-hero-mobile-compact.avif"))).toBe(true);
    expect(existsSync(resolve(root, "public/images/lenormand-hero-mobile-compact-640.webp"))).toBe(true);

    const reveal = await sharp(resolve(root, "public/images/lenormand-reader-reveal-mobile.webp")).metadata();
    expect(reveal.width).toBe(1280);
    expect(reveal.height).toBe(720);
    expect(reveal.format).toBe("webp");
    expect(existsSync(resolve(root, "public/images/lenormand-reader-reveal-mobile.avif"))).toBe(true);
    expect(existsSync(resolve(root, "assets/reader/lenormand-reader-reveal-mobile.webp"))).toBe(true);
  });

  it("uses responsive art direction for the mobile homepage while preserving the desktop hero", () => {
    const home = read("app/HomeClient.tsx");
    expect(home).toContain('heroImage = heroVersion("lenormand-hero-desktop.webp")');
    expect(home).toContain("lenormand-hero-mobile-compact");
    expect(home).toContain('media="(max-width: 767px) and (orientation: portrait)"');
    expect(home).toContain("heroMobileCompactWebpSrcSet");
    expect(home).toContain("heroMobileCompactAvifSrcSet");
    expect(home).toContain("heroMobileWebpSrcSet");
    expect(home).toContain("heroDesktopWebpSrcSet");
    expect(home.match(/<picture/g)).toHaveLength(1);
    expect(home).toContain("single-strand pearl necklace");

    const css = read("app/globals.css");
    expect(css).toContain(".lenormand-hero__media");
    expect(css).toMatch(/max-width:\s*767px/);
    expect(css).toMatch(/height:\s*clamp\(210px,\s*60vw,\s*260px\)/);
    expect(css).toMatch(/object-position:\s*center 42%/);
    expect(css).toMatch(/max-height:\s*700px/);
    expect(css).toContain("aspect-ratio: 3 / 2");
  });

  it("shows the landscape reveal artwork on phones and the portrait on desktop with a compact bounded height", () => {
    const prep = read("components/ReadingPreparation.tsx");
    expect(prep).toContain('import preparingPortrait from "@/assets/reader/lenormand-reader-preparing.webp"');
    expect(prep).toContain('import preparingMobile from "@/assets/reader/lenormand-reader-reveal-mobile.webp"');
    expect(prep).toContain('<source media="(min-width: 640px)" srcSet={preparingPortraitSrc}');
    expect(prep).toContain("src={preparingMobileSrc}");
    expect(prep).not.toContain("next/image");
    expect(prep).toContain('loading="eager"');
    expect(prep).not.toMatch(/setTimeout|setInterval|progress|percent/i);
    expect(prep.indexOf("reading-preparing-portrait")).toBeLessThan(prep.indexOf("reading-preparing-indicator"));
    expect(prep.indexOf("reading-preparing-indicator")).toBeLessThan(prep.indexOf("{READING_PREPARING_MESSAGE}"));

    const css = read("app/globals.css");
    expect(css).toContain(".reading-preparing__media");
    expect(css).toContain(".reading-preparing__portrait");
    expect(css).toMatch(/height:\s*clamp\(180px,\s*52vw,\s*235px\)/);
    expect(css).toMatch(/@media \(min-width: 640px\)\s*\{\s*\.reading-preparing__media/);
  });

  it("uses one coherent Lenormand brand and preserves integrations", () => {
    const files = [
      "app/layout.tsx",
      "app/read/new/layout.tsx",
      "app/read/layout.tsx",
      "app/read/shared/[encoded]/layout.tsx",
      "app/about/page.tsx",
      "app/support/page.tsx",
      "app/membership/page.tsx",
      "app/privacy/page.tsx",
      "app/terms/page.tsx",
      "app/history/layout.tsx",
      "app/learn/layout.tsx",
      "app/how-readings-work/page.tsx",
      "app/cards/[id]/page.tsx",
      "components/Footer.tsx",
      "components/header.tsx",
      "public/manifest.json",
      "public/.well-known/gpt.json",
    ];
    for (const path of files) {
      const source = read(path);
      expect(source, path).not.toContain("Lenormand Intelligence");
    }
    expect(read("components/header.tsx")).toContain(">\n            Lenormand\n          </span>");
    expect(JSON.parse(read("public/manifest.json")).name).toBe("Lenormand");
    expect(read("app/layout.tsx")).toContain("725954cf-c348-4e03-9516-bf3afd9dbaef");
    expect(read("app/layout.tsx")).toContain("https://lenormand.dk");
    expect(read("lib/analytics.ts")).toContain("/read/shared");
  });
});

describe("draw experience architecture", () => {
  it("renders the already-selected cards in place with a stationary 3D reveal", () => {
    const deck = read("components/Deck.tsx");
    expect(deck).toContain("drawLockRef");
    expect(deck).toContain("crypto.getRandomValues");
    expect(deck).toContain("shuffled.slice(0, drawCount)");
    expect(deck).not.toContain("<Play");
    expect(deck).not.toContain("setTimeout");

    const page = read("app/read/new/page.tsx");
    expect(page).not.toContain("DealingOverlay");
    expect(page).not.toContain("isDealing");
    expect(page).not.toContain("dealOrigin");
    expect(page).not.toContain("getBoundingClientRect");
    const drawHandler = page.slice(page.indexOf("const handleVirtualDraw"), page.indexOf("const handlePhysicalSubmit"));
    expect(drawHandler).toContain("setDrawnCards(readingCards)");
    expect(drawHandler).not.toContain("setTimeout");

    const card = read("components/Card.tsx");
    expect(card).toContain("card-reveal");
    expect(card).toContain("card-flip-inner");
    expect(card).toContain("card-flip-front");
    expect(card).toContain("card-flip-back");
    expect(card).toContain("revealDelay");
    expect(card).not.toContain("translate(");

    const css = read("app/globals.css");
    expect(css).toContain("rotateY(180deg)");
    expect(css).toContain("transform-origin: center center");
    expect(css).toMatch(/cardRevealFlip 600ms/);
    expect(css).toContain("prefers-reduced-motion: reduce");
    expect(css).not.toContain(".stagger-reveal");
  });

  it("keeps the reader integrated and avoids oversized imagery on the completed reading", () => {
    const page = read("app/read/new/page.tsx");
    const results = page.slice(page.indexOf("{/* Step 3: Results */}"));
    expect(results).not.toContain("ReaderDrawIllustration");
    expect(results).not.toContain("ReadingPreparation");
    expect(page).toContain("<ReaderRevealPortrait />");
    const display = read("components/NativeReadingDisplay.tsx");
    expect(display).toContain("<AnswerSection");
    expect(display).toContain("<ReadingPreparation />");
  });
});
