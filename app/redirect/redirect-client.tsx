"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { Loader2 } from "lucide-react";
import { sanitizeRedirectDestination } from "@/lib/redirect-safety";

interface RedirectClientProps {
  searchParams: Promise<{
    to?: string;
    code?: string;
    permanent?: string;
  }>;
}

const redirectMap: Record<string, string> = {
  reading: "/read/new",
  cards: "/cards",
  learn: "/learn",
  about: "/about",
  privacy: "/privacy",
  terms: "/terms",
  home: "/",
};

function RedirectContent({ searchParams }: RedirectClientProps) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const params = useSearchParams();
  const rawDestination = params.get("to");
  const codeDestination = redirectMap[params.get("code") ?? ""] ?? null;
  const sanitized = rawDestination ? sanitizeRedirectDestination(rawDestination) : null;
  const destination = codeDestination ?? (sanitized?.ok ? sanitized.path : null);
  const isPermanent = params.get("permanent");

  useEffect(() => {
    let cancelled = false;
    let timeout: ReturnType<typeof setTimeout> | null = null;
    
    const handleRedirect = async () => {
      if (cancelled) return;
      
      const resolved = await searchParams;
      if (cancelled) return;
      
      const dest = resolved.to;
      const perm = resolved.permanent;

      if (!dest && !resolved.code) {
        setError("No redirect destination provided");
        return;
      }

      let url: string;

      if (resolved.code) {
        const resolvedUrl = redirectMap[resolved.code];
        if (!resolvedUrl) {
          setError("Invalid redirect code");
          return;
        }
        url = resolvedUrl;
      } else if (dest) {
        const safe = sanitizeRedirectDestination(dest);
        if (!safe.ok) {
          setError("Invalid URL provided");
          return;
        }
        url = safe.path;
      } else {
        setError("No redirect destination found");
        return;
      }

      const redirectPermanent = perm === "true" || perm === "1";
      timeout = setTimeout(() => {
        if (cancelled) return;
        if (redirectPermanent) {
          router.replace(url);
        } else {
          router.push(url);
        }
      }, 1500);
    };

    handleRedirect();
    
    return () => {
      cancelled = true;
      if (timeout) clearTimeout(timeout);
    };
  }, [searchParams, router]);

  if (error) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-background px-4">
        <div className="text-center">
          <h1 className="mb-4 text-2xl font-bold text-foreground">
            Redirect Error
          </h1>
          <p className="mb-4 text-muted-foreground">{error}</p>
          <Link
            href="/"
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90"
          >
            Return Home
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-background px-4">
      <div className="text-center">
        <Loader2 className="mx-auto mb-4 h-8 w-8 animate-spin text-primary" />
        <h1 className="mb-2 text-2xl font-bold text-foreground">
          {isPermanent === "true" || isPermanent === "1"
            ? "Permanent Redirect"
            : "Redirecting..."}
        </h1>
        <p className="mb-4 text-muted-foreground">You will be redirected to</p>
        <p className="mx-auto max-w-md break-all font-mono text-sm text-primary">
          {destination || "Destination"}
        </p>
        {isPermanent === "true" || isPermanent === "1" ? (
          <p className="mt-4 text-xs text-muted-foreground">
            This is a permanent redirect (301)
          </p>
        ) : (
          <p className="mt-4 text-xs text-muted-foreground">
            If you are not redirected,{" "}
            <Link
              href={destination ?? "/"}
              className="text-primary hover:underline"
            >
              click here
            </Link>
          </p>
        )}
      </div>
    </div>
  );
}

export default function RedirectClient(props: RedirectClientProps) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-background">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </div>
      }
    >
      <RedirectContent {...props} />
    </Suspense>
  );
}
