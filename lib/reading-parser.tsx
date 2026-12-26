import { memo } from "react";
import type { ReactNode } from "react";
import ReactMarkdown from "react-markdown";
import { extractCombinationFromChildren } from "@/lib/reading-combination";

const EVIDENCE_TITLE = "Explore all card combinations and houses";
const EVIDENCE_HEADING = /^###\s+Explore all card combinations and houses\s*$/m;

const markdownComponents = {
  p: ({ children }: { children?: ReactNode }) => <p className="mb-3 last:mb-0">{children}</p>,
  h2: ({ children }: { children?: ReactNode }) => (
    <h2 className="mb-2 mt-5 font-display text-[1.3rem] font-medium leading-snug text-primary first:mt-0">
      {children}
    </h2>
  ),
  h3: ({ children }: { children?: ReactNode }) => (
    <h3 className="mb-2 mt-6 font-display text-[1.2rem] font-medium leading-snug text-primary/90 first:mt-0">
      {children}
    </h3>
  ),
  h4: ({ children }: { children?: ReactNode }) => (
    <h4 className="mb-1.5 mt-4 font-display text-[1.03rem] font-medium leading-snug text-primary/75 first:mt-0">
      {children}
    </h4>
  ),
  strong: ({ children }: { children?: ReactNode }) => (
    <strong className="font-semibold text-foreground">{children}</strong>
  ),
  ul: ({ children }: { children?: ReactNode }) => (
    <ul className="mb-3 list-none space-y-1.5 pl-0 last:mb-0">{children}</ul>
  ),
  li: ({ children }: { children?: ReactNode }) => {
    const combo = extractCombinationFromChildren(children);
    if (combo) {
      return (
        <li className="list-none leading-relaxed">
          <strong className="font-semibold text-foreground">{combo.pair}</strong>
          <span>: {combo.meaning}</span>
        </li>
      );
    }
    return <li className="list-disc pl-5 marker:text-primary/60">{children}</li>;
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
