import { describe, expect, it } from "vitest";
import { readFileSync, existsSync, statSync } from "node:fs";
import { resolve } from "node:path";
import { AI_PROVIDER_ASSETS } from "@/components/AIProviderMark";

const root = resolve(__dirname, "..", "..");
const home = readFileSync(resolve(root, "app/HomeClient.tsx"), "utf8");
const globals = readFileSync(resolve(root, "app/globals.css"), "utf8");
const heroBlock = home.slice(home.indexOf("{/* Hero Section */}"), home.indexOf("{/* Choose a Spread */}"));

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

describe("homepage: the technical note about local interpretation sits below the hero", () => {
  it("does not describe local interpretation inside the hero", () => {
    expect(heroBlock).not.toMatch(/on your device|nothing is sent to a model|Copy for AI/i);
  });

  it("explains the true privacy boundary and Copy for AI further down the page", () => {
    const below = home.slice(home.indexOf("{/* Choose a Spread */}"));
    expect(below).toMatch(/interpreted on your own device/i);
    expect(below).toMatch(/Copy for AI/i);
    expect(below).toMatch(/question-understanding\s+service/i);
    expect(below).toMatch(/cards, positions\s+and readings are never sent/i);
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
