"use client";

import { useLayoutEffect, useRef } from "react";
import { CardBack } from "@/components/CardBack";

export interface DealOriginRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

interface DealingOverlayProps {
  originRect: DealOriginRect | null;
  cardRefs: React.MutableRefObject<Array<HTMLElement | null>>;
  cardCount: number;
  onComplete: () => void;
}

export function DealingOverlay({
  originRect,
  cardRefs,
  cardCount,
  onComplete,
}: DealingOverlayProps) {
  const cardElementsRef = useRef<Array<HTMLDivElement | null>>([]);

  useLayoutEffect(() => {
    const reducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (reducedMotion || !originRect || cardCount <= 0) {
      onComplete();
      return;
    }

    let cancelled = false;
    let frameId = 0;
    let fallbackTimer = 0;
    let finished = 0;
    let completed = false;
    const animations: Animation[] = [];

    const finish = () => {
      if (completed || cancelled) return;
      completed = true;
      onComplete();
    };

    const startAnimation = (targets: Array<DOMRect | null>) => {
      const duration = cardCount >= 20 ? 260 : 340;
      const stagger = cardCount <= 1 ? 0 : Math.min(48, 280 / Math.max(1, cardCount - 1));

      targets.forEach((target, index) => {
        const element = cardElementsRef.current[index];
        if (!element || !target || target.width <= 0 || target.height <= 0) {
          finished += 1;
          if (element) element.style.visibility = "hidden";
          return;
        }

        element.style.width = `${target.width}px`;
        element.style.height = `${target.height}px`;
        element.style.left = `${target.left}px`;
        element.style.top = `${target.top}px`;

        const startX = originRect.left + originRect.width / 2 - (target.left + target.width / 2);
        const startY = originRect.top + originRect.height / 2 - (target.top + target.height / 2);
        const startScale = Math.max(0.55, Math.min(1.5, originRect.width / target.width));
        const startRotation = index % 2 === 0 ? -2.2 : 2.2;

        const animation = element.animate(
          [
            {
              transform: `translate(${startX}px, ${startY}px) scale(${startScale}) rotate(${startRotation}deg)`,
              opacity: 0,
            },
            { opacity: 1, offset: 0.16 },
            { transform: "translate(0px, 0px) scale(1) rotate(0deg)", opacity: 1 },
          ],
          {
            duration,
            delay: index * stagger,
            easing: "cubic-bezier(0.22, 0.61, 0.36, 1)",
            fill: "both",
          },
        );
        animations.push(animation);
        const markFinished = () => {
          finished += 1;
          if (finished >= cardCount) finish();
        };
        animation.onfinish = markFinished;
        animation.oncancel = markFinished;
      });

      if (finished >= cardCount) finish();
      fallbackTimer = window.setTimeout(
        finish,
        duration + stagger * Math.max(0, cardCount - 1) + 140,
      );
    };

    // The viewer is dynamically imported and its card slots attach their refs after the
    // first results paint. Wait a few frames for those authoritative target positions.
    const measureTargets = (attempt: number) => {
      if (cancelled) return;
      const targets = Array.from({ length: cardCount }, (_, index) =>
        cardRefs.current[index]?.getBoundingClientRect() ?? null,
      );
      const ready = targets.every(
        (target) => target && target.width > 0 && target.height > 0,
      );
      if (!ready && attempt < 40) {
        frameId = window.requestAnimationFrame(() => measureTargets(attempt + 1));
        return;
      }
      if (targets.every((target) => !target || target.width <= 0 || target.height <= 0)) {
        finish();
        return;
      }
      startAnimation(targets);
    };

    frameId = window.requestAnimationFrame(() => measureTargets(0));

    return () => {
      cancelled = true;
      window.cancelAnimationFrame(frameId);
      window.clearTimeout(fallbackTimer);
      animations.forEach((animation) => animation.cancel());
    };
  }, [originRect, cardRefs, cardCount, onComplete]);

  return (
    <div
      className="pointer-events-none fixed inset-0 z-[60] overflow-hidden"
      aria-hidden="true"
      data-testid="dealing-overlay"
    >
      {Array.from({ length: cardCount }).map((_, index) => (
        <div
          key={index}
          ref={(element) => {
            cardElementsRef.current[index] = element;
          }}
          className="absolute opacity-0 will-change-transform"
          data-testid="dealing-card"
          style={{ opacity: 0 }}
        >
          <CardBack className="h-full w-full rounded-lg shadow-elevation-3" decorative />
        </div>
      ))}
    </div>
  );
}
