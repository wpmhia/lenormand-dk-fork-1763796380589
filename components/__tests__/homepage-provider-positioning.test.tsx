import { describe, expect, it } from "vitest";
import { readFileSync, existsSync, statSync } from "node:fs";
import { resolve } from "node:path";
import { AI_PROVIDER_ASSETS } from "@/components/AIProviderMark";

const root = resolve(__dirname, "..", "..");
const home = readFileSync(resolve(root, "app/HomeClient.tsx"), "utf8");
const globals = readFileSync(resolve(root, "app/globals.css"), "utf8");
const heroBlock = home.slice(
  home.indexOf("{/* Hero Section */}"),
  home.indexOf("{/* Choose a Spread */}"),
);
const mcpBlock = home.slice(
  home.indexOf("{/* MCP Feature */}"),
  home.indexOf("{/* Privacy and Interpretation */}"),
);

describe("homepage hero: understated historical identity", () => {
  it("carries the new headline and omits the descriptive subtitle", () => {
    expect(heroBlock).toContain("Every card");
    expect(heroBlock).toContain("tells a story.");
    expect(heroBlock).toContain('className="block"');
    expect(heroBlock).toContain('className="block text-primary"');
    expect(heroBlock).not.toContain("The art of");
    expect(heroBlock).not.toContain("Discover traditional Lenormand through thoughtful");
    expect(heroBlock).not.toContain("max-w-[54ch]");
  });

  it("offers the two calls to action and the supporting line", () => {
    expect(heroBlock).toContain("Start a reading");
    expect(heroBlock).toContain("Draw today's card");
    expect(heroBlock).toContain("Free to use · Private · No account required");
  });

  it("drops the redundant uppercase brand label above the headline", () => {
    const label = /<p[^>]*className="[^"]*uppercase[^"]*"[^>]*>\s*Lenormand Intelligence\s*<\/p>/;
    expect(heroBlock).not.toMatch(label);
  });

  it("shows no provider logos in the hero: Copy for AI is a secondary feature", () => {
    expect(heroBlock).not.toMatch(/AIProviderMark|AI_PROVIDER_KEYS|ChatGPT|Claude|Gemini/);
  });

  it("keeps the hero free of tracking and marketing language", () => {
    expect(heroBlock).not.toMatch(/trackEvent/);
    expect(heroBlock).not.toMatch(/free forever|sign up|get started now|limited time|act now|unlock|amazing|powerful/i);
  });

  it("uses a prominent serif headline with balanced vertical rhythm", () => {
    const heroTitle = globals.slice(globals.indexOf(".hero-title {"), globals.indexOf("}", globals.indexOf(".hero-title {")));
    expect(heroTitle).toMatch(/font-size/);
    expect(heroTitle).toMatch(/font-weight:\s*500/);
    expect(heroTitle).toMatch(/clamp\(2\.5rem/);
    expect(heroTitle).toMatch(/line-height:\s*1\.04/);
  });

  it("keeps the portrait and the warm palette", () => {
    expect(heroBlock).toContain("heroImage");
    expect(heroBlock).not.toMatch(/rounded-(lg|xl|2xl|3xl) object-cover/);
  });
});

describe("homepage MCP feature: secondary to the reading journey", () => {
  const compactMcp = mcpBlock.replace(/\s+/g, " ");

  it("sits below Choose a spread and above privacy and interpretation", () => {
    const choose = home.indexOf("{/* Choose a Spread */}");
    const mcp = home.indexOf("{/* MCP Feature */}");
    const privacy = home.indexOf("{/* Privacy and Interpretation */}");
    expect(choose).toBeGreaterThan(-1);
    expect(mcp).toBeGreaterThan(choose);
    expect(privacy).toBeGreaterThan(mcp);

    expect(mcpBlock).toContain("LENORMAND FOR AI ASSISTANTS");
    expect(compactMcp).toContain("Your AI.");
    expect(compactMcp).toContain("Our cards.");
    expect(compactMcp).toContain(
      "Bring traditional Lenormand readings directly into your favourite AI assistant. Connect through the open Model Context Protocol and access our native interpretation engine.",
    );
    expect(mcpBlock).toContain("Connect your AI");
    expect(mcpBlock).toContain('href="/mcp"');
    expect(compactMcp).toContain("Free · Traditional · Provider-independent");
    expect(mcpBlock).toContain("MCP_ENDPOINT_URL");
  });

  it("uses a compact layout and the existing design system without provider-specific claims", () => {
    expect(mcpBlock).not.toMatch(
      /ChatGPT|Claude|Cursor|Gemini|AIProviderMark|text-white|bg-(?:amber|green|blue|purple|violet)-/,
    );
    expect(mcpBlock).toContain("font-display");
    expect(mcpBlock).toContain("border-primary/20");
    expect(mcpBlock).toContain("py-8 md:py-10");
    expect(mcpBlock).not.toContain("container-section");
    expect(mcpBlock).not.toContain("lg:text-[2.85rem]");
  });
});

describe("homepage: the privacy boundary and Copy for AI sit below the hero", () => {
  it("does not describe local interpretation inside the hero", () => {
    expect(heroBlock).not.toMatch(/on your device|nothing is sent to a model|Copy for AI/i);
  });

  it("explains the website and MCP privacy boundaries further down the page", () => {
    const below = home
      .slice(home.indexOf("{/* Choose a Spread */}"))
      .replace(/\s+/g, " ");
    expect(below).toMatch(/sent to DeepSeek in one call/i);
    expect(below).toMatch(/English Reading is generated on our server/i);
    expect(below).toMatch(/Copy for AI/i);
    expect(below).toMatch(
      /Account information, profiles and unrelated history are never sent\./i,
    );
    expect(below).toMatch(/MCP readings are different/i);
    expect(below).toMatch(/native deterministic interpretation runs on the server/i);
    expect(below).toMatch(/without any DeepSeek or other paid LLM call/i);
    expect(below).toMatch(/MCP questions and readings are not stored in history or sent to analytics/i);
    expect(below).not.toMatch(/Nothing is sent to a model/i);
  });
});

describe("homepage: provider assets remain safe wherever they are used", () => {
  it("serves every provider mark as a local, non-empty, script-free SVG", () => {
    for (const path of Object.values(AI_PROVIDER_ASSETS)) {
      expect(path).toMatch(/^\/brand\/[a-z]+\.svg$/);
      const file = resolve(root, "public", path.slice(1));
      expect(existsSync(file), path).toBe(true);
      expect(statSync(file).size).toBeGreaterThan(0);
      const svg = readFileSync(file, "utf8");
      expect(svg.trimStart().startsWith("<svg")).toBe(true);
      expect(svg).not.toMatch(/<script|<foreignObject|xlink:href="http|href="http/);
    }
    expect(JSON.stringify(AI_PROVIDER_ASSETS)).not.toMatch(/https?:|google\.com\/s2|favicon|wikimedia/);
  });

  it("claims no partnerships or endorsements", () => {
    expect(home).not.toMatch(/partner|endorse|official partner|sponsored|in partnership/i);
  });
});
