"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { BreadcrumbNav } from "@/components/BreadcrumbNav";
import { LearningProgressTracker } from "@/components/LearningProgressTracker";
import { BackToTop } from "@/components/BackToTop";
import { ArrowLeft, ArrowRight, BookOpen, Target } from "lucide-react";
import { ReactNode } from "react";

interface ModulePageClientProps {
  children: ReactNode;
  moduleId: string;
  moduleNumber: number;
  totalModules: number;
  title: string;
  description: string;
  duration: string;
  difficulty: "Beginner" | "Intermediate" | "Advanced";
  icon: ReactNode;
  prevModule?: { id: string; title: string };
  nextModule?: { id: string; title: string };
  breadcrumbs: Array<{ name: string; url: string }>;
}

export function ModulePageClient({
  children,
  moduleId,
  moduleNumber,
  totalModules,
  title,
  description,
  duration,
  difficulty,
  icon,
  prevModule,
  nextModule,
  breadcrumbs,
}: ModulePageClientProps) {
  return (
    <div className="min-h-screen bg-background">
      <div className="border-b border-border/60 bg-card/30">
        <div className="container-narrow py-3">
          <BreadcrumbNav items={breadcrumbs} />
        </div>
      </div>

      <div className="sticky top-14 z-30 border-b border-border/60 bg-background/90 backdrop-blur md:top-16">
        <div className="container-narrow flex items-center justify-between gap-3 py-2.5">
          <Link href={prevModule ? `/learn/${prevModule.id}` : "/learn"}>
            <Button variant="ghost" size="sm" className="gap-2 rounded-full">
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              {prevModule ? "Previous" : "Course"}
            </Button>
          </Link>
          <div className="hidden items-center gap-2 sm:flex">
            <Badge variant="outline">Module {moduleNumber} of {totalModules}</Badge>
            <Badge variant="secondary">{difficulty}</Badge>
          </div>
          {nextModule ? (
            <Link href={`/learn/${nextModule.id}`}>
              <Button variant="ghost" size="sm" className="gap-2 rounded-full">
                Next
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Button>
            </Link>
          ) : (
            <Link href="/learn">
              <Button variant="ghost" size="sm" className="rounded-full">Course</Button>
            </Link>
          )}
        </div>
      </div>

      <div className="container-narrow py-8 md:py-10">
        <header className="mb-8 border-b border-border/60 pb-7">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="max-w-2xl">
              <p className="section-kicker mb-2">Module {moduleNumber}</p>
              <h1 className="font-display text-3xl font-medium leading-tight text-foreground sm:text-4xl">
                {title}
              </h1>
              <p className="mt-3 text-base leading-relaxed text-muted-foreground">{description}</p>
            </div>
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-primary/30 bg-primary/10 text-primary">
              <span className="[&_svg]:h-6 [&_svg]:w-6 [&_svg]:text-primary">{icon}</span>
            </div>
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-4 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1.5"><BookOpen className="h-3.5 w-3.5 text-primary" aria-hidden="true" />{duration}</span>
            <span className="inline-flex items-center gap-1.5"><Target className="h-3.5 w-3.5 text-primary" aria-hidden="true" />{difficulty} level</span>
            <span className="sm:hidden">Module {moduleNumber} of {totalModules}</span>
          </div>
        </header>

        <div className="space-y-6 [&_.rounded-lg]:rounded-xl [&_.bg-muted]:bg-muted/40 [&_.bg-muted\\/50]:bg-muted/35 [&_.font-bold]:font-semibold">
          {children}
        </div>

        <div className="mb-8">
          <LearningProgressTracker moduleId={moduleId} />
        </div>

        <div className="flex flex-col gap-3 border-t border-border/60 pt-6 sm:flex-row sm:items-center sm:justify-between">
          <Link href={prevModule ? `/learn/${prevModule.id}` : "/learn"}>
            <Button variant="outline" className="w-full gap-2 sm:w-auto">
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              {prevModule ? `Previous: ${prevModule.title}` : "Back to Course Overview"}
            </Button>
          </Link>
          {nextModule ? (
            <Link href={`/learn/${nextModule.id}`}>
              <Button className="w-full gap-2 sm:w-auto">
                Continue to {nextModule.title}
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Button>
            </Link>
          ) : (
            <Link href="/learn">
              <Button className="w-full gap-2 sm:w-auto">
                Complete Course
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Button>
            </Link>
          )}
        </div>
      </div>

      <BackToTop />
    </div>
  );
}
