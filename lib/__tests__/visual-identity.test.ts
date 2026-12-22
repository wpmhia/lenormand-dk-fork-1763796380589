import { describe, expect, it } from "vitest";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import sharp from "sharp";

const root = resolve(__dirname, "../..");
const read = (path: string) => readFileSync(resolve(root, path), "utf8");

describe("Victorian mystic visual identity", () => {
  it("keeps PWA, browser and layout theme colours unified on midnight navy", () => {
    const manifest = JSON.parse(read("public/manifest.json"));
    expect(manifest.theme_color).toBe("#0B141E");
    expect(manifest.background_color).toBe("#0B141E");
    expect(read("app/layout.tsx")).toContain('name="theme-color" content="#0B141E"');
    expect(read("app/layout.tsx")).not.toContain("#0a0f1a");
  });

  it("ships responsive desktop and portrait hero illustrations with AVIF and WebP variants", async () => {
    const desktop = resolve(root, "public/images/lenormand-hero-desktop.webp");
    const mobile = resolve(root, "public/images/lenormand-hero-mobile.webp");
    expect(existsSync(desktop)).toBe(true);
    expect(existsSync(mobile)).toBe(true);
    expect(existsSync(resolve(root, "public/images/lenormand-hero-desktop.avif"))).toBe(true);
    expect(existsSync(resolve(root, "public/images/lenormand-hero-mobile.avif"))).toBe(true);
    expect(existsSync(resolve(root, "public/images/hero-image.jpg"))).toBe(false);

    expect(
      createHash("sha256")
        .update(readFileSync(resolve(root, "assets/hero/lenormand-hero-desktop.png")))
        .digest("hex"),
    ).toBe("eff0da7d375a0170a3b2b8b66539e2a19ce9f4f553e597e9c96186e886efdaea");
    expect(
      createHash("sha256")
        .update(readFileSync(resolve(root, "assets/hero/lenormand-hero-mobile.png")))
        .digest("hex"),
    ).toBe("ddaf21ceca6b9e566b920bde3f6a86f11ddab8ee98c8dc2698f3af99cdc120e8");

    const home = read("app/HomeClient.tsx");
    const layout = read("app/layout.tsx");
    expect(home).toContain("lenormand-hero-desktop.webp");
    expect(home).toContain("lenormand-hero-mobile.webp");
    expect(home).toContain("[1086, \"lenormand-hero-mobile.webp\"]");
    expect(home).not.toContain("[1536, \"lenormand-hero-mobile.webp\"]");
    expect(home).toContain("?v=");
    expect(home).toContain("<picture");
    expect(home).toContain('type="image/avif"');
    expect(home).toContain('type="image/webp"');
    expect(layout).toContain("lenormand-hero-desktop.webp?v=");

    const [desktopMeta, mobileMeta, desktopAvif, mobileAvif] = await Promise.all([
      sharp(desktop).metadata(),
      sharp(mobile).metadata(),
      sharp(resolve(root, "public/images/lenormand-hero-desktop.avif")).metadata(),
      sharp(resolve(root, "public/images/lenormand-hero-mobile.avif")).metadata(),
    ]);
    expect(desktopMeta.format).toBe("webp");
    expect(desktopMeta.width).toBe(1672);
    expect(desktopMeta.height).toBe(941);
    expect(mobileMeta.format).toBe("webp");
    expect(mobileMeta.width).toBe(1086);
    expect(mobileMeta.height).toBe(1448);
    expect(mobileMeta.width! * 4).toBe(mobileMeta.height! * 3);
    expect(desktopAvif.format).toBe("heif");
    expect(mobileAvif.format).toBe("heif");
  });

  it("replaces the old portrait favicons with the compass-rose identity", () => {
    for (const file of ["favicon.svg", "favicon.ico", "favicon-32x32.png", "favicon-192.png", "favicon-512.png"]) {
      expect(existsSync(resolve(root, "public", file)), file).toBe(true);
    }
    const svg = read("public/favicon.svg");
    expect(svg).toContain("#0B141E");
    expect(svg).toContain("#C6A063");
    expect(read("components/header.tsx")).toContain("BrandMark");
  });

  it("keeps cards at 2:3 and removes legacy 2.5/3.1 styles", () => {
    const css = read("app/globals.css");
    expect(css).toContain("aspect-ratio: 2 / 3;");
    expect(css).not.toContain("2.5 / 3.1");
    expect(css).toContain("--midnight: 212 46% 8%");
    expect(read("tailwind.config.ts")).toContain('midnight: "hsl(var(--midnight))"');
  });

  it("presents spread choices with miniature layouts and featured card artwork", () => {
    expect(read("components/ReadingTypeCard.tsx")).toContain("SpreadMiniature");
    const home = read("app/HomeClient.tsx");
    expect(home).toContain("CardImage");
    expect(home).toContain("getCardFaceUrl");
  });

  it("uses one compact gold BackLink pattern above titles and drops duplicate labels and counts", () => {
    const backLink = read("components/BackLink.tsx");
    expect(backLink).toContain("ArrowLeft");
    expect(backLink).toContain("min-h-11");
    expect(backLink).toContain("text-primary/70");
    expect(backLink).toContain("uppercase");
    for (const file of [
      "app/read/new/page.tsx",
      "app/history/page.tsx",
      "app/cards/[id]/CardDetailClient.tsx",
      "app/learn/ethics/page.tsx",
      "app/learn/practice/page.tsx",
      "app/learn/case-studies/page.tsx",
      "app/learn/flashcards/page.tsx",
      "app/learn/card-meanings/page.tsx",
      "app/learn/card-meanings/[id]/page.tsx",
      "components/ModulePageClient.tsx",
    ]) {
      expect(read(file), file).toContain("BackLink");
    }
    expect(read("components/reading/ReadingSetup.tsx")).toContain('className="sr-only"');
    expect(read("components/reading/ReadingHeader.tsx")).not.toContain("reading.layoutType} card");
    expect(read("app/read/new/page.tsx")).not.toContain("selectedSpread.cards} card");
    expect(read("app/read/new/page.tsx")).not.toContain(">Your question<");
  });
});
