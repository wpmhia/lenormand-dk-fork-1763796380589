import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ReadingPreparation, READING_PREPARING_ALT, READING_PREPARING_MESSAGE } from "@/components/ReadingPreparation";

globalThis.React = React;

const root = process.cwd();
const read = (relativePath: string) => readFileSync(resolve(root, relativePath), "utf8");
const sha = (relativePath: string) =>
  createHash("sha256").update(readFileSync(resolve(root, relativePath))).digest("hex");

describe("premium reading preparation state", () => {
  it("uses the supplied intimate reader portrait without altering the original asset", () => {
    expect(sha("assets/reader/lenormand-reader-preparing.png")).toBe(
      "6b91436d0285c4ac6124dda4b4f80004b3bfae6a1eec37c10812abce6cea23b2",
    );
    expect(sha("assets/reader/lenormand-reader-reveal-mobile.png")).toBe(
      "22e9cd564b3653bdf18f313dbb7175853714fbee51d6771cbcc39d3a7d0141dc",
    );
    expect(existsSync(resolve(root, "assets/reader/lenormand-reader-preparing.webp"))).toBe(true);
    expect(existsSync(resolve(root, "assets/reader/lenormand-reader-reveal-mobile.webp"))).toBe(true);
    expect(existsSync(resolve(root, "public/images/lenormand-reader-preparing.webp"))).toBe(true);
    expect(existsSync(resolve(root, "public/images/lenormand-reader-reveal-mobile.webp"))).toBe(true);
    const component = read("components/ReadingPreparation.tsx");
    expect(component).toContain('import preparingPortrait from "@/assets/reader/lenormand-reader-preparing.webp"');
    expect(component).toContain('import preparingMobile from "@/assets/reader/lenormand-reader-reveal-mobile.webp"');
  });

  it("renders the portrait prominently with an antique-gold indicator and exact status text", () => {
    const html = renderToStaticMarkup(React.createElement(ReadingPreparation));
    expect(READING_PREPARING_MESSAGE).toBe("Preparing your reading…");
    expect(html).toContain(READING_PREPARING_MESSAGE);
    expect(html).toContain(READING_PREPARING_ALT);
    expect(html).toContain("single-strand pearl necklace");
    expect(html).toContain("hand resting near her chin");
    expect(html).toContain('data-testid="reading-preparing"');
    expect(html).toContain('data-testid="reading-preparing-portrait"');
    expect(html).toContain('data-testid="reading-preparing-indicator"');
    expect(html).toContain('role="status"');
    expect(html).toContain('aria-live="polite"');
    expect(html).toContain('aria-busy="true"');
    expect(html).toContain("reading-preparing__media");
    expect(html).toContain("reading-preparing__portrait");
    expect(html).toContain('media="(min-width: 640px)"');
    expect(html).toContain("text-primary");
  });

  it("preloads the fixed-ratio portrait and respects reduced motion without fake delays", () => {
    const component = read("components/ReadingPreparation.tsx");
    expect(component).toContain("width={600}");
    expect(component).toContain("height={800}");
    expect(component).toContain("width={1280}");
    expect(component).toContain("height={720}");
    expect(component).toContain('loading="eager"');
    expect(component).toContain("motion-reduce:animate-none");
    expect(component).not.toMatch(/setTimeout|setInterval|progress|percent|random/i);
    expect(component).not.toMatch(/seductive|sensual/i);

    const css = read("app/globals.css");
    expect(css).toContain(".reading-crossfade-in");
    expect(css).toContain("@keyframes readingCrossfadeIn");
    expect(css).toContain(".reading-preparing__portrait");
    expect(css).toMatch(/height:\s*clamp\(180px,\s*52vw,\s*235px\)/);
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\)/);
  });

  it("replaces the authoritative pending state in both assisted and native reading paths", () => {
    const display = read("components/NativeReadingDisplay.tsx");
    expect(display).toContain("if (isPending) {");
    expect(display).toContain("return <ReadingPreparation />;");
    expect(display).toContain("reading-crossfade-in");
    expect(display).not.toContain("Reading your cards");
    expect(display).toContain('data-testid="reading-error"');

    const shared = read("app/read/shared/[encoded]/SharedReadingClient.tsx");
    expect(shared).toContain("isPending={nativePending}");
    expect(shared).not.toContain("{nativePending && <ReadingPreparation />}");
    expect(shared).not.toContain("ReadingPreparation");
    expect(shared).not.toContain("AIThinkingIndicator");
  });
  it("keeps the internally available native answer hidden until a plain-text rewrite settles", () => {
    const hook = read("hooks/useNativeReading.ts");
    const start = hook.indexOf("const nativeDisplay = degradedMode");
    const end = hook.indexOf("} catch (nativeError)", start);
    const block = hook.slice(start, end);
    expect(block).toContain("setReading(nativeDisplay);");
    expect(block).toContain("finalizeReadingWithNarrative(");
    expect(block.indexOf("setReading(nativeDisplay);")).toBeLessThan(block.indexOf("finalizeReadingWithNarrative("));
    expect(block).toContain("setReading(finalized.reading);");
    expect(block).toContain("setReading({");
    expect(block).not.toMatch(/setReading\(nativeDisplay\);[^}]*setIsPending\(false\);[^}]*finalizeReadingWithNarrative/);

    const display = read("components/NativeReadingDisplay.tsx");
    expect(display).toContain("if (isPending) {");
    expect(display).toContain("return <ReadingPreparation />;");
    expect(display.indexOf("if (isPending)")).toBeLessThan(display.indexOf("native-answer"));
    expect(display).toContain('data-testid="follow-up-preparing"');
    expect(display).toContain("reading-crossfade-in");
    expect(display).toContain("if (isPending) return;\n    if (!reading || !completionId || completionReported) return;");

    const shared = read("app/read/shared/[encoded]/SharedReadingClient.tsx");
    const sharedNative = shared.indexOf("const displayed = traditional");
    expect(shared.indexOf("setNativeReading(displayed);")).toBeGreaterThan(sharedNative);
    expect(shared.indexOf("finalizeReadingWithNarrative(")).toBeGreaterThan(sharedNative);
    expect(shared).toContain("setNativeReading(finalized.reading);");
    expect(shared.lastIndexOf("setNativePending(false);")).toBeGreaterThan(shared.lastIndexOf("finalizeReadingWithNarrative("));
  });

});
