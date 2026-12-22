import type { ReactNode } from "react";
import { ReaderAvatar } from "@/components/ReaderAvatar";
import { cn } from "@/lib/utils";

interface AnswerSectionProps {
  heading?: string;
  children: ReactNode;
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
    <section aria-label={heading} className={cn("reading-answer space-y-1.5 sm:space-y-2.5", className)}>
      <h2 className="font-display text-xl font-medium leading-none text-primary sm:text-2xl">
        {heading}
      </h2>
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-start sm:gap-4">
        <ReaderAvatar className="mt-0.5 hidden sm:inline-flex" />
        <div
          className="rr-mask reading-copy min-w-0 flex-1 text-[1rem] text-foreground sm:text-[1.06rem]"
          data-testid={testId}
        >
          {children}
        </div>
      </div>
    </section>
  );
}
