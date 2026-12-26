import { memo } from "react";
import type { ReactNode } from "react";
import ReactMarkdown from "react-markdown";
import { extractCombinationFromChildren } from "@/lib/reading-combination";

export const ReadingMarkdown = memo(function ReadingMarkdown({ children }: { children: string }) {
  return (
    <ReactMarkdown
      components={{
        p: ({ children }) => <p className="mb-3 last:mb-0">{children}</p>,
        h2: ({ children }) => (
          <h2 className="mb-2 mt-5 font-display text-[1.3rem] font-medium leading-snug text-primary first:mt-0">
            {children}
          </h2>
        ),
        h3: ({ children }) => (
          <h3 className="mb-2 mt-6 font-display text-[1.2rem] font-medium leading-snug text-primary/90 first:mt-0">
            {children}
          </h3>
        ),
        h4: ({ children }) => (
          <h4 className="mb-1.5 mt-4 font-display text-[1.03rem] font-medium leading-snug text-primary/75 first:mt-0">
            {children}
          </h4>
        ),
        strong: ({ children }) => <strong className="font-semibold text-foreground">{children}</strong>,
        ul: ({ children }) => <ul className="mb-3 list-none space-y-1.5 pl-0 last:mb-0">{children}</ul>,
        li: ({ children }) => {
          const combo = extractCombinationFromChildren(children);
          if (combo) {
            return (
              <li className="list-none leading-relaxed">
                <strong className="font-semibold text-foreground">{combo.pair}</strong>
                <span>: {combo.meaning}</span>
              </li>
            );
          }
          return (
            <li className="list-disc pl-5 marker:text-primary/60">
              {children}
            </li>
          );
        },
      }}
    >
      {children}
    </ReactMarkdown>
  );
});

export function parseReadingText(text: string): ReactNode {
  return <ReadingMarkdown>{text}</ReadingMarkdown>;
}
