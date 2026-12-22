"use client";

import { useState, useEffect, useRef } from "react";
import { Diamond } from "lucide-react";
import { formatReadingCount } from "@/lib/counter";

interface ReadingCounterProps {
  initialCount?: number | null;
}

function validCount(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0;
}

export function ReadingCounter({ initialCount = null }: ReadingCounterProps) {
  const [count, setCount] = useState<number | null>(() =>
    validCount(initialCount) ? initialCount : null,
  );
  // The counter reads from zero and counts up when it comes into view: the number is
  // earned, not asserted.
  const [displayCount, setDisplayCount] = useState(0);
  const [hasCounted, setHasCounted] = useState(false);
  const counterRef = useRef<HTMLDivElement>(null);
  const hasAnimated = useRef(false);

  // Intersection Observer to trigger count-up animation when in view
  useEffect(() => {
    if (count === null || !validCount(count)) {
      setDisplayCount(0);
      return;
    }
    // After the initial count-up, keep the displayed total in sync with periodic API refreshes.
    if (hasAnimated.current) {
      setDisplayCount(count);
      return;
    }
    if (typeof IntersectionObserver === "undefined") {
      hasAnimated.current = true;
      setHasCounted(true);
      setDisplayCount(count);
      return;
    }
    let timer: ReturnType<typeof setInterval> | null = null;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting && !hasAnimated.current) {
          hasAnimated.current = true;
          setHasCounted(true);
          const duration = 2000;
          const steps = 60;
          const stepTime = duration / steps;
          const increment = count / steps;
          let current = 0;

          timer = setInterval(() => {
            current += increment;
            if (current >= count) {
              setDisplayCount(count);
              if (timer) {
                clearInterval(timer);
                timer = null;
              }
            } else {
              setDisplayCount(Math.floor(current));
            }
          }, stepTime);
        }
      },
      { threshold: 0.3 }
    );

    if (counterRef.current) {
      observer.observe(counterRef.current);
    }

    return () => {
      observer.disconnect();
      if (timer) clearInterval(timer);
    };
  }, [count]);

  // Refresh the verified Redis value on mount and periodically. If the API is unavailable we
  // keep only an already verified value; we never invent, zero, or localise the count.
  useEffect(() => {
    const fetchCount = async () => {
      try {
        const response = await fetch("/api/readings/count");
        if (!response.ok) {
          await response.body?.cancel().catch(() => undefined);
          return;
        }
        const data = await response.json();
        if (data?.available !== false && validCount(data?.count)) {
          setCount(data.count);
        }
      } catch {
        // Keep the last verified value, or stay hidden when none was received.
      }
    };

    fetchCount();
    const interval = setInterval(fetchCount, 60000);
    return () => clearInterval(interval);
  }, []);

  const displayFormatted = formatReadingCount(displayCount);

  // No social proof is better than a false one: hide the counter when no authoritative
  // persistent total is available instead of showing a fallback value.
  if (count === null || !validCount(count)) return null;

  return (
    <div
      ref={counterRef}
      className="relative inline-flex items-center gap-1.5 whitespace-nowrap text-sm text-muted-foreground"
    >
      <Diamond className="h-3 w-3 text-primary/70" aria-hidden="true" />

      <div className="flex items-baseline gap-1.5">
        <span className="text-sm tabular-nums tracking-tight text-foreground/75">
          {hasCounted ? displayFormatted : "0"}
        </span>
        <span className="text-sm text-muted-foreground/85">
          spreads read
        </span>
      </div>

    </div>
  );
}
