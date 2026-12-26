import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

interface AnswerSectionProps {
  heading?: string;
  children?: ReactNode;
  testId?: string;
  className?: string;
}

export function AnswerSection({
  heading = "Answer",
  children,
  testId,
  className,
}: AnswerSectionProps) {
  return (
    <section aria-label={heading} className={cn("space-y-1.5 sm:space-y-2.5", className)}>
      <h2 className="font-display text-xl font-medium leading-none text-primary sm:text-2xl">
        {heading}
      </h2>
      <div className="rr-mask reading-copy" data-testid={testId}>
        {children}
      </div>
    </section>
  );
}
