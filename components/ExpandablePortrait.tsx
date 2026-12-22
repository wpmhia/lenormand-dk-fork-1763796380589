"use client";

import { useCallback, useRef, useState, type MouseEvent, type ReactNode } from "react";
import { CardLightbox, type LightboxPortrait } from "@/components/CardLightbox";
import { cn } from "@/lib/utils";

interface ExpandablePortraitProps {
  portrait: LightboxPortrait | (() => LightboxPortrait);
  children?: ReactNode;
  className?: string;
  ariaLabel?: string;
  dataTestId?: string;
  stopPropagation?: boolean;
}

export function ExpandablePortrait({
  portrait,
  children,
  className,
  ariaLabel,
  dataTestId,
  stopPropagation = true,
}: ExpandablePortraitProps) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);

  const handleOpen = useCallback(
    (event: MouseEvent<HTMLButtonElement>) => {
      if (stopPropagation) event.stopPropagation();
      event.preventDefault();
      setOpen(true);
    },
    [stopPropagation],
  );

  const handleClose = useCallback(() => {
    setOpen(false);
    window.requestAnimationFrame(() => {
      triggerRef.current?.focus();
    });
  }, []);

  const resolved = open
    ? typeof portrait === "function"
      ? portrait()
      : portrait
    : null;

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={handleOpen}
        className={cn(
          "group relative cursor-zoom-in overflow-hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-background",
          className,
        )}
        aria-label={ariaLabel ?? "Enlarge reader portrait"}
        aria-haspopup="dialog"
        aria-expanded={open}
        data-testid={dataTestId}
      >
        {children}
        <span
          className="pointer-events-none absolute inset-0 z-10 bg-gradient-to-t from-background/30 via-transparent to-transparent opacity-0 transition-opacity duration-200 group-hover:opacity-100 group-focus-visible:opacity-100"
          aria-hidden="true"
        />
      </button>
      <CardLightbox
        cards={[]}
        index={null}
        onIndexChange={() => {}}
        onClose={handleClose}
        portrait={resolved}
      />
    </>
  );
}
