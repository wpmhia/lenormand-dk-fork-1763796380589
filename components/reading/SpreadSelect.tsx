"use client";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { COMPREHENSIVE_SPREADS, Spread } from "@/lib/spreads";

interface SpreadSelectProps {
  value: Spread;
  onChange: (spread: Spread) => void;
  disabled?: boolean;
}

export function SpreadSelect({ value, onChange, disabled }: SpreadSelectProps) {
  return (
    <div className="space-y-2">
      <label className="block text-sm font-medium text-foreground" id="spread-label">Choose your spread</label>
      <Select
        value={value.id}
        onValueChange={(spreadId) => {
          const spread = COMPREHENSIVE_SPREADS.find((s) => s.id === spreadId);
          if (spread) onChange(spread);
        }}
        disabled={disabled}
      >
        <SelectTrigger
          aria-labelledby="spread-label"
          className="h-11 rounded-lg text-card-foreground"
        >
          <SelectValue>{value.label}</SelectValue>
        </SelectTrigger>
        <SelectContent className="max-h-[400px] overflow-y-auto border-border bg-popover text-popover-foreground">
          {COMPREHENSIVE_SPREADS.map((spread) => (
            <SelectItem key={spread.id} value={spread.id} className="py-2.5 text-card-foreground">
              <div className="flex flex-col">
                <span>{spread.label}</span>
                <span className="line-clamp-2 max-w-[280px] text-xs text-muted-foreground">
                  {spread.cards} cards · {spread.description}
                </span>
              </div>
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <p className="text-[11px] leading-relaxed text-muted-foreground">
        {value.cards} card{value.cards !== 1 ? "s" : ""} · {value.description?.split(".")[0]}.
      </p>
    </div>
  );
}

export { COMPREHENSIVE_SPREADS };
export type { Spread };
