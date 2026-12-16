"use client";

import { Laptop, Heart, Check } from "lucide-react";

interface MethodToggleProps {
  value: "virtual" | "physical" | null;
  onChange: (method: "virtual" | "physical") => void;
  disabled?: boolean;
}

export function MethodToggle({ value, onChange, disabled }: MethodToggleProps) {
  const options = [
    { id: "virtual" as const, label: "Virtual deck", Icon: Laptop },
    { id: "physical" as const, label: "My own cards", Icon: Heart },
  ];

  return (
    <div className="space-y-2">
      <div className="text-sm font-medium text-foreground" id="method-label">How do you want to draw?</div>
      <div
        role="radiogroup"
        aria-labelledby="method-label"
        className="segmented grid-cols-2"
      >
        {options.map(({ id, label, Icon }) => {
          const selected = value === id;
          return (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={selected}
              data-selected={selected ? "true" : "false"}
              onClick={() => onChange(id)}
              disabled={disabled}
              className="segmented-item focus-ring px-2.5"
            >
              {selected ? (
                <span className="flex h-5 w-5 items-center justify-center rounded-full bg-primary text-primary-foreground" aria-hidden="true">
                  <Check className="h-3 w-3" strokeWidth={3} />
                </span>
              ) : (
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              {label}
            </button>
          );
        })}
      </div>
      <p className="text-[11px] leading-relaxed text-muted-foreground">
        Both methods keep the draw private on this device.
      </p>
    </div>
  );
}
