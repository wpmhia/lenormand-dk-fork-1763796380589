import { describe, expect, it } from "vitest";
import { existsSync, readFileSync, statSync } from "node:fs";
import { resolve } from "node:path";

const root = resolve(__dirname, "..", "..");
const banner = readFileSync(resolve(root, "components/AstrodroidBanner.tsx"), "utf8");
const home = readFileSync(resolve(root, "app/HomeClient.tsx"), "utf8");

const ALT =
  "Discover Astrodroid, your free personal astrology companion, from the creators of Lenormand.dk.";

describe("homepage Astrodroid banner", () => {
  it("sits below the primary features and above the educational content", () => {
    const howItWorks = home.indexOf("{/* How It Works */}");
    const bannerUsage = home.indexOf("<AstrodroidBanner />");
    const learn = home.indexOf("{/* Learn Section */}");
    expect(howItWorks).toBeGreaterThan(-1);
    expect(bannerUsage).toBeGreaterThan(howItWorks);
    expect(learn).toBeGreaterThan(bannerUsage);
  });

  it("links to Astrodroid in a new tab with the correct brand and alt text", () => {
    expect(banner).toContain('href={BANNER_HREF}');
    expect(banner).toContain('const BANNER_HREF = "https://astrodroid.net/";');
    expect(banner).toContain('target="_blank"');
    expect(banner).toContain('rel="noopener noreferrer"');
    expect(banner).toContain(ALT);
    expect(banner).not.toMatch(/AstroDroid/);
  });

  it("uses local optimized AVIF and WebP artwork with fixed aspect ratios", () => {
    expect(banner).toContain('type="image/avif"');
    expect(banner).toContain('type="image/webp"');
    expect(banner).toContain("aspect-[720/650]");
    expect(banner).toContain("aspect-[2172/724]");
    expect(banner).toContain('loading="lazy"');
    expect(banner).toContain('decoding="async"');
    for (const match of banner.matchAll(/\/images\/astrodroid\/[a-z0-9.-]+/g)) {
      const file = resolve(root, "public", match[0].slice(1));
      expect(existsSync(file), match[0]).toBe(true);
      expect(statSync(file).size).toBeGreaterThan(0);
    }
  });

  it("tracks clicks through the existing analytics helper only", () => {
    expect(banner).toContain('trackEvent("astrodroid_banner_click")');
    expect(banner).toContain('from "@/lib/analytics"');
    expect(banner).not.toMatch(/gtag|fbq|plausible|posthog|mixpanel|cookie/i);
  });
});
