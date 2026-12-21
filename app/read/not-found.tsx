"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";
import { BackLink } from "@/components/BackLink";
import { Home } from "lucide-react";

export default function NotFound() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-4">
      <div className="w-full max-w-md space-y-5 text-center">
        <BackLink onClick={() => window.history.back()} className="mb-1">
          Go Back
        </BackLink>
        <div className="space-y-2">
          <h1 className="font-display text-4xl font-medium text-foreground">404</h1>
          <h2 className="text-2xl font-semibold text-foreground">
            Reading Not Found
          </h2>
          <p className="text-muted-foreground">
            The reading page you&apos;re looking for doesn&apos;t exist.
          </p>
        </div>

        <div className="flex justify-center">
          <Button asChild className="flex items-center gap-2">
            <Link href="/read">
              <Home className="h-4 w-4" />
              Reading Home
            </Link>
          </Button>
        </div>
      </div>
    </div>
  );
}
