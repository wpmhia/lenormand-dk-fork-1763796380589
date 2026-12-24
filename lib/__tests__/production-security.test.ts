import { afterEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { NextRequest } from "next/server";
import { createSafeJsonLd } from "@/lib/sanitize";
import { middleware } from "@/middleware";

const root = resolve(__dirname, "../..");
const read = (rel: string) => readFileSync(resolve(root, rel), "utf8");

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe("production headers and CSP", () => {
  it("restores self-hosted Umami analytics and session recording without weakening CSP", async () => {
    const layout = read("app/layout.tsx");
    expect(layout).toContain("https://gstat.up.railway.app/script.js");
    expect(layout).toContain("https://gstat.up.railway.app/recorder.js");
    expect(layout).toContain('data-website-id="725954cf-c348-4e03-9516-bf3afd9dbaef"');
    expect(layout.match(/https:\/\/gstat\.up\.railway\.app\/script\.js/g) ?? []).toHaveLength(1);
    expect(layout.match(/https:\/\/gstat\.up\.railway\.app\/recorder\.js/g) ?? []).toHaveLength(1);
    expect(layout).toContain('data-exclude-search="true"');
    expect(layout).toContain('data-exclude-hash="true"');
    expect(layout).toContain('data-before-send="__umamiBeforeSend"');
    expect(layout).toContain("UMAMI_PRIVACY_BOOTSTRAP");

    vi.stubEnv("NODE_ENV", "production");
    vi.resetModules();
    const configModule = await import("../../next.config.js");
    const config = configModule.default ?? configModule;
    const headers = await config.headers();
    const all = headers.flatMap((entry: { headers: { key: string; value: string }[] }) => entry.headers);
    const csp = all.find((header: { key: string }) => header.key === "Content-Security-Policy")?.value ?? "";
    const directives = Object.fromEntries(
      csp.split(";").map((part: string) => part.trim().split(/\s+/)).filter((parts: string[]) => parts[0]).map((parts: string[]) => [parts[0], parts.slice(1)]),
    ) as Record<string, string[]>;
    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("base-uri 'self'");
    expect(csp).toContain("form-action 'self'");
    expect(directives["script-src"]).toContain("https://gstat.up.railway.app");
    expect(directives["connect-src"]).toContain("https://gstat.up.railway.app");
    expect(csp).not.toContain("unsafe-eval");
    expect(all.map((header: { key: string }) => header.key)).toEqual(
      expect.arrayContaining(["X-Content-Type-Options", "Referrer-Policy", "Permissions-Policy", "Cross-Origin-Opener-Policy"]),
    );
  });

  it("keeps analytics regression protection: masking rules, self-hosted privacy notice and exclusion of shared payloads", () => {
    const bootstrap = read("lib/analytics.ts");
    expect(bootstrap).toContain("__umamiBeforeSend");
    expect(bootstrap).toContain("/read/shared");
    expect(bootstrap).toContain("url.search = \"\"");
    expect(bootstrap).toContain("url.hash = \"\"");
    expect(bootstrap).toContain("/api/websites/");
    for (const file of [
      "components/reading/ReadingSetup.tsx",
      "components/NativeReadingDisplay.tsx",
      "app/read/new/page.tsx",
      "app/read/shared/[encoded]/SharedReadingClient.tsx",
      "app/history/page.tsx",
      "components/ClassicAnalysisPanel.tsx",
      "components/DailyCardModal.tsx",
      "components/CopyForAIButton.tsx",
      "components/ReadingViewer.tsx",
    ]) {
      expect(read(file), file).toMatch(/rr-mask|rr-block/);
    }
    const privacy = read("app/privacy/page.tsx");
    expect(privacy).toMatch(/self-hosted Umami/i);
    expect(privacy).toMatch(/gstat\.up\.railway\.app/);
    expect(privacy).toMatch(/session recording/i);
    expect(privacy).toMatch(/mask(?:s)? all form\s+inputs/i);
    expect(privacy).toMatch(/shared-reading payload/i);
    expect(privacy).not.toMatch(/No third-party analytics/i);
  });

  it("keeps static asset caching separate from private HTML documents", async () => {
    const document = await middleware(new NextRequest("https://lenormand.dk/read/new"));
    expect(document.headers.get("cache-control")).toContain("no-store");
    expect(document.headers.get("set-cookie")).toContain("reading_session=");
    expect(document.headers.get("set-cookie")).toContain("HttpOnly");
    expect(document.headers.get("cross-origin-opener-policy")).toBe("same-origin");

    const image = await middleware(new NextRequest("https://lenormand.dk/images/hero-image.jpg"));
    expect(image.headers.get("cache-control")).toBeNull();

    const api = await middleware(new NextRequest("https://lenormand.dk/api/health"));
    expect(api.headers.get("cache-control")).toBeNull();

    const shared = await middleware(new NextRequest("https://lenormand.dk/read/shared/abc.def"));
    expect(shared.headers.get("cache-control")).toContain("no-store");
  });
});

describe("privacy, indexing and input hardening", () => {
  it("keeps private routes out of search indexing", () => {
    const historyLayout = read("app/history/layout.tsx");
    expect(historyLayout).toContain("index: false");
    expect(historyLayout).toContain("follow: false");
    const sharedLayout = read("app/read/shared/[encoded]/layout.tsx");
    expect(sharedLayout).toContain("index: false");
    expect(sharedLayout).toContain("follow: false");
    const robots = read("app/robots.ts");
    expect(robots).toContain('"/history"');
    expect(robots).toContain('"/read/shared/"');
  });

  it("describes the single DeepSeek interpretation request and essential cookies accurately", () => {
    const privacy = read("app/privacy/page.tsx");
    expect(privacy).toMatch(/DeepSeek/);
    expect(privacy).toMatch(/drawn card names/i);
    expect(privacy).toMatch(/to DeepSeek in one\s+request/i);
    expect(privacy).toMatch(/deterministic English Reading/i);
    expect(privacy).not.toMatch(/does not receive your drawn cards/i);
    expect(privacy).toMatch(/reading_session/);
    expect(privacy).not.toMatch(/Your question and cards are not sent to any AI service/i);
    expect(privacy).not.toMatch(/does NOT use cookies/i);
    expect(privacy).not.toMatch(/We do not use cookies/i);
    expect(privacy).toMatch(/privacy@lenormand\.dk/);

    const terms = read("app/terms/page.tsx");
    expect(terms).not.toMatch(/Non-Commercial Use Only/i);
    expect(terms).toMatch(/paid plans/i);
    expect(terms).toMatch(/explicit\s+consent/i);
    expect(terms).toMatch(/not factual verification|symbolic/i);
  });

  it("escapes JSON-LD script breakouts and line separators", () => {
    const encoded = createSafeJsonLd({ text: "</script><script>alert(1)</script>&\u2028" });
    expect(encoded).not.toContain("</script>");
    expect(encoded).not.toContain("<script>");
    expect(encoded).toContain("\\u003c/script\\u003e");
    expect(encoded).toContain("\\u0026");
    expect(encoded).toContain("\\u2028");
  });

  it("protects history and admin count endpoints", async () => {
    const historyRoute = await import("@/app/api/readings/history/route");
    const unauthorized = await historyRoute.GET(
      new Request("https://lenormand.dk/api/readings/history", {
        headers: { "x-forwarded-for": "203.0.113.10" },
      }),
    );
    expect(unauthorized.status).toBe(401);
    expect((await unauthorized.json()).error).toBe("Session cookie required");
    expect(read("app/api/readings/history/route.ts")).toContain("history-read");
    expect(read("app/api/readings/history/route.ts")).toContain("history-write");

    vi.stubEnv("ADMIN_API_TOKEN", "test-admin-token");
    vi.resetModules();
    const countRoute = await import("@/app/api/readings/count/set/route");
    const denied = await countRoute.POST(
      new Request("https://lenormand.dk/api/readings/count/set", {
        method: "POST",
        headers: { "x-forwarded-for": "203.0.113.11" },
        body: JSON.stringify({ count: 10 }),
      }),
    );
    expect(denied.status).toBe(401);

    const invalid = await countRoute.POST(
      new Request("https://lenormand.dk/api/readings/count/set", {
        method: "POST",
        headers: {
          authorization: "Bearer test-admin-token",
          "content-type": "application/json",
          "x-forwarded-for": "203.0.113.12",
        },
        body: JSON.stringify({ count: -5 }),
      }),
    );
    expect(invalid.status).toBe(400);
  });
});
