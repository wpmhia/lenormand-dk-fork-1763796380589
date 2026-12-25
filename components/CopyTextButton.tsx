"use client";

import { useEffect, useRef, useState } from "react";
import { AlertCircle, Check, Copy } from "lucide-react";
import { Button, type ButtonProps } from "@/components/ui/button";
import { copyTextToClipboard } from "@/lib/clipboard";
import { cn } from "@/lib/utils";

interface CopyTextButtonProps {
  value: string;
  label: string;
  copiedLabel?: string;
  ariaLabel?: string;
  copiedMessage?: string;
  failedMessage?: string;
  variant?: ButtonProps["variant"];
  size?: ButtonProps["size"];
  className?: string;
}

export function CopyTextButton({
  value,
  label,
  copiedLabel = "Copied",
  ariaLabel,
  copiedMessage = "Copied to clipboard.",
  failedMessage = "Clipboard blocked. Copy the text manually.",
  variant = "outline",
  size = "sm",
  className,
}: CopyTextButtonProps) {
  const [status, setStatus] = useState<"idle" | "copied" | "failed">("idle");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  const handleCopy = async () => {
    const ok = await copyTextToClipboard(value);
    setStatus(ok ? "copied" : "failed");
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setStatus("idle"), 2400);
  };

  return (
    <div className={cn("flex flex-wrap items-center gap-2", className)}>
      <Button
        type="button"
        variant={variant}
        size={size}
        onClick={handleCopy}
        aria-label={ariaLabel ?? label}
      >
        {status === "copied" ? (
          <Check className="mr-2 h-4 w-4 text-primary" aria-hidden="true" />
        ) : status === "failed" ? (
          <AlertCircle
            className="mr-2 h-4 w-4 text-destructive"
            aria-hidden="true"
          />
        ) : (
          <Copy className="mr-2 h-4 w-4" aria-hidden="true" />
        )}
        {status === "copied"
          ? copiedLabel
          : status === "failed"
            ? "Copy failed"
            : label}
      </Button>
      <span
        role="status"
        aria-live="polite"
        className={status === "failed" ? "text-xs text-destructive" : "sr-only"}
      >
        {status === "copied"
          ? copiedMessage
          : status === "failed"
            ? failedMessage
            : ""}
      </span>
    </div>
  );
}
