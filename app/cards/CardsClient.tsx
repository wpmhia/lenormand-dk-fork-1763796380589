"use client";

import { useState, useEffect, useMemo, useRef } from "react";
import { Card as CardType } from "@/lib/types";
import { Card } from "@/components/Card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Search, Check } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

const CARD_CATEGORIES = {
  people: ["Rider", "Man", "Woman", "Child", "Fox", "Bear", "Dog", "Stork", "Snake", "Lily"],
  messages: ["Rider", "Letter", "Book", "Birds", "Stars", "Key"],
  home: ["House", "Garden", "Tree", "Ship", "Stork", "Bouquet", "Dog"],
  relationships: ["Heart", "Ring", "Bouquet", "Lily", "Birds", "Woman", "Man"],
  work: ["Anchor", "Fish", "Key", "Fox", "Bear", "Garden"],
  challenges: ["Clouds", "Mountain", "Paths", "Snake", "Fox", "Mice", "Whip", "Scythe", "Coffin", "Tower", "Cross"],
  health: ["Tree", "Coffin", "Stork", "Child", "Mice", "Cross"],
};

export default function CardsClient({ initialCards }: { initialCards: CardType[] }) {
  const [searchTerm, setSearchTerm] = useState("");
  const [debouncedSearchTerm, setDebouncedSearchTerm] = useState("");
  const [sortBy, setSortBy] = useState<"number" | "name">("number");
  const [selectedCategory, setSelectedCategory] = useState("all");
  const debounceTimeoutRef = useRef<ReturnType<typeof setTimeout>>();

  useEffect(() => {
    if (debounceTimeoutRef.current) clearTimeout(debounceTimeoutRef.current);
    debounceTimeoutRef.current = setTimeout(() => setDebouncedSearchTerm(searchTerm), 250);
    return () => {
      if (debounceTimeoutRef.current) clearTimeout(debounceTimeoutRef.current);
    };
  }, [searchTerm]);

  const filteredCardsMemo = useMemo(() => {
    let filtered = initialCards;
    if (debouncedSearchTerm) {
      const searchLower = debouncedSearchTerm.toLowerCase();
      filtered = filtered.filter((card) => {
        const nameMatch = card.name.toLowerCase().includes(searchLower);
        const keywordMatch = card.keywords.some((keyword) => keyword.toLowerCase().includes(searchLower));
        const meaningMatch = card.uprightMeaning.toLowerCase().includes(searchLower);
        return nameMatch || keywordMatch || meaningMatch;
      });
    }
    if (selectedCategory !== "all") {
      const categoryCards = CARD_CATEGORIES[selectedCategory as keyof typeof CARD_CATEGORIES] || [];
      filtered = filtered.filter((card) => categoryCards.includes(card.name));
    }
    return [...filtered].sort((a, b) => (sortBy === "number" ? a.id - b.id : a.name.localeCompare(b.name)));
  }, [initialCards, debouncedSearchTerm, sortBy, selectedCategory]);

  if (initialCards.length === 0) {
    return (
      <div className="container-section">
        <div className="mb-8 space-y-2">
          <h1 className="font-display font-medium">The deck</h1>
          <p className="text-sm text-muted-foreground">All 36 Lenormand cards with meanings and keywords</p>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-5 lg:grid-cols-6">
          {Array.from({ length: 12 }).map((_, i) => (
            <div key={i} className="space-y-2">
              <Skeleton className="aspect-[2/3] w-full rounded-md" />
              <Skeleton className="mx-auto h-4 w-20" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="container-section">
      <header className="mb-6">
        <h1 className="font-display text-3xl font-medium text-foreground">The deck</h1>
        <p className="mt-1.5 max-w-xl text-sm leading-relaxed text-muted-foreground">
          All 36 Lenormand cards with their core meanings, keywords and context notes.
        </p>
      </header>

      <div className="mb-5 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="relative flex-1 lg:max-w-sm">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
          <Input
            placeholder="Search cards or keywords…"
            aria-label="Search cards"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="h-11 rounded-full pl-9 text-sm"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Select value={selectedCategory} onValueChange={setSelectedCategory}>
            <SelectTrigger aria-label="Card category" className="h-11 w-[196px] rounded-full text-xs">
              <SelectValue placeholder="All categories" />
            </SelectTrigger>
            <SelectContent>
              {[
                ["all", "All categories"],
                ["people", "People"],
                ["messages", "Messages & movement"],
                ["home", "Home & places"],
                ["relationships", "Relationships"],
                ["work", "Work & money"],
                ["challenges", "Challenges"],
                ["health", "Health & body"],
              ].map(([value, label]) => (
                <SelectItem key={value} value={value} className="text-xs">
                  {label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <div className="segmented grid-cols-2 rounded-full" role="group" aria-label="Sort cards">
            {(["number", "name"] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setSortBy(mode)}
                aria-pressed={sortBy === mode}
                className="segmented-item rounded-full px-3.5"
              >
                {sortBy === mode ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : null}
                {mode === "number" ? "Number" : "Name"}
              </button>
            ))}
          </div>
        </div>
      </div>

      <p className="mb-4 text-xs text-muted-foreground">
        Showing {filteredCardsMemo.length} of {initialCards.length} cards
      </p>

      <div className="grid grid-cols-2 gap-x-4 gap-y-7 sm:grid-cols-3 md:grid-cols-5 lg:grid-cols-6">
        {filteredCardsMemo.map((card, index) => (
          <div key={card.id} className="group transition-transform duration-200 hover:-translate-y-0.5">
            <Card
              card={card}
              size="sm"
              className="mx-auto !w-full"
              priority={index < 6}
              previewCards={filteredCardsMemo}
            />
          </div>
        ))}
      </div>

      {filteredCardsMemo.length === 0 && (
        <div className="status-warning py-10 text-center text-sm">
          No cards match that search. Try a different word or category.
        </div>
      )}
    </div>
  );
}
