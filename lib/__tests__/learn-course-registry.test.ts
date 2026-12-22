import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  COURSE_MODULES,
  COURSE_MODULE_IDS,
  countCompletedCourseModules,
  getCourseModule,
  getCourseModuleByOrder,
  getCourseNeighbors,
  getNextIncompleteModule,
} from "@/lib/learn/course";

const root = resolve(__dirname, "../..");
const read = (path: string) => readFileSync(resolve(root, path), "utf8");

describe("central course registry", () => {
  it("defines the eight modules in the intended order", () => {
    expect(COURSE_MODULES).toHaveLength(8);
    expect(COURSE_MODULES.map((module) => module.order)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(COURSE_MODULES.map((module) => module.id)).toEqual([
      "history-basics",
      "card-meanings",
      "reading-fundamentals",
      "card-combinations",
      "spreads",
      "grand-tableau-techniques",
      "advanced",
      "marie-annes-system",
    ]);
    expect(new Set(COURSE_MODULE_IDS).size).toBe(8);
    expect(new Set(COURSE_MODULES.map((module) => module.title)).size).toBe(8);
    for (const courseModule of COURSE_MODULES) {
      expect(courseModule.href).toBe(`/learn/${courseModule.id}`);
      expect(courseModule.duration.length).toBeGreaterThan(0);
      expect(courseModule.estimatedMinutes).toBeGreaterThan(0);
      expect(courseModule.objectives.length).toBeGreaterThanOrEqual(3);
      expect(getCourseModule(courseModule.id)?.order).toBe(courseModule.order);
      expect(getCourseModuleByOrder(courseModule.order)?.id).toBe(courseModule.id);
    }
  });

  it("derives previous and next navigation from the registry", () => {
    expect(getCourseNeighbors("history-basics").previous).toBeUndefined();
    expect(getCourseNeighbors("history-basics").next?.id).toBe("card-meanings");
    expect(getCourseNeighbors("reading-fundamentals").previous?.id).toBe("card-meanings");
    expect(getCourseNeighbors("reading-fundamentals").next?.id).toBe("card-combinations");
    expect(getCourseNeighbors("spreads").previous?.id).toBe("card-combinations");
    expect(getCourseNeighbors("spreads").next?.id).toBe("grand-tableau-techniques");
    expect(getCourseNeighbors("grand-tableau-techniques").previous?.id).toBe("spreads");
    expect(getCourseNeighbors("grand-tableau-techniques").next?.id).toBe("advanced");
    expect(getCourseNeighbors("advanced").next?.id).toBe("marie-annes-system");
    expect(getCourseNeighbors("marie-annes-system").next).toBeUndefined();
  });

  it("finds the next incomplete module and ignores supplemental flags", () => {
    const none = {};
    expect(getNextIncompleteModule(none)?.id).toBe("history-basics");
    expect(countCompletedCourseModules(none)).toBe(0);

    const some = {
      "history-basics": { completed: true },
      "card-meanings": { completed: true },
      ethics: { completed: true },
    };
    expect(getNextIncompleteModule(some)?.id).toBe("reading-fundamentals");
    expect(countCompletedCourseModules(some)).toBe(2);

    const all = Object.fromEntries(
      COURSE_MODULES.map((module) => [module.id, { completed: true }]),
    );
    expect(getNextIncompleteModule(all)).toBeNull();
    expect(countCompletedCourseModules(all)).toBe(8);
  });

  it("is the single navigation source for module pages and the progress tracker", () => {
    const tracker = read("components/LearningProgressTracker.tsx");
    const modulePage = read("components/ModulePageClient.tsx");
    expect(tracker).toContain("COURSE_MODULE_IDS");
    expect(tracker).toContain("COURSE_MODULES");
    expect(modulePage).toContain("COURSE_MODULES");
    expect(modulePage).toContain("getCourseNeighbors");
    expect(modulePage).not.toContain("moduleNumber={");

    const moduleFiles = [
      "app/learn/history-basics/page.tsx",
      "app/learn/reading-fundamentals/page.tsx",
      "app/learn/card-combinations/page.tsx",
      "app/learn/spreads/page.tsx",
      "app/learn/grand-tableau-techniques/page.tsx",
      "app/learn/advanced/page.tsx",
      "app/learn/marie-annes-system/page.tsx",
    ];
    for (const file of moduleFiles) {
      const source = read(file);
      expect(source, file).not.toContain("moduleNumber={");
      expect(source, file).not.toContain("totalModules={");
    }
  });
});
