import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import sharp from "sharp";
import { describe, expect, it } from "vitest";

const root = resolve(__dirname, "../..");
const read = (path: string) => readFileSync(resolve(root, path), "utf8");
const sha = (path: string) =>
  createHash("sha256").update(readFileSync(resolve(root, path))).digest("hex");

const photos = {
  "public/images/about/elise-laurent.webp":
    "ade1561137fcfe2458f07afcf3080e026b1e500a88be82056526e2ebb905c816",
  "public/images/about/elise-disneyland.jpg":
    "364cca128ab80af1b41b19269b2a1895944421fcfae35d769ba8401a5bc312dd",
  "public/images/about/elise-dinner.jpg":
    "6b48b1d862c2b0f9a2747bd6f9fe4f274eef0434fe576bbea2c076606d2c1fb2",
  "public/images/about/elise-victorian-navy.webp":
    "258177110f732fe3d59605322fffcab3130f5a7856fed1a02b95178febe1bab6",
  "public/images/about/elise-victorian-burgundy.webp":
    "9ec4986a5f179f5ec56e9c38112fc92ce4d4a3ebd022085db5e817fc66e80f54",
};

describe("Élise Laurent editorial About page", () => {
  it("installs the supplied About photography unchanged", async () => {
    for (const [path, hash] of Object.entries(photos)) {
      expect(existsSync(resolve(root, path)), path).toBe(true);
      expect(sha(path), path).toBe(hash);
      const meta = await sharp(resolve(root, path)).metadata();
      expect(meta.width).toBe(path.endsWith(".jpg") ? 1024 : 960);
      expect(meta.height).toBe(path.endsWith(".jpg") ? 1024 : 960);
      expect(meta.format).toBe(path.endsWith(".jpg") ? "jpeg" : "webp");
    }
  });

  it("centres the editorial narrative on Élise Laurent and includes the supplied copy", () => {
    const about = read("app/about/page.tsx");
    for (const phrase of [
      "Meet",
      "Élise Laurent",
      "Fashion, forgotten traditions and the stories within the cards.",
      "I&apos;ve always been drawn to things with a story.",
      "Thirty-six little illustrations, each seemingly simple, yet capable",
      "Lenormand.dk is where these interests come together.",
      "French tradition.",
      "Nordic simplicity.",
      "Lenormand.dk combines the richness of traditional French Lenormand",
      "The Danish domain should feel like a deliberate part of the brand",
      "Why Denmark?",
      "hygge",
      "A little Parisian mystery, a little Danish warmth, and a quiet",
      "The Danish domain is part of that identity, but the cards",
      "A moment for yourself",
      "All you need is a little curiosity.",
      "Make yourself comfortable, and let&apos;s see what the cards have to",
    ]) {
      expect(about, phrase).toContain(phrase);
    }

    expect(about).toContain("/images/about/elise-laurent.webp");
    expect(about).toContain("/images/about/elise-disneyland.jpg");
    expect(about).toContain("/images/about/elise-dinner.jpg");
    expect(about).not.toContain("elise-victorian-navy");
    expect(about).not.toContain("elise-victorian-burgundy");
  });

  it("removes the previous founder and old About artwork from editorial content and metadata", () => {
    const about = read("app/about/page.tsx");
    for (const old of [
      "Willem",
      "Gielen",
      "founder",
      "Founder",
      "physician",
      "software developer",
      "lenormand-about-hero",
      "lenormand-about-detail",
      'title: "About Lenormand"',
    ]) {
      expect(about, old).not.toContain(old);
    }
    expect(about).not.toMatch(/\b(pearl|necklace|jewellery|jewelry|hair|eyes)\b/i);
    expect(about).toContain("Credits &amp; transparency");
    expect(about).not.toContain("AI-generated");
    expect(about).not.toContain("fictional");
    expect(about).not.toContain("do not depict a real person");
    expect(about).toContain("Élise Laurent is the Lenormand reader behind Lenormand.dk");
  });

  it("keeps detailed reading architecture on How Readings Work and preserves legal/privacy links", () => {
    const how = read("app/how-readings-work/page.tsx").replace(/\s+/g, " ");
    for (const phrase of [
      "Native facts and traditional knowledge",
      "One DeepSeek Answer call and a server-side Reading",
      "no separate understanding",
      "concise English Answer",
      "MCP: the same native engine without DeepSeek",
      "without calling DeepSeek or any other paid LLM",
      "Copy for AI",
      "Daily Card",
    ]) {
      expect(how, phrase).toContain(phrase);
    }
    const about = read("app/about/page.tsx");
    expect(about).toContain('href="/how-readings-work"');
    expect(about).toContain('href="/privacy"');
    expect(about).toContain('href="/terms"');
    expect(about).toContain('href="/read/new"');
  });
});
