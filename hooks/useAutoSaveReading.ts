"use client";

import { useEffect, useRef } from "react";
import { Card } from "@/lib/types";
import { useToast } from "@/hooks/use-toast";
import type { NativeReading } from "@/lib/interpretation/narrative";
import { addReading, attachAIInterpretation } from "@/lib/reading-storage";

/** Renders a native reading in the same Markdown sections the saved history uses. */
export function renderNativeReadingForStorage(reading: NativeReading): string {
  return `## Answer\n${reading.answer}\n\n## Reading\n${reading.reading}`;
}

/**
 * Saves the legging when the results are shown, and attaches the native interpretation to
 * that same entry. One entry per legging: the interpretation updates the classic entry by id
 * instead of creating a second one.
 */
export function useAutoSaveReading(
  reading: NativeReading | null,
  readingPending: boolean,
  step: string,
  drawnCardTypes: Card[],
  readingSaved: boolean,
  question: string,
  spreadLabel: string,
  setReadingSaved: (v: boolean) => void,
) {
  const { toast } = useToast();
  const entryIdRef = useRef<string | null>(null);
  const attachedRef = useRef(false);
  const previousReadingRef = useRef<NativeReading | null>(null);

  // A new legging starts a new entry; leaving the results resets the link.
  useEffect(() => {
    if (step !== "results") {
      entryIdRef.current = null;
      attachedRef.current = false;
    }
  }, [step]);

  useEffect(() => {
    if (previousReadingRef.current && !reading) {
      attachedRef.current = false;
    }
    previousReadingRef.current = reading;
  }, [reading]);

  // Step 1: the classic entry, saved once when the results are shown.
  useEffect(() => {
    if (step !== "results" || drawnCardTypes.length === 0 || readingSaved || entryIdRef.current) return;

    const id = `reading-${Date.now()}`;
    entryIdRef.current = id;
    const cardData = drawnCardTypes.map((card, index) => ({
      id: card.id,
      name: card.name,
      position: `Card ${index + 1}`,
    }));

    (async () => {
      try {
        await addReading({
          id,
          timestamp: Date.now(),
          question,
          spreadType: spreadLabel,
          cards: cardData,
          hasAIInterpretation: false,
        });
        setReadingSaved(true);
        toast({ description: "Reading saved", duration: 2000 });
      } catch (error) {
        console.error("Failed to save reading:", error);
        toast({ description: "Failed to save reading", duration: 2000 });
        entryIdRef.current = null;
      }
    })();
  }, [step, drawnCardTypes, readingSaved, question, spreadLabel, toast, setReadingSaved]);

  // Step 2: once the native reading exists, attach it to the same entry.
  useEffect(() => {
    const id = entryIdRef.current;
    if (!reading || readingPending || step !== "results" || !id || attachedRef.current) return;
    const interpretationText = renderNativeReadingForStorage(reading);
    if (interpretationText.trim().length === 0) return;

    attachedRef.current = true;
    (async () => {
      try {
        await attachAIInterpretation(id, {
          preview: reading.answer.substring(0, 150),
          full: interpretationText,
          analysis: reading.plan.analysis,
          plan: reading.plan,
          readingSource: reading.narrativeSource === "ai" ? "ai" : "native",
          narrativeFallbackReason: reading.narrativeFallbackReason ?? null,
        });
      } catch (error) {
        console.error("Failed to attach interpretation:", error);
        attachedRef.current = false;
      }
    })();
  }, [reading, readingPending, step]);
}
