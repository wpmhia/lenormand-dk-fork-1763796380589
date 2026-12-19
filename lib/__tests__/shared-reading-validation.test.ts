import { afterEach, describe, expect, it, vi } from "vitest";
import { createHmac } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { decodeReadingFromUrl } from "@/lib/data";

const root = resolve(__dirname, "../..");

function mockFetch(payload: unknown, init: { ok?: boolean; throws?: boolean } = {}) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => {
      if (init.throws) throw new Error("network down");
      return new Response(JSON.stringify(payload), {
        status: init.ok === false ? 403 : 200,
        headers: { "Content-Type": "application/json" },
      });
    }),
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("shared reading payload validation", () => {
  const validPayload = {
    t: "Shared title",
    q: "Will this move forward?",
    l: 3,
    c: [
      { i: 3, p: 2 },
      { i: 1, p: 0 },
      { i: 2, p: 1 },
    ],
  };

  it("normalizes a valid signed payload and orders cards by position", async () => {
    mockFetch(validPayload);
    await expect(decodeReadingFromUrl("encoded")).resolves.toEqual({
      title: "Shared title",
      question: "Will this move forward?",
      layoutType: 3,
      cards: [
        { id: 1, position: 0 },
        { id: 2, position: 1 },
        { id: 3, position: 2 },
      ],
    });
  });

  it.each([
    ["not an object", null],
    ["array payload", []],
    ["unsupported layout", { ...validPayload, l: 7 }],
    ["string layout", { ...validPayload, l: "3" }],
    ["wrong card count", { ...validPayload, c: validPayload.c.slice(0, 2) }],
    ["cards missing", { ...validPayload, c: undefined }],
    [
      "duplicate card id",
      { ...validPayload, c: [{ i: 1, p: 0 }, { i: 1, p: 1 }, { i: 2, p: 2 }] },
    ],
    [
      "duplicate position",
      { ...validPayload, c: [{ i: 1, p: 0 }, { i: 2, p: 0 }, { i: 3, p: 2 }] },
    ],
    ["out-of-range id", { ...validPayload, c: [{ i: 0, p: 0 }, { i: 2, p: 1 }, { i: 3, p: 2 }] }],
    ["id above deck size", { ...validPayload, c: [{ i: 37, p: 0 }, { i: 2, p: 1 }, { i: 3, p: 2 }] }],
    ["non-integer id", { ...validPayload, c: [{ i: 1.5, p: 0 }, { i: 2, p: 1 }, { i: 3, p: 2 }] }],
    ["negative position", { ...validPayload, c: [{ i: 1, p: -1 }, { i: 2, p: 1 }, { i: 3, p: 2 }] }],
    ["position beyond spread", { ...validPayload, c: [{ i: 1, p: 0 }, { i: 2, p: 1 }, { i: 3, p: 3 }] }],
    ["non-integer position", { ...validPayload, c: [{ i: 1, p: 0.5 }, { i: 2, p: 1 }, { i: 3, p: 2 }] }],
    ["malformed card entry", { ...validPayload, c: [null, { i: 2, p: 1 }, { i: 3, p: 2 }] }],
  ])("rejects malformed shared reading payload: %s", async (_name, payload) => {
    mockFetch(payload);
    await expect(decodeReadingFromUrl("encoded")).resolves.toBeNull();
  });

  it("returns null when the share endpoint fails or the network is unavailable", async () => {
    mockFetch(validPayload, { ok: false });
    await expect(decodeReadingFromUrl("encoded")).resolves.toBeNull();

    mockFetch(null, { throws: true });
    await expect(decodeReadingFromUrl("encoded")).resolves.toBeNull();
  });

  it("the shared page rejects unsupported layouts and reports clipboard failure", () => {
    const source = readFileSync(resolve(root, "app/read/shared/[encoded]/SharedReadingClient.tsx"), "utf8");
    expect(source).toContain("!getSpreadIdFromLayoutType(decodedData.layoutType)");
    expect(source).toContain("copyTextToClipboard(window.location.href)");
    expect(source).toContain('throw new Error("Clipboard unavailable")');
  });
});

describe("share route HMAC envelope validation", () => {
  const secret = "regression-test-secret";
  const payload = {
    t: "Title",
    q: "Question",
    l: 3,
    c: [
      { i: 1, p: 0 },
      { i: 2, p: 1 },
      { i: 3, p: 2 },
    ],
  };

  function encodePayload(value: unknown): string {
    const base64 = Buffer.from(JSON.stringify(value), "utf-8").toString("base64url");
    const hmac = createHmac("sha256", secret).update(base64).digest("hex");
    return `${base64}.${hmac}`;
  }

  async function loadRoute() {
    process.env.READING_HMAC_SECRET = secret;
    vi.resetModules();
    return import("@/app/api/readings/share/route");
  }

  it("round-trips a valid payload through POST and GET", async () => {
    const route = await loadRoute();
    const post = await route.POST(
      new Request("https://lenormand.dk/api/readings/share", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": "share-post-test" },
        body: JSON.stringify(payload),
      }),
    );
    expect(post.status).toBe(200);
    const { encoded } = (await post.json()) as { encoded: string };
    expect(encoded.split(".")).toHaveLength(2);

    const get = await route.GET(
      new Request(`https://lenormand.dk/api/readings/share?encoded=${encodeURIComponent(encoded)}`),
    );
    expect(get.status).toBe(200);
    expect(await get.json()).toEqual(payload);
  });

  it("rejects extra segments, malformed signatures and tampered payloads", async () => {
    const route = await loadRoute();
    const valid = encodePayload(payload);

    const extra = await route.GET(
      new Request(`https://lenormand.dk/api/readings/share?encoded=${encodeURIComponent(`${valid}.extra`)}`),
    );
    expect(extra.status).toBe(400);

    const malformed = await route.GET(
      new Request(`https://lenormand.dk/api/readings/share?encoded=${encodeURIComponent("abc.not-a-hex-signature")}`),
    );
    expect(malformed.status).toBe(400);

    const wrongSignature = `${Buffer.from(JSON.stringify(payload)).toString("base64url")}.${"0".repeat(64)}`;
    const tampered = await route.GET(
      new Request(`https://lenormand.dk/api/readings/share?encoded=${encodeURIComponent(wrongSignature)}`),
    );
    expect(tampered.status).toBe(403);

    const missing = await route.GET(new Request("https://lenormand.dk/api/readings/share"));
    expect(missing.status).toBe(400);
  });
});
