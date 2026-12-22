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
    <section aria-label={heading} className={cn("reading-answer space-y-2.5", className)}>
      <h2 className="font-display text-2xl font-medium leading-none text-primary">
        {heading}
      </h2>
      <div className="flex flex-col gap-2.5 min-[380px]:flex-row min-[380px]:items-start min-[380px]:gap-3 sm:gap-4">
        <ReaderAvatar className="mt-0.5" />
        <div
          className="rr-mask reading-copy min-w-0 flex-1 text-[1.06rem] text-foreground"
          data-testid={testId}
        >
          {children}
        </div>
      </div>
    </section>
  );
}
