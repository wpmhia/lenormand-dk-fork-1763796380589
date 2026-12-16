import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import React from "react";
import { TooltipProvider } from "@/components/ui/tooltip";

globalThis.React = React;
vi.mock("@/lib/analytics", () => ({ trackEvent: vi.fn() }));

import { ReadingActions } from "@/components/reading/ReadingActions";

const drawn = [27, 24, 33].map((id, position) => ({ id, position }));

describe("reading actions: Copy, Copy for AI and Download PDF share one reading", () => {
  it("renders the three standardized actions in one place", () => {
    const html = renderToStaticMarkup(
      React.createElement(
        TooltipProvider,
        null,
        React.createElement(ReadingActions, {
          spreadId: "sentence-3",
          question: "Private question text",
          drawn,
          reading: { answer: "Current answer text.", reading: "Current reading text." },
        }),
      ),
    );
    expect(html).toContain("Copy");
    expect(html).toContain("Copy for AI");
    expect(html).toContain("Download PDF");
    expect(html).toContain("data-testid=\"reading-actions\"");
    expect(html).not.toContain("Private question text");
    expect(html.indexOf("Copy")).toBeLessThan(html.indexOf("Download PDF"));
  });
});
