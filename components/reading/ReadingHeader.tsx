"use client";

import { useEffect, useRef, useCallback, useState } from "react";
import { Button } from "@/components/ui/button";
import { Share2 } from "lucide-react";
import { getDefinition } from "@/lib/spread-definitions";

interface ReadingHeaderProps {
  spreadId?: string;
  onShare?: () => Promise<void> | void;
  showShareButton?: boolean;
  showReadingHeader?: boolean;
  shareClicked: boolean;
  setShareClicked: (clicked: boolean) => void;
}

export function ReadingHeader({
  spreadId,
  onShare,
  showShareButton = true,
  showReadingHeader = true,
  shareClicked,
  setShareClicked,
}: ReadingHeaderProps) {
  const timeoutRef = useRef<NodeJS.Timeout | null>(null);
  const [isSharing, setIsSharing] = useState(false);

  useEffect(() => {
    return () => {
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
    };
  }, []);

  const handleShare = useCallback(async () => {
    if (!onShare) return;
    setIsSharing(true);
    try {
      await onShare();
      setShareClicked(true);
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
        timeoutRef.current = null;
      }
      timeoutRef.current = setTimeout(() => {
        setShareClicked(false);
        timeoutRef.current = null;
      }, 2000);
    } catch (err) {
      console.error("Share failed:", err);
    } finally {
      setIsSharing(false);
    }
  }, [onShare, setShareClicked]);

  if (!showReadingHeader) return null;

  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        {spreadId && (
          <span>{getDefinition(spreadId)?.label ?? ""}</span>
        )}
      </div>

      {showShareButton && onShare && (
        <Button
          onClick={handleShare}
          variant="ghost"
          size="sm"
          loading={isSharing}
          loadingText="Sharing..."
          className="h-9 gap-2 rounded-full px-3 text-xs text-muted-foreground hover:text-foreground"
          aria-label={shareClicked ? "Link copied to clipboard" : isSharing ? "Sharing reading" : "Share reading"}
          aria-live="polite"
        >
          {!isSharing && <Share2 className="h-3.5 w-4" aria-hidden="true" />}
          {shareClicked ? "Copied!" : "Share"}
        </Button>
      )}
    </div>
  );
}
