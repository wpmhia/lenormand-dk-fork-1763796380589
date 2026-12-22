import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import sharp from "sharp";
import {
  CARD_ASSETS,
  CARD_BACK_URL,
  CARD_FACE_FILES,
  CARD_FACE_REVISIONS,
  CARD_FACE_URLS,
  DECK_ASSET_ROOT,
  getCardFaceUrl,
} from "@/lib/card-assets";
import { CARD_CATALOG } from "@/lib/card-catalog";

const root = resolve(__dirname, "../..");
const publicFile = (url: string) => resolve(root, "public", url.split("?")[0].slice(1));

describe("Victorian deck asset registry", () => {
  it("maps all 36 canonical card ids to their numbered face files", () => {
    expect(Object.keys(CARD_FACE_URLS).map(Number).sort((a, b) => a - b)).toEqual(
      Array.from({ length: 36 }, (_, i) => i + 1),
    );
    expect(CARD_ASSETS.deckId).toBe("victorian");
    expect(CARD_ASSETS.cardBack).toBe(CARD_BACK_URL);
    for (const card of CARD_CATALOG) {
      const url = getCardFaceUrl(card.id);
      expect(url).toBe(CARD_FACE_URLS[card.id]);
      expect(url).toMatch(new RegExp(`^${DECK_ASSET_ROOT}/cards/${String(card.id).padStart(2, "0")}-[a-z]+\\.webp(?:\\?v=[a-f0-9]+)?$`));
      expect(card.imageUrl).toBe(url);
      expect(CARD_FACE_FILES[card.id]).toBeTruthy();
    }
  });

  it("ships every face and the shared back as 340x510 WebP files", async () => {
    const urls = [CARD_BACK_URL, ...Object.values(CARD_FACE_URLS)];
    for (const url of urls) {
      const file = publicFile(url);
      expect(existsSync(file), url).toBe(true);
      const metadata = await sharp(file).metadata();
      expect(metadata.format, url).toBe("webp");
      expect(metadata.width, url).toBe(340);
      expect(metadata.height, url).toBe(510);
    }
    const cardDir = publicFile(`${DECK_ASSET_ROOT}/cards`);
    expect(readdirSync(cardDir).filter((name) => name.endsWith(".webp"))).toHaveLength(36);
  });

  it("cache-busts the active card artwork so immutable caches fetch the supplied artwork", () => {
    const expectedHashes: Record<number, string> = {
      28: "dd3edc7fe7869b1e1eebc1f22bc762ed408169c5e908e0333be5a9513ea3640b",
      29: "c12ae3b349066ba915e7eb35653b91fef461fbe06e620641387e96babc2de829",
    };
    for (const [idKey, expectedHash] of Object.entries(expectedHashes)) {
      const id = Number(idKey);
      const url = getCardFaceUrl(id);
      const revision = CARD_FACE_REVISIONS[id];
      expect(revision).toBe(expectedHash.slice(0, 12));
      expect(url).toBe(`${DECK_ASSET_ROOT}/cards/${CARD_FACE_FILES[id]}?v=${revision}`);
      const file = publicFile(url);
      expect(readFileSync(file).length).toBeGreaterThan(0);
      expect(createHash("sha256").update(readFileSync(file)).digest("hex")).toBe(expectedHash);
    }
  });

  it("removes legacy card artwork and keeps no obsolete references", () => {
    expect(existsSync(resolve(root, "public/images/cards"))).toBe(false);
    expect(existsSync(resolve(root, "public/images/card-back.png"))).toBe(false);
    const roots = ["app", "components", "lib", "public/data/cards.json"];
    const offenders: string[] = [];
    const walk = (path: string) => {
      if (!existsSync(path)) return;
      if (path.endsWith(".json")) {
        const content = readFileSync(path, "utf8");
        if (/\/images\/cards\/|\/images\/card-back\.png|cards-placeholder\.jpg/.test(content)) offenders.push(path);
        return;
      }
      for (const entry of readdirSync(path, { withFileTypes: true })) {
        const child = resolve(path, entry.name);
        if (entry.isDirectory()) walk(child);
        else if (/\.(ts|tsx|css|json)$/.test(entry.name) && !entry.name.endsWith(".test.ts")) {
          const content = readFileSync(child, "utf8");
          if (/\/images\/cards\/|\/images\/card-back\.png|cards-placeholder\.jpg/.test(content)) {
            offenders.push(child);
          }
        }
      }
    };
    for (const entry of roots) walk(resolve(root, entry));
    expect(offenders).toEqual([]);
  });

  it("uses the 2:3 ratio without cropping and reuses one background component", () => {
    const css = readFileSync(resolve(root, "app/globals.css"), "utf8");
    expect(css).toContain("aspect-ratio: 2 / 3;");
    expect(css).toContain("object-contain");
    const cardBack = readFileSync(resolve(root, "components/CardBack.tsx"), "utf8");
    expect(cardBack).toContain("CARD_BACK_URL");
    const card = readFileSync(resolve(root, "components/Card.tsx"), "utf8");
    expect(card).toContain("getCardFaceUrl(card.id)");
    expect(card).toContain("CardBack");
    expect(card).not.toContain("#${card.id}");
  });
});
