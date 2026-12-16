"use client";

import { Laptop, Heart } from "lucide-react";

interface MethodToggleProps {
  value: "virtual" | "physical" | null;
  onChange: (method: "virtual" | "physical") => void;
  disabled?: boolean;
}

export function MethodToggle({ value, onChange, disabled }: MethodToggleProps) {
  return (
    <div className="space-y-2">
      <div className="text-sm font-medium text-foreground">How do you want to draw?</div>
      <div
        role="radiogroup"
        aria-label="Card drawing method"
        className="grid grid-cols-2 gap-1 rounded-lg border border-border/80 bg-muted/40 p-1"
      >
        <button
          type="button"
          role="radio"
          aria-checked={value === "virtual"}
          onClick={() => onChange("virtual")}
          disabled={disabled}
          className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-md px-2.5 text-xs font-medium transition-colors ${
            value === "virtual"
              ? "bg-card text-foreground shadow-elevation-1"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          <Laptop className="h-3.5 w-3.5" aria-hidden="true" />
          Virtual deck
        </button>
        <button
          type="button"
          role="radio"
          aria-checked={value === "physical"}
          onClick={() => onChange("physical")}
          disabled={disabled}
          className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-md px-2.5 text-xs font-medium transition-colors ${
            value === "physical"
              ? "bg-card text-foreground shadow-elevation-1"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          <Heart className="h-3.5 w-3.5" aria-hidden="true" />
          My own cards
        </button>
      </div>
      <p className="text-[11px] leading-relaxed text-muted-foreground">
        Both methods keep the draw private on this device.
      </p>
    </div>
  );
}
