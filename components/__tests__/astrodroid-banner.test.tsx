import { describe, expect, it } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { existsSync, readFileSync, statSync } from "node:fs";
import { resolve } from "node:path";
import { AstrodroidBanner } from "../AstrodroidBanner";

const root = resolve(__dirname, "..", "..");
const banner = readFileSync(resolve(root, "components/AstrodroidBanner.tsx"), "utf8");
const home = readFileSync(resolve(root, "app/HomeClient.tsx"), "utf8");

describe("homepage AstroDroid cross-promotion", () => {
  it("sits after the Learn section and before the support CTA", () => {
    const hero = home.indexOf("{/* Hero Section */}");
    const chooseSpread = home.indexOf("{/* Choose a Spread */}");
    const mcp = home.indexOf("{/* MCP Feature */}");
    const privacy = home.indexOf("{/* Privacy and Interpretation */}");
    const learn = home.indexOf("{/* Learn Section */}");
    const bannerUsage = home.indexOf("<AstrodroidBanner />");
    const support = home.indexOf("{/* Support / Footer CTA */}");
    expect(hero).toBeGreaterThan(-1);
    expect(chooseSpread).toBeGreaterThan(hero);
    expect(mcp).toBeGreaterThan(chooseSpread);
    expect(privacy).toBeGreaterThan(mcp);
    expect(learn).toBeGreaterThan(privacy);
    expect(bannerUsage).toBeGreaterThan(learn);
    expect(support).toBeGreaterThan(bannerUsage);
    expect(home.slice(chooseSpread, mcp)).not.toContain("<AstrodroidBanner />");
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

  it("renders one accessible responsive card with theme-driven colors in either color scheme", () => {
    (globalThis as { React?: typeof React }).React = React;
    const markup = renderToStaticMarkup(React.createElement(AstrodroidBanner));
    expect(markup).toContain('href="https://astrodroid.net/"');
    expect(markup).toContain('target="_blank"');
    expect(markup).toContain('rel="noopener noreferrer"');
    expect(markup).toContain('aria-label="AstroDroid: Your personal astrology companion (opens in a new tab)"');
    expect(markup).toContain('src="/images/astrodroid/astrodroid-logo.png"');
    expect(markup).toContain('alt=""');
    expect(markup).toContain('aria-hidden="true"');
    expect(markup).toContain("AstroDroid");
    expect(markup).toContain("Your personal astrology companion");
    expect(markup).toContain("border-border/60");
    expect(markup).toContain("bg-card/40");
    expect(markup).toContain("text-foreground");
    expect(markup).toContain("text-muted-foreground");
    expect(markup).toContain("group-hover:text-primary");
    expect(markup).toContain("max-w-md");
    expect(markup).toContain("sm:max-w-lg");
    expect(markup).not.toMatch(/dark:|prefers-color-scheme|bg-white|text-black|bg-black|text-white/i);
  });
});
