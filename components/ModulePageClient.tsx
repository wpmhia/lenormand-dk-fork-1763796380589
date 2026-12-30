"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";
import { BackLink } from "@/components/BackLink";
import { BreadcrumbNav } from "@/components/BreadcrumbNav";
import { LearningProgressTracker } from "@/components/LearningProgressTracker";
import { BackToTop } from "@/components/BackToTop";
import { ArrowLeft, ArrowRight, BookOpen, Target } from "lucide-react";
import { ReactNode, useEffect } from "react";
import {
  COURSE_MODULES,
  getCourseNeighbors,
  getCourseModule,
} from "@/lib/learn/course";
import { useLearningProgressStore } from "@/hooks/useLearningProgress";

interface ModulePageClientProps {
  children: ReactNode;
  moduleId: string;
  icon: ReactNode;
}

export function ModulePageClient({
  children,
  moduleId,
  icon,
}: ModulePageClientProps) {
  const courseModule = getCourseModule(moduleId);
  const { previous: prevModule, next: nextModule } =
    getCourseNeighbors(moduleId);
  const { actions } = useLearningProgressStore();

  useEffect(() => {
    if (courseModule) actions.recordModuleVisit(courseModule.id);
  }, [actions, courseModule]);

  if (!courseModule) {
    return (
      <div className="container-narrow py-10">
        <BackLink href="/learn" className="mb-3">
          Back to Course
        </BackLink>
        <h1 className="font-display text-3xl font-medium text-foreground">
          Module not found
        </h1>
      </div>
    );
  }

  const breadcrumbs = [
    { name: "Home", url: "/" },
    { name: "Learn", url: "/learn" },
    { name: courseModule.title, url: courseModule.href },
  ];

  return (
    <div className="min-h-screen bg-background">
      <div className="border-b border-border/60 bg-card/30">
        <div className="container-narrow py-2.5">
          <BreadcrumbNav items={breadcrumbs} />
        </div>
      </div>

      <div className="educational-layout lesson-layout container-narrow py-6 md:py-8">
        <header className="lesson-header border-b border-border/60 pb-5">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="max-w-2xl">
              <BackLink
                href={prevModule ? `/learn/${prevModule.id}` : "/learn"}
                className="mb-1.5"
              >
                {prevModule ? "Previous module" : "Back to Course"}
              </BackLink>
              <p className="section-kicker mb-2">
                Module {courseModule.order} of {COURSE_MODULES.length}
              </p>
              <h1 className="font-display text-3xl font-medium leading-tight text-foreground sm:text-4xl">
                {courseModule.title}
              </h1>
              <p className="mt-3 text-base leading-relaxed text-muted-foreground">
                {courseModule.description}
              </p>
            </div>
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-primary/30 bg-primary/10 text-primary">
              <span className="[&_svg]:h-6 [&_svg]:w-6 [&_svg]:text-primary">{icon}</span>
            </div>
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-4 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <BookOpen className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
              {courseModule.duration}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Target className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
              {courseModule.difficulty} level
            </span>
          </div>
        </header>

        <section
          aria-label="Learning objectives"
          className="surface-muted lesson-panel lesson-intro-panel p-4 sm:p-5"
        >
          <h2 className="mb-2 text-sm font-medium text-foreground">
            In this module
          </h2>
          <ul className="grid gap-2 text-sm text-muted-foreground sm:grid-cols-2">
            {courseModule.objectives.map((objective) => (
              <li key={objective} className="flex items-start gap-2">
                <span
                  className="mt-1.5 inline-block h-1.5 w-1.5 shrink-0 rounded-full bg-primary"
                  aria-hidden="true"
                />
                <span>{objective}</span>
              </li>
            ))}
          </ul>
        </section>

        <div className="lesson-flow [&_.rounded-lg]:rounded-xl [&_.bg-muted]:bg-muted/40 [&_.bg-muted\\/50]:bg-muted/35 [&_.font-bold]:font-semibold">
          {children}
        </div>

        <div className="lesson-progress">
          <LearningProgressTracker moduleId={courseModule.id} />
        </div>

        <nav
          aria-label="Course module navigation"
          className="flex flex-col gap-3 border-t border-border/60 pt-5 sm:flex-row sm:items-center sm:justify-between"
        >
          <Link href={prevModule ? `/learn/${prevModule.id}` : "/learn"}>
            <Button variant="outline" className="w-full gap-2 sm:w-auto">
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              {prevModule
                ? `Previous: ${prevModule.shortTitle}`
                : "Back to Course Overview"}
            </Button>
          </Link>
          {nextModule ? (
            <Link href={`/learn/${nextModule.id}`}>
              <Button className="w-full gap-2 sm:w-auto">
                Continue to {nextModule.shortTitle}
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Button>
            </Link>
          ) : (
            <Link href="/learn">
              <Button className="w-full gap-2 sm:w-auto">
                Finish Course
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Button>
            </Link>
          )}
        </nav>
      </div>

      <BackToTop />
    </div>
  );
}
