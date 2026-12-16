import * as React from "react";

import { cn } from "@/lib/utils";

export interface InputProps
  extends React.InputHTMLAttributes<HTMLInputElement> {
  enterKeyHint?: "search" | "send" | "go" | "done" | "next" | "previous";
}

const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, type, enterKeyHint, ...props }, ref) => {
    return (
      <input
        type={type}
        enterKeyHint={enterKeyHint}
        className={cn(
          "border-input flex h-11 min-h-11 w-full touch-manipulation rounded-lg border bg-card/55 px-3 py-2.5 text-base text-foreground ring-offset-background transition-[background-color,border-color,box-shadow] placeholder:text-muted-foreground hover:border-selected-border/40 focus-visible:border-selected-border/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/70 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-45 file:border-0 file:bg-transparent file:text-base file:font-medium file:text-foreground",
          className,
        )}
        ref={ref}
        {...props}
      />
    );
  },
);
Input.displayName = "Input";

export { Input };
