import { describe, expect, it } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { Footer } from "@/components/Footer";
import {
  DEFAULT_SPREAD,
  DEFAULT_SPREAD_ID,
  getSpreadById,
} from "@/lib/spreads";

globalThis.React = React;

const root = resolve(__dirname, "..", "..");
const read = (path: string) => readFileSync(resolve(root, path), "utf8");
const compact = (source: string) => source.replace(/\s+/g, " ");

describe("primary navigation", () => {
  const header = read("components/header.tsx");

  it("offers New reading, Learn, History and MCP only, in that order", () => {
    expect(header).toMatch(
      /const NAV = \[\s*\{ href: "\/read\/new", label: "New reading" \},\s*\{ href: "\/learn", label: "Learn" \},\s*\{ href: "\/history", label: "History" \},\s*\{ href: "\/mcp", label: "MCP" \},?\s*\] as const;/,
    );
    expect(header).not.toMatch(/label: "(?:Home|Cards)"/);
  });

  it("preserves active-route highlighting, the New reading reset and accessibility", () => {
    expect(header).toContain('aria-current={active ? "page" : undefined}');
    expect(header).toContain("bg-selected");
    expect(header).toContain('aria-label="Primary"');
    expect(header).toContain('aria-label="Mobile"');
    expect((header.match(/NAV\.map/g) ?? []).length).toBe(2);
    expect(header).toContain(
      'return href === "/read/new" ? "/read/new?reset=true" : href;',
    );
    expect(header).toContain(
      'pathname === "/read" || pathname.startsWith("/read/")',
    );
    expect((header.match(/href=\{navHref\(item\.href\)\}/g) ?? []).length).toBe(
      2,
    );
  });

  it("styles MCP consistently with the other navigation items", () => {
    expect(header).not.toContain("PlugZap");
    expect(header).not.toContain("isMcp");
    expect(header).not.toMatch(/border-primary\/(?:25|20) bg-primary\/5/);
    expect(header).not.toMatch(/Dropdown|role="menu"|Permanent|badge/i);
  });
});

describe("homepage section order", () => {
  const home = read("app/HomeClient.tsx");

  it("places MCP below Choose a spread and AstroDroid below Learn", () => {
    const order = [
      home.indexOf("{/* Hero Section */}"),
      home.indexOf("{/* Choose a Spread */}"),
      home.indexOf("{/* MCP Feature */}"),
      home.indexOf("{/* Privacy and Interpretation */}"),
      home.indexOf("Traditional card meanings."),
      home.indexOf("{/* Learn Section */}"),
      home.indexOf("<AstrodroidBanner />"),
      home.indexOf("{/* Support / Footer CTA */}"),
    ];
    expect(order.every((index) => index > -1)).toBe(true);
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(home.slice(0, home.indexOf("{/* MCP Feature */}"))).not.toContain(
      "<AstrodroidBanner />",
    );
  });

  it("preserves the existing hero portrait assets and reading CTA", () => {
    expect(home).toContain("lenormand-hero-desktop.webp");
    expect(home).toContain("lenormand-hero-mobile-compact.webp");
    expect(home).toContain("Start a reading");
    expect(home).toContain("Draw today's card");
  });
});

describe("website default spread and reset", () => {
  it("resolves both initial setup and reset to sentence-5 without array indexes", () => {
    expect(DEFAULT_SPREAD_ID).toBe("sentence-5");
    expect(DEFAULT_SPREAD).toMatchObject({
      id: "sentence-5",
      cards: 5,
      label: "5-Card Sentence",
    });
    expect(getSpreadById("sentence-5")).toEqual(DEFAULT_SPREAD);
    expect(getSpreadById("daily-card")).toBeUndefined();

    const page = read("app/read/new/page.tsx");
    expect(page).not.toContain("getDefaultSpread");
    expect(page).not.toContain("TRADITIONAL_SPREADS[");
    expect(page).not.toContain("COMPREHENSIVE_SPREADS[");
    expect(page).toContain("useState<Spread>(DEFAULT_SPREAD)");
    expect(page).toContain("setSelectedSpread(DEFAULT_SPREAD)");
    expect(page).toContain("getSpreadById(spreadParam)");
  });
});

describe("footer navigation", () => {
  const footer = read("components/Footer.tsx");
  const markup = renderToStaticMarkup(React.createElement(Footer));

  it("retains the brand section and has three logical groups", () => {
    expect(markup).toContain('aria-label="Lenormand home"');
    const explore = markup.indexOf(">Explore</h2>");
    const technology = markup.indexOf(">Technology</h2>");
    const lenormand = markup.indexOf(">Lenormand</h2>");
    expect(explore).toBeGreaterThan(-1);
    expect(technology).toBeGreaterThan(explore);
    expect(lenormand).toBeGreaterThan(technology);

    const exploreLinks = markup.slice(explore, technology);
    for (const href of [
      'href="/"',
      'href="/read/new"',
      'href="/history"',
      'href="/cards"',
      'href="/learn"',
    ]) {
      expect(exploreLinks).toContain(href);
    }
    expect(exploreLinks).toContain(">New reading</a>");

    const technologyLinks = markup.slice(technology, lenormand);
    for (const label of ["MCP", "How readings work", "Privacy", "Terms"]) {
      expect(technologyLinks).toContain(`>${label}</a>`);
    }

    const lenormandLinks = markup.slice(lenormand);
    for (const label of ["About", "Community", "Support"]) {
      expect(lenormandLinks).toContain(label);
    }
    expect(lenormandLinks).toContain(
      'href="https://www.reddit.com/r/LenormandIntelligence/"',
    );
    expect(lenormandLinks).toContain('target="_blank"');
    expect(lenormandLinks).toContain('rel="noopener noreferrer"');
  });

  it("uses the updated attribution and avoids claiming all interpretation is on-device", () => {
    const text = compact(markup.replace(/<[^>]+>/g, " "));
    expect(text).toContain("Made by Humanstack for Élise Laurent");
    expect(footer).not.toContain("interpreted on your own device");
    expect(footer).not.toContain("MCP / AI Integration");
  });
});

describe("privacy statements distinguish website and MCP processing", () => {
  it("documents server-side MCP interpretation without paid LLM requests", () => {
    const privacy = compact(read("app/privacy/page.tsx"));
    expect(privacy).toContain("Website question-based readings:");
    expect(privacy).toContain("MCP readings:");
    expect(privacy).toContain(
      "generated on the Lenormand.dk server without any DeepSeek or other paid LLM request",
    );
    expect(privacy).toContain(
      "not saved to reading history or a database, are not written to application logs and are not sent to analytics",
    );
    expect(privacy).toContain(
      "MCP readings do not call DeepSeek or any other paid model provider",
    );
    expect(privacy).toMatch(
      /MCP questions, card layouts and reading results are processed in memory/i,
    );
    expect(privacy).not.toMatch(
      /MCP[^.]{0,180}(?:on your (?:own )?device|in your browser)/i,
    );
  });

  it("keeps terms and How Readings Work aligned with the actual processing", () => {
    const terms = compact(read("app/terms/page.tsx"));
    expect(terms).toContain(
      "MCP readings use the same native engine on our server for an external AI assistant, without calling DeepSeek or another paid LLM",
    );

    const how = compact(read("app/how-readings-work/page.tsx"));
    expect(how).toContain("One DeepSeek Answer call and a server-side Reading");
    expect(how).toContain("MCP: the same native engine without DeepSeek");
    expect(how).toContain("MCP readings skip the DeepSeek call");
    expect(how).toContain("not stored in reading history or sent to analytics");
    expect(how).not.toContain("local deterministic Reading");
  });

  it("never describes MCP interpretation as device-local", () => {
    const landing = compact(read("app/mcp/page.tsx"));
    expect(landing).toContain(
      "the native deterministic interpretation runs on Lenormand.dk&apos;s server without any DeepSeek or other paid LLM request",
    );
    expect(landing).not.toMatch(
      /MCP[^.]{0,180}(?:on your (?:own )?device|in your browser)/i,
    );
  });
});
