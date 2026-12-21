"use client";

import { useState, useEffect, useRef } from "react";
import { Diamond } from "lucide-react";
import { formatReadingCount } from "@/lib/counter";

interface ReadingCounterProps {
  initialCount?: number;
}

export function ReadingCounter({ 
  initialCount = 0
}: ReadingCounterProps) {
  const [count, setCount] = useState(initialCount);
  // The counter reads from zero and counts up when it comes into view: the number is
  // earned, not asserted.
  const [displayCount, setDisplayCount] = useState(0);
  const [hasCounted, setHasCounted] = useState(false);
  const counterRef = useRef<HTMLDivElement>(null);
  const hasAnimated = useRef(false);

  // Intersection Observer to trigger count-up animation when in view
  useEffect(() => {
    if (!Number.isFinite(count) || count <= 0) {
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

  // Refresh count from API on mount and periodically
  useEffect(() => {
    const fetchCount = async () => {
      try {
        const response = await fetch("/api/readings/count");
        if (response.ok) {
          const data = await response.json();
          if (typeof data?.count === "number" && Number.isFinite(data.count) && data.count >= 0) {
            setCount(data.count);
          }
        }
      } catch {
        // Silently ignore errors
      }
    };

    fetchCount();
    const interval = setInterval(fetchCount, 60000);
    return () => clearInterval(interval);
  }, []);

  const displayFormatted = formatReadingCount(displayCount);

  // No social proof is better than a false one: hide the counter when the count is
  // unavailable or zero instead of showing "0 spreads generated".
  if (count <= 0) return null;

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
