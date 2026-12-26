import { memo } from "react";
import type { ReactNode } from "react";
import ReactMarkdown from "react-markdown";
import { extractCombinationFromChildren } from "@/lib/reading-combination";

const EVIDENCE_TITLE = "Explore all card combinations and houses";
const EVIDENCE_HEADING = /^###\s+Explore all card combinations and houses\s*$/m;

const markdownComponents = {
  p: ({ children }: { children?: ReactNode }) => <p>{children}</p>,
  h2: ({ children }: { children?: ReactNode }) => <h2>{children}</h2>,
  h3: ({ children }: { children?: ReactNode }) => <h3>{children}</h3>,
  h4: ({ children }: { children?: ReactNode }) => <h4>{children}</h4>,
  strong: ({ children }: { children?: ReactNode }) => <strong>{children}</strong>,
  ul: ({ children }: { children?: ReactNode }) => <ul>{children}</ul>,
  li: ({ children }: { children?: ReactNode }) => {
    const combo = extractCombinationFromChildren(children);
    if (combo) {
      return (
        <li className="reading-combo">
          <strong>{combo.pair}</strong>
          <span>: {combo.meaning}</span>
        </li>
      );
    }
    return <li>{children}</li>;
  },
};

function splitEvidence(markdown: string): { main: string; evidence: string | null } {
  const match = EVIDENCE_HEADING.exec(markdown);
  if (!match || match.index === undefined) return { main: markdown, evidence: null };
  return {
    main: markdown.slice(0, match.index).trim(),
    evidence: markdown.slice(match.index + match[0].length).trim(),
  };
}

export const ReadingMarkdown = memo(function ReadingMarkdown({ children }: { children: string }) {
  const { main, evidence } = splitEvidence(children);
  return (
    <>
      {main ? <ReactMarkdown components={markdownComponents}>{main}</ReactMarkdown> : null}
      {evidence ? (
        <details
          className="group mt-5 border-t border-border/40 pt-4"
          data-testid="reading-evidence"
        >
          <summary className="focus-ring cursor-pointer list-none rounded-sm font-display text-[1.1rem] font-medium leading-snug text-primary/85 transition-colors hover:text-primary">
            {EVIDENCE_TITLE}
          </summary>
          <div className="mt-4">
            <ReactMarkdown components={markdownComponents}>{evidence}</ReactMarkdown>
          </div>
        </details>
      ) : null}
    </>
  );
});

export function parseReadingText(text: string): ReactNode {
  return <ReadingMarkdown>{text}</ReadingMarkdown>;
}
