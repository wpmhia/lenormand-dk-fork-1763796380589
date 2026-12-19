import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { NextRequest } from "next/server";
import { sanitizeRedirectDestination } from "@/lib/redirect-safety";
import { GET, POST } from "@/app/api/redirect/route";

const root = resolve(__dirname, "../..");

describe("redirect destination normalization", () => {
  it("accepts internal paths and reduces absolute http(s) URLs to internal paths", () => {
    expect(sanitizeRedirectDestination("/read/new?x=1#top")).toEqual({
      ok: true,
      path: "/read/new?x=1#top",
    });
    expect(sanitizeRedirectDestination("https://lenormand.dk/cards?filter=love#grid")).toEqual({
      ok: true,
      path: "/cards?filter=love#grid",
    });
    expect(sanitizeRedirectDestination("https://evil.example/phish")).toEqual({
      ok: true,
      path: "/phish",
    });
  });

  it.each([
    "javascript:alert(1)",
    "JaVaScRiPt:alert(1)",
    "data:text/html,<script>alert(1)</script>",
    "vbscript:msgbox(1)",
    "file:///etc/passwd",
  ])("rejects non-web protocol %s", (value) => {
    expect(sanitizeRedirectDestination(value)).toEqual({ ok: false, reason: "invalid-protocol" });
  });

  it.each([
    "//evil.example/path",
    "/\\evil.example/path",
    "/safe\\evil",
    "/read/new\nSet-Cookie: x=1",
    "read/new",
    "",
    "  //evil.example",
  ])("rejects protocol-relative, backslash, control-character or bare relative input %j", (value) => {
    expect(sanitizeRedirectDestination(value)).toEqual({ ok: false, reason: "invalid-format" });
  });

  it("rejects credentials, non-strings and mixed-case schemes", () => {
    expect(sanitizeRedirectDestination("https://user:pass@example.com/path")).toEqual({
      ok: false,
      reason: "credentials",
    });
    expect(sanitizeRedirectDestination(42)).toEqual({ ok: false, reason: "invalid-format" });
    expect(sanitizeRedirectDestination(null)).toEqual({ ok: false, reason: "invalid-format" });
  });

  it("the redirect client uses the sanitizer and never passes raw destinations to new URL()", () => {
    const source = readFileSync(resolve(root, "app/redirect/redirect-client.tsx"), "utf8");
    expect(source).toContain("sanitizeRedirectDestination");
    expect(source).not.toContain("new URL(dest)");
  });
});

describe("redirect API route enforces the same normalized destinations", () => {
  const request = (payload: unknown) =>
    new NextRequest("https://lenormand.dk/api/redirect", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

  it("serves mapped codes and rejects unknown or missing codes", async () => {
    const ok = await GET(new NextRequest("https://lenormand.dk/api/redirect?code=learning"));
    expect(ok.status).toBe(404);

    const learn = await GET(new NextRequest("https://lenormand.dk/api/redirect?code=learn"));
    expect(learn.status).toBe(200);
    expect(await learn.json()).toEqual({ url: "/learn" });

    const missing = await GET(new NextRequest("https://lenormand.dk/api/redirect"));
    expect(missing.status).toBe(400);
  });

  it("keeps valid relative paths and strips external absolute URLs down to local paths", async () => {
    const relative = await POST(request({ url: "/read/new?spread=sentence-3" }));
    expect(relative.status).toBe(200);
    expect(await relative.json()).toEqual({ url: "/read/new?spread=sentence-3", permanent: false });

    const external = await POST(request({ url: "https://evil.example/steal?x=1#y" }));
    expect(external.status).toBe(200);
    const body = await external.json();
    expect(body.url).toBe("/steal?x=1#y");
    expect(JSON.stringify(body)).not.toContain("evil.example");
  });

  it("rejects dangerous protocols, backslash tricks and credential-bearing URLs", async () => {
    const script = await POST(request({ url: "javascript:alert(1)" }));
    expect(script.status).toBe(400);
    expect((await script.json()).error).toBe("Invalid URL protocol");

    const backslash = await POST(request({ url: "/\\evil.example" }));
    expect(backslash.status).toBe(400);

    const protocolRelative = await POST(request({ url: "//evil.example" }));
    expect(protocolRelative.status).toBe(400);

    const credentials = await POST(request({ url: "https://user:pass@example.com/path" }));
    expect(credentials.status).toBe(400);
    expect((await credentials.json()).error).toBe("URL cannot contain credentials");
  });
});
