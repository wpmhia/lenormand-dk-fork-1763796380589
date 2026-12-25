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

    expect(mcpBlock).toContain("MODEL CONTEXT PROTOCOL");
    expect(compactMcp).toContain("Your AI.");
    expect(compactMcp).toContain("Our cards.");
    expect(compactMcp).toContain(
      "Traditional Lenormand readings in your favourite AI assistant.",
    );
    expect(mcpBlock).toContain("Connect your AI");
    expect(mcpBlock).toContain('href="/mcp"');
    expect(compactMcp).toContain("Free · No account required");
  });

  it("is a compact single-column feature with technical details removed", () => {
    expect(mcpBlock).not.toMatch(
      /ChatGPT|Claude|Cursor|Gemini|AIProviderMark|text-white|bg-(?:amber|green|blue|purple|violet)-/,
    );
    expect(mcpBlock).toContain("font-display");
    expect(mcpBlock).toContain("container py-7 md:py-9");
    expect(mcpBlock).not.toContain("container-section");
    expect(mcpBlock).not.toContain("md:grid-cols");
    expect(mcpBlock).not.toContain("md:col-span");
    expect(mcpBlock).not.toContain("rounded-xl");
    expect(mcpBlock).not.toContain("MCP_ENDPOINT_URL");
    expect(mcpBlock).not.toMatch(
      /Streamable HTTP|Native deterministic|MCP endpoint|Provider-independent|LENORMAND FOR AI ASSISTANTS|Bring traditional Lenormand/i,
    );
  });
});

describe("homepage: concise privacy and interpretation section", () => {
  it("does not describe processing inside the hero", () => {
    expect(heroBlock).not.toMatch(
      /on your device|nothing is sent to a model|Copy for AI/i,
    );
  });

  it("replaces the long technical explanation with one concise statement and two links", () => {
    const privacyBlock = home
      .slice(
        home.indexOf("{/* Privacy and Interpretation */}"),
        home.indexOf("{/* Learn Section */}"),
      )
      .replace(/\s+/g, " ");
    expect(privacyBlock).toContain(
      "Traditional card meanings. Intelligent interpretations. Privacy-conscious by design.",
    );
    expect(privacyBlock).toContain('href="/how-readings-work"');
    expect(privacyBlock).toContain('href="/privacy"');
    expect(privacyBlock).toContain("How readings work");
    expect(privacyBlock).toContain("Privacy");
    expect(privacyBlock).not.toMatch(
      /DeepSeek|Copy for AI|MCP readings|sent to|server|browser/i,
    );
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
