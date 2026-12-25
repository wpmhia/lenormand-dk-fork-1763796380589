"use client";

import { useEffect, useRef, useState } from "react";
import { AlertCircle, Check, Copy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { copyTextToClipboard } from "@/lib/clipboard";

export function CopyEndpointButton({ endpoint }: { endpoint: string }) {
  const [status, setStatus] = useState<"idle" | "copied" | "failed">("idle");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  const handleCopy = async () => {
    const ok = await copyTextToClipboard(endpoint);
    setStatus(ok ? "copied" : "failed");
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setStatus("idle"), 2400);
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={handleCopy}
        aria-label="Copy MCP endpoint"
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
          ? "Copied"
          : status === "failed"
            ? "Copy failed"
            : "Copy endpoint"}
      </Button>
      <span
        role="status"
        aria-live="polite"
        className="text-xs text-muted-foreground"
      >
        {status === "copied"
          ? "Endpoint copied to clipboard."
          : status === "failed"
            ? "Clipboard blocked. Copy the endpoint manually."
            : ""}
      </span>
    </div>
  );
}
