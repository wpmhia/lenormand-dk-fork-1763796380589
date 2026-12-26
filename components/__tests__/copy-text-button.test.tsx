import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import React from "react";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { CopyTextButton } from "@/components/CopyTextButton";

globalThis.React = React;

const source = readFileSync(
  resolve(__dirname, "../CopyTextButton.tsx"),
  "utf8",
);

describe("CopyTextButton accessibility and independence", () => {
  it("renders a real button with a custom accessible label and live status", () => {
    const html = renderToStaticMarkup(
      React.createElement(CopyTextButton, {
        value: "https://lenormand.dk/api/mcp",
        label: "Copy endpoint",
        ariaLabel: "Copy MCP endpoint",
      }),
    );
    expect(html).toContain('type="button"');
    expect(html).toContain('aria-label="Copy MCP endpoint"');
    expect(html).toContain("Copy endpoint");
    expect(html).toContain('role="status"');
    expect(html).toContain('aria-live="polite"');
  });

  it("uses the shared clipboard helper and sends nothing to analytics or the network", () => {
    expect(source).toContain("copyTextToClipboard");
    expect(source).not.toMatch(
      /trackEvent|fetch\(|XMLHttpRequest|localStorage|sessionStorage/,
    );
  });

  it("communicates success and failure states accessibly", () => {
    expect(source).toContain("Copied to clipboard.");
    expect(source).toContain("Clipboard blocked. Copy the text manually.");
    expect(source).toContain("Copy failed");
    expect(source).toContain("aria-live");
  });
});
