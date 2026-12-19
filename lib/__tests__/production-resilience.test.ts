import { afterEach, describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { NextRequest } from "next/server";
import { middleware } from "@/middleware";
import {
  isChunkLoadError,
  isFailedNextChunkTarget,
  reloadForChunkError,
} from "@/lib/chunk-recovery";

const root = resolve(__dirname, "../..");

function installWindowMock() {
  let replaced: string | null = null;
  let reloaded = 0;
  const storage = new Map<string, string>();
  const mockWindow = {
    location: {
      href: "https://lenormand.dk/read/new",
      replace: (url: string) => {
        replaced = url;
      },
      reload: () => {
        reloaded += 1;
      },
    },
    sessionStorage: {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => {
        storage.set(key, value);
      },
    },
    history: {
      replaceState: () => {},
    },
  };
  Object.defineProperty(globalThis, "window", {
    value: mockWindow,
    configurable: true,
    writable: true,
  });
  return {
    storage,
    get replaced() {
      return replaced;
    },
    get reloaded() {
      return reloaded;
    },
    reset() {
      replaced = null;
      reloaded = 0;
    },
  };
}

afterEach(() => {
  Reflect.deleteProperty(globalThis, "window");
});

describe("production resilience: stale chunk and HTML caching", () => {
  it("marks HTML documents uncached so deployments never leave stale chunk references", async () => {
    const request = new NextRequest("https://lenormand.dk/read/new");
    const response = await middleware(request);
    const cacheControl = response.headers.get("cache-control") ?? "";
    expect(cacheControl).toContain("no-store");
    expect(cacheControl).toContain("no-cache");
    expect(cacheControl).not.toContain("s-maxage=7200");
    expect(response.headers.get("cdn-cache-control")).toBe("no-store");
    expect(response.headers.get("pragma")).toBe("no-cache");
  });

  it("recognises ChunkLoadError variants and failed Next script targets", () => {
    const error = new Error("Loading chunk 5960 failed.");
    error.name = "ChunkLoadError";
    expect(isChunkLoadError(error)).toBe(true);
    expect(isChunkLoadError("Failed to fetch dynamically imported module: https://lenormand.dk/_next/static/chunks/x.js")).toBe(true);
    expect(isChunkLoadError({ reason: { message: "Loading CSS chunk 12 failed" } })).toBe(true);
    expect(isChunkLoadError(new Error("ordinary runtime error"))).toBe(false);
    expect(isFailedNextChunkTarget({ tagName: "SCRIPT", src: "https://lenormand.dk/_next/static/chunks/5960-undefined.js" })).toBe(true);
    expect(isFailedNextChunkTarget({ tagName: "SCRIPT", src: "https://example.com/other.js" })).toBe(false);
  });

  it("reloads once with a cache-busting parameter and prevents reload loops", () => {
    const mock = installWindowMock();
    expect(reloadForChunkError()).toBe(true);
    expect(mock.replaced).toContain("__chunk_reload=");
    expect(mock.storage.size).toBe(1);
    mock.reset();
    expect(reloadForChunkError()).toBe(false);
    expect(mock.replaced).toBeNull();
    expect(reloadForChunkError({ force: true })).toBe(true);
    expect(mock.replaced).toContain("__chunk_reload=");
  });

  it("does not suppress beforeinstallprompt without prompting", () => {
    const source = readFileSync(resolve(root, "hooks/useInstallPrompt.tsx"), "utf8");
    expect(source).toContain('addEventListener("beforeinstallprompt", handler)');
    expect(source).not.toMatch(/e\.preventDefault\(\)|event\.preventDefault\(\)/);
    expect(source).toContain("deferred.prompt()");
  });

  it("wires recovery into the root layout and error boundaries", () => {
    const layout = readFileSync(resolve(root, "app/layout.tsx"), "utf8");
    const boundary = readFileSync(resolve(root, "components/ErrorBoundary.tsx"), "utf8");
    const readError = readFileSync(resolve(root, "app/read/error.tsx"), "utf8");
    expect(layout).toContain("CHUNK_RECOVERY_SCRIPT");
    expect(layout).toContain("<ChunkLoadRecovery />");
    expect(boundary).toContain("reloadForChunkError");
    expect(readError).toContain("reloadForChunkError");
  });
});
