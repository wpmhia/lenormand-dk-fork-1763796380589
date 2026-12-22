import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { FAVICON_PATHS, FAVICON_REVISION } from "@/lib/favicon";

const root = resolve(__dirname, "../..");
const read = (path: string) => readFileSync(resolve(root, path), "utf8");

describe("deployed favicon cache invalidation", () => {
  it("derives the revision from the current compass-rose favicon bytes", () => {
    const files = [
      "favicon.ico",
      "favicon.svg",
      "favicon-32x32.png",
      "favicon-192.png",
      "favicon-512.png",
    ];
    const hash = createHash("sha256");
    for (const file of files) {
      hash.update(file);
      hash.update("\0");
      hash.update(readFileSync(resolve(root, "public", file)));
    }
    expect(hash.digest("hex").slice(0, 12)).toBe(FAVICON_REVISION);
    expect(FAVICON_REVISION).toMatch(/^[a-f0-9]{12}$/);
    for (const value of Object.values(FAVICON_PATHS)) {
      expect(value).toContain(`?v=${FAVICON_REVISION}`);
    }
  });

  it("references versioned favicon URLs in metadata, manual links and manifest", () => {
    const layout = read("app/layout.tsx");
    expect(layout).toContain('import { FAVICON_REVISION } from "@/lib/favicon"');
    for (const path of [
      "/favicon.ico",
      "/favicon.svg",
      "/favicon-32x32.png",
      "/favicon-192.png",
      "/favicon-512.png",
    ]) {
      expect(layout).toContain(`${path}?v=${"${FAVICON_REVISION}"}`);
    }
    expect(layout).not.toMatch(/href="\/favicon[^"]*"/);
    expect(layout).not.toMatch(/url: "\/favicon/);

    const manifest = JSON.parse(read("public/manifest.json"));
    expect(manifest.icons.map((icon: { src: string }) => icon.src)).toEqual([
      FAVICON_PATHS.png192,
      FAVICON_PATHS.png512,
    ]);
  });

  it("forces favicon and manifest revalidation instead of immutable root-path caching", async () => {
    const configModule = await import("../../next.config.js");
    const config = configModule.default ?? configModule;
    const headers = (await config.headers()) as {
      source: string;
      headers: { key: string; value: string }[];
    }[];
    const find = (source: string) =>
      headers.find((entry) => entry.source === source)?.headers ?? [];
    for (const source of [
      "/favicon.ico",
      "/favicon.svg",
      "/favicon-32x32.png",
      "/favicon-192.png",
      "/favicon-512.png",
      "/manifest.json",
    ]) {
      const cache = find(source).find((header) => header.key === "Cache-Control")?.value;
      expect(cache, source).toBe("public, max-age=0, must-revalidate");
    }
    expect(
      find("/images/:path*").find((header) => header.key === "Cache-Control")?.value,
    ).toContain("immutable");
    expect(headers.some((entry) => entry.source.includes(":all*"))).toBe(false);
  });
});
