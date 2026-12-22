import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import React from "react";

delete process.env.UPSTASH_REDIS_REST_URL;
delete process.env.UPSTASH_REDIS_REST_TOKEN;
delete process.env.READING_COUNT_BASELINE;

const {
  getReadingCount,
  markReadingCompleted,
  setReadingCount,
  formatReadingCount,
  CounterUnavailableError,
} = await import("@/lib/counter");
const { ReadingCounter } = await import("@/components/ReadingCounter");

globalThis.React = React;

describe("unconfigured or unavailable persistent counter", () => {
  it("returns no public count instead of the old hardcoded 12.9k fallback", async () => {
    expect(await getReadingCount()).toBeNull();
    expect(formatReadingCount(Number.NaN)).toBe("0");
    expect(formatReadingCount(0)).toBe("0");
  });

  it("refuses to record or initialise a counter when Redis is not configured", async () => {
    await expect(markReadingCompleted("00000000-0000-4000-8000-000000000000")).rejects.toBeInstanceOf(
      CounterUnavailableError,
    );
    await expect(setReadingCount(233995)).rejects.toBeInstanceOf(CounterUnavailableError);
  });

  it("hides the UI when no verified persisted count was provided", () => {
    expect(
      renderToStaticMarkup(React.createElement(ReadingCounter, { initialCount: null })),
    ).toBe("");
    expect(
      renderToStaticMarkup(React.createElement(ReadingCounter, { initialCount: 0 })),
    ).toBe("");
  });

  it("contains no hardcoded public fallback constant", () => {
    expect(getReadingCount.toString()).not.toContain("12900");
    vi.restoreAllMocks();
  });
});
