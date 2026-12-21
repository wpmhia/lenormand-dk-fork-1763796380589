"use client";

import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { cn } from "@/lib/utils";
import type { ReactNode } from "react";

interface BackLinkProps {
  children?: ReactNode;
  className?: string;
  href?: string;
  onClick?: () => void;
}

export function BackLink({ children = "Back", className, href, onClick }: BackLinkProps) {
  const classes = cn(
    "focus-ring inline-flex min-h-11 items-center gap-1.5 rounded-md text-[11px] font-medium uppercase tracking-[0.16em] text-primary/80 transition-colors hover:text-primary",
    className,
  );
  const content = (
    <>
      <ArrowLeft className="h-3.5 w-3.5 shrink-0 text-primary/70" strokeWidth={1.6} aria-hidden="true" />
      <span>{children}</span>
    </>
  );

  if (href) {
    return (
      <Link href={href} className={classes}>
        {content}
      </Link>
    );
  }

  return (
    <button type="button" onClick={onClick} className={classes}>
      {content}
    </button>
  );
}
