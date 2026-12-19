import { describe, expect, it } from "vitest";
import { existsSync, readFileSync, statSync } from "node:fs";
import { resolve } from "node:path";

const root = resolve(__dirname, "..", "..");
const banner = readFileSync(resolve(root, "components/AstrodroidBanner.tsx"), "utf8");
const home = readFileSync(resolve(root, "app/HomeClient.tsx"), "utf8");

describe("homepage AstroDroid cross-promotion", () => {
  it("sits directly below the hero and before the spread selection", () => {
    const hero = home.indexOf("{/* Hero Section */}");
    const bannerUsage = home.indexOf("<AstrodroidBanner />");
    const chooseSpread = home.indexOf("{/* Choose a Spread */}");
    expect(hero).toBeGreaterThan(-1);
    expect(bannerUsage).toBeGreaterThan(hero);
    expect(chooseSpread).toBeGreaterThan(bannerUsage);
  });

  it("keeps the existing destination as a whole-card external link", () => {
    expect(banner).toContain('const BANNER_HREF = "https://astrodroid.net/";');
    expect(banner).toContain("href={BANNER_HREF}");
    expect(banner).toContain('target="_blank"');
    expect(banner).toContain('rel="noopener noreferrer"');
    expect(banner).toContain("aria-label={`${BANNER_LABEL} (opens in a new tab)`}");
  });

  it("uses the compact logo, English brand and one short subtitle", () => {
    expect(banner).toContain('const BANNER_BRAND = "AstroDroid";');
    expect(banner).toContain('const BANNER_SUBTITLE = "Your personal astrology companion";');
    expect(banner).toContain('const BANNER_LOGO = "/images/astrodroid/astrodroid-logo.png";');
    expect(banner).toContain("max-w-md");
    expect(banner).toContain("sm:max-w-lg");
    expect(banner).toContain("min-h-16");
    expect(banner).toContain("sm:min-h-[68px]");
    expect(banner).toContain("h-9 w-9");
    expect(banner).toContain("sm:h-10 sm:w-10");
    const logo = resolve(root, "public/images/astrodroid/astrodroid-logo.png");
    expect(existsSync(logo)).toBe(true);
    expect(statSync(logo).size).toBeGreaterThan(0);
  });

  it("uses a subtle arrow instead of a large CTA and removes oversized artwork", () => {
    expect(banner).toContain("ArrowUpRight");
    expect(banner).toContain("h-4 w-4");
    expect(banner).not.toMatch(/Astrodroid-banner|astrodroid-banner|Visit Astrodroid|<picture|aspect-\[|gradient|bg-primary|rounded-sm/);
    expect(banner).not.toMatch(/free|Discover|Visit/i);
  });

  it("uses semantic theme tokens for light and dark modes", () => {
    expect(banner).toContain("border-border/60");
    expect(banner).toContain("bg-card/40");
    expect(banner).toContain("text-foreground");
    expect(banner).toContain("text-muted-foreground");
    expect(banner).not.toMatch(/\b(?:bg|text|border)-(?:white|black|slate|gray|zinc|neutral|stone)-/);
  });

  it("tracks clicks through the existing analytics helper only", () => {
    expect(banner).toContain('trackEvent("astrodroid_banner_click")');
    expect(banner).toContain('from "@/lib/analytics"');
    expect(banner).not.toMatch(/gtag|fbq|plausible|posthog|mixpanel|cookie/i);
  });
});
