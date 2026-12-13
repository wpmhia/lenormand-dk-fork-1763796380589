import type { KnowledgeBank, Plan, Section, Selection } from "./schema";

export interface Entry {
  key: string;
  text: string;
  domain: string;
  priority: number;
  order: number;
  group: string | null;
}

export function collect(selections: Selection[], bank: KnowledgeBank): { entries: Entry[]; missing: string[] } {
  const entries: Entry[] = [];
  const used = new Set<string>();
  const missing: string[] = [];

  selections.forEach((selection, order) => {
    const text = selection.text ?? bank[selection.key];
    if (!text) {
      missing.push(selection.key);
      return;
    }
    if (used.has(text)) return;
    used.add(text);
    entries.push({
      key: selection.key,
      text,
      domain: selection.domain,
      priority: selection.priority,
      order,
      group: selection.group ?? null,
    });
  });

  return { entries, missing };
}

export interface PlanOptions {
  themes: readonly { id: string; title: string }[];
  sectionId?: (theme: { id: string; title: string }, group: string | null) => string;
  sectionTitle?: (theme: { id: string; title: string }, group: string | null) => string;
}

export function plan(entries: Entry[], options: PlanOptions): Plan {
  const sections: Section[] = [];
  const groups = [...new Set(entries.map((entry) => entry.group))];

  for (const group of groups) {
    for (const theme of options.themes) {
      const own = entries
        .filter((entry) => entry.group === group && entry.domain === theme.id)
        .sort((a, b) => a.priority - b.priority || a.order - b.order);
      if (!own.length) continue;
      sections.push({
        id: options.sectionId?.(theme, group) ?? theme.id,
        title: options.sectionTitle?.(theme, group) ?? theme.title,
        paragraphs: own.map((entry) => entry.text),
        keys: own.map((entry) => entry.key),
      });
    }
  }

  return {
    sections,
    wordCount: sections.reduce(
      (sum, section) => sum + section.paragraphs.join(" ").split(/\s+/).filter(Boolean).length,
      0,
    ),
    missing: [],
  };
}

export function report(selections: Selection[], bank: KnowledgeBank, options: PlanOptions): Plan {
  const { entries, missing } = collect(selections, bank);
  return { ...plan(entries, options), missing: [...new Set(missing)] };
}
