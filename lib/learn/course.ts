export type CourseModuleId =
  | "history-basics"
  | "card-meanings"
  | "reading-fundamentals"
  | "card-combinations"
  | "spreads"
  | "grand-tableau-techniques"
  | "advanced"
  | "marie-annes-system";

export type CourseDifficulty = "Beginner" | "Intermediate" | "Advanced";

export interface CourseModule {
  id: CourseModuleId;
  order: number;
  title: string;
  shortTitle: string;
  description: string;
  difficulty: CourseDifficulty;
  duration: string;
  estimatedMinutes: number;
  href: string;
  objectives: string[];
}

export const COURSE_MODULES: readonly CourseModule[] = [
  {
    id: "history-basics",
    order: 1,
    title: "History & Basics",
    shortTitle: "History & Basics",
    description:
      "Where Lenormand comes from, what the historical record supports, and the 36-card system in plain terms.",
    difficulty: "Beginner",
    duration: "20 minutes",
    estimatedMinutes: 20,
    href: "/learn/history-basics",
    objectives: [
      "Separate documented history from later deck traditions",
      "Understand the 36-card system and its everyday imagery",
      "Frame a question that the cards can address",
    ],
  },
  {
    id: "card-meanings",
    order: 2,
    title: "Card Meanings",
    shortTitle: "Card Meanings",
    description:
      "Study all thirty-six cards through their source-compared core meanings, keywords and contextual variants.",
    difficulty: "Beginner",
    duration: "45 minutes",
    estimatedMinutes: 45,
    href: "/learn/card-meanings",
    objectives: [
      "Recognise all 36 cards by name and number",
      "Learn the source-compared core meaning of every card",
      "Keep contextual and secondary readings separate from the core",
    ],
  },
  {
    id: "reading-fundamentals",
    order: 3,
    title: "Reading Fundamentals",
    shortTitle: "Reading Fundamentals",
    description:
      "Read cards as a connected line: order, adjacency, focal point and the role of the question.",
    difficulty: "Beginner",
    duration: "30 minutes",
    estimatedMinutes: 30,
    href: "/learn/reading-fundamentals",
    objectives: [
      "Read a three or five-card line as one connected whole",
      "Use the central card as a focal point rather than a fixed verdict",
      "Ask concrete questions and keep symbolic meaning distinct from fact",
    ],
  },
  {
    id: "card-combinations",
    order: 4,
    title: "Card Combinations",
    shortTitle: "Card Combinations",
    description:
      "Learn how one card modifies another, why order changes emphasis, and how context shapes a combination.",
    difficulty: "Intermediate",
    duration: "15 minutes",
    estimatedMinutes: 15,
    href: "/learn/card-combinations",
    objectives: [
      "Combine core meanings in context instead of memorising fixed pair phrases",
      "Understand that reversing a pair can change its emphasis",
      "Distinguish source-reviewed references from original contextual readings",
    ],
  },
  {
    id: "spreads",
    order: 5,
    title: "Spreads & Layouts",
    shortTitle: "Spreads & Layouts",
    description:
      "From the single card and three- or five-card lines to the Petit Tableau and the 4×9 Grand Tableau.",
    difficulty: "Intermediate",
    duration: "35 minutes",
    estimatedMinutes: 35,
    href: "/learn/spreads",
    objectives: [
      "Choose a spread that fits the question and card count",
      "Read rows, columns, diagonals and immediate neighbours",
      "Distinguish a drawn layout from a numbered house-position reference",
    ],
  },
  {
    id: "grand-tableau-techniques",
    order: 6,
    title: "Grand Tableau",
    shortTitle: "Grand Tableau",
    description:
      "Read the 4×9 grid through its actual positions, houses, significators and immediate neighbours.",
    difficulty: "Advanced",
    duration: "20 minutes",
    estimatedMinutes: 20,
    href: "/learn/grand-tableau-techniques",
    objectives: [
      "Map all 36 cards to their rows, columns and houses",
      "Use Man or Woman as a selected focus without automatic identity assignment",
      "Keep the centre axis distinct from the documented four-cell convention",
    ],
  },
  {
    id: "advanced",
    order: 7,
    title: "Advanced Concepts",
    shortTitle: "Advanced Concepts",
    description:
      "Distinguish school-specific timing, playing-card insets, interpretive variation and the method's limits.",
    difficulty: "Advanced",
    duration: "15 minutes",
    estimatedMinutes: 15,
    href: "/learn/advanced",
    objectives: [
      "Recognise timing claims as school-specific rather than automatic",
      "Keep playing-card insets separate from reviewed pictorial meanings",
      "Label historical facts, contemporary traditions and original readings clearly",
    ],
  },
  {
    id: "marie-annes-system",
    order: 8,
    title: "Marie-Anne & the Petit Deck",
    shortTitle: "Marie-Anne",
    description:
      "Separate documented history around Marie-Anne Lenormand from later deck traditions and modern methods.",
    difficulty: "Intermediate",
    duration: "10 minutes",
    estimatedMinutes: 10,
    href: "/learn/marie-annes-system",
    objectives: [
      "Describe what the surviving record does and does not establish",
      "Trace the 1799 Game of Hope and later Petit Lenormand publishing",
      "Attribute later methods to their era rather than to Lenormand herself",
    ],
  },
] as const;

export const COURSE_MODULE_IDS: readonly CourseModuleId[] = COURSE_MODULES.map(
  (module) => module.id,
);

export const TOTAL_COURSE_MODULES = COURSE_MODULES.length;

export function isCourseModuleId(id: string): id is CourseModuleId {
  return COURSE_MODULE_IDS.includes(id as CourseModuleId);
}

export function getCourseModule(id: string): CourseModule | undefined {
  return COURSE_MODULES.find((module) => module.id === id);
}

export function getCourseModuleByOrder(order: number): CourseModule | undefined {
  return COURSE_MODULES.find((module) => module.order === order);
}

export function getCourseNeighbors(moduleId: string): {
  module: CourseModule | undefined;
  previous: CourseModule | undefined;
  next: CourseModule | undefined;
} {
  const courseModule = getCourseModule(moduleId);
  if (!courseModule) {
    return { module: undefined, previous: undefined, next: undefined };
  }
  return {
    module: courseModule,
    previous: getCourseModuleByOrder(courseModule.order - 1),
    next: getCourseModuleByOrder(courseModule.order + 1),
  };
}

export function getNextIncompleteModule(
  completedModules: Record<string, { completed?: boolean } | undefined>,
): CourseModule | null {
  return (
    COURSE_MODULES.find((module) => !completedModules[module.id]?.completed) ??
    null
  );
}

export function countCompletedCourseModules(
  completedModules: Record<string, { completed?: boolean } | undefined>,
): number {
  return COURSE_MODULE_IDS.filter(
    (moduleId) => completedModules[moduleId]?.completed,
  ).length;
}

export function getCourseModuleMetadata(moduleId: string): {
  title: string;
  description: string;
} {
  const courseModule = getCourseModule(moduleId);
  if (!courseModule) {
    return {
      title: "Lenormand Course | Learn with Élise Laurent",
      description:
        "Learn Lenormand card meanings, combinations, spreads and the Grand Tableau with Élise Laurent.",
    };
  }
  return {
    title: `${courseModule.title} | Lenormand Course`,
    description: courseModule.description,
  };
}
