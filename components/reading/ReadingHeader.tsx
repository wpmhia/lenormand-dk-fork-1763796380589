"use client";

import { useEffect, useRef, useCallback, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Share2, User, HelpCircle } from "lucide-react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { Reading } from "@/lib/types";
import { SignificatorType } from "@/lib/spreads";
import { getDefinition } from "@/lib/spread-definitions";

interface ReadingHeaderProps {
  reading: Reading;
  spreadId?: string;
  significatorType: SignificatorType;
  onSignificatorChange: (value: SignificatorType) => void;
  onShare?: () => Promise<void> | void;
  showShareButton?: boolean;
  showReadingHeader?: boolean;
  shareClicked: boolean;
  setShareClicked: (clicked: boolean) => void;
}

export function ReadingHeader({
  reading,
  spreadId,
  significatorType,
  onSignificatorChange,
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
        <span>
          {spreadId ? `${getDefinition(spreadId as never)?.label ?? ""} · ` : ""}
          {reading.layoutType} card{reading.layoutType !== 1 ? "s" : ""}
        </span>

        {reading.layoutType === 36 && (
          <div className="flex items-center gap-1.5">
            <span className="text-[11px] text-muted-foreground">Reading focus</span>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button variant="ghost" size="icon" className="h-9 w-9 p-0" aria-label="About reading focus">
                  <HelpCircle className="h-3.5 w-3.5 text-muted-foreground" />
                </Button>
              </TooltipTrigger>
              <TooltipContent className="max-w-xs">
                <p className="text-sm leading-relaxed">
                  Selecting Man (28) or Woman (29) focuses the reading on that card only. It does not identify the querent, a partner, or another person. Relative labels show positions in the grid, not universal past/future meanings.
                </p>
              </TooltipContent>
            </Tooltip>
            <Select
              value={significatorType}
              onValueChange={(value) => onSignificatorChange(value as SignificatorType)}
            >
              <SelectTrigger className="h-9 w-[128px] rounded-lg border-border/70 bg-card/50 text-xs" aria-label="Reading focus">
                <SelectValue placeholder="None" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">None</SelectItem>
                <SelectItem value="anima">
                  <div className="flex items-center gap-2">
                    <User className="h-3 w-3" />
                    Woman (29)
                  </div>
                </SelectItem>
                <SelectItem value="animus">
                  <div className="flex items-center gap-2">
                    <User className="h-3 w-3" />
                    Man (28)
                  </div>
                </SelectItem>
              </SelectContent>
            </Select>
          </div>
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
