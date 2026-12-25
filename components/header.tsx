"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu, PlugZap, X } from "lucide-react";
import { useEffect, useState } from "react";
import { BrandMark } from "@/components/BrandMark";

const NAV = [
  { href: "/read/new", label: "New reading" },
  { href: "/learn", label: "Learn" },
  { href: "/history", label: "History" },
  { href: "/mcp", label: "MCP" },
] as const;

function navHref(href: string): string {
  return href === "/read/new" ? "/read/new?reset=true" : href;
}

function isActive(pathname: string, href: string): boolean {
  if (href === "/read/new") {
    return pathname === "/read" || pathname.startsWith("/read/");
  }
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function Header() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const pathname = usePathname() ?? "/";

  useEffect(() => {
    setMobileMenuOpen(false);
  }, [pathname]);

  return (
    <header
      className="sticky top-0 z-50 w-full border-b border-border/60 bg-background/85 backdrop-blur-md supports-[backdrop-filter]:bg-background/70"
      style={{ paddingTop: "env(safe-area-inset-top, 0px)" }}
    >
      <div className="container flex h-14 items-center gap-4 md:h-16">
        <Link
          href="/"
          className="group flex min-w-0 items-center gap-2.5 transition-opacity hover:opacity-90"
          aria-label="Lenormand home"
        >
          <BrandMark />
          <span className="font-display text-xl leading-none tracking-wide text-foreground sm:text-[1.35rem]">
            Lenormand
          </span>
        </Link>

        <nav
          className="ml-auto hidden items-center gap-1 md:flex"
          aria-label="Primary"
        >
          {NAV.map((item) => {
            const active = isActive(pathname, item.href);
            const isMcp = item.href === "/mcp";
            return (
              <Link
                key={item.href}
                href={navHref(item.href)}
                aria-current={active ? "page" : undefined}
                className={`focus-ring inline-flex min-h-10 items-center gap-1.5 rounded-full border px-3.5 text-sm transition-[background-color,border-color,color,box-shadow] ${
                  active
                    ? "border-selected-border/75 bg-selected font-semibold text-selected-foreground shadow-elevation-1"
                    : isMcp
                      ? "border-primary/25 bg-primary/5 text-primary/90 hover:border-primary/40 hover:bg-primary/10 hover:text-primary"
                      : "border-transparent text-muted-foreground hover:bg-accent hover:text-foreground"
                }`}
              >
                {active ? (
                  <span className="selection-dot" aria-hidden="true" />
                ) : null}
                {isMcp ? (
                  <PlugZap
                    className="h-3.5 w-3.5 shrink-0"
                    aria-hidden="true"
                  />
                ) : null}
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="ml-auto flex items-center gap-1 md:ml-2">
          <button
            className="inline-flex h-11 w-11 items-center justify-center rounded-full text-foreground transition hover:bg-accent md:hidden"
            aria-label={
              mobileMenuOpen ? "Close mobile menu" : "Open mobile menu"
            }
            aria-expanded={mobileMenuOpen}
            type="button"
            onClick={() => setMobileMenuOpen((open) => !open)}
          >
            {mobileMenuOpen ? (
              <X className="h-5 w-5" />
            ) : (
              <Menu className="h-5 w-5" />
            )}
          </button>
        </div>
      </div>

      {mobileMenuOpen && (
        <div className="border-t border-border/70 bg-background md:hidden">
          <nav className="container flex flex-col py-2" aria-label="Mobile">
            {NAV.map((item) => {
              const active = isActive(pathname, item.href);
              const isMcp = item.href === "/mcp";
              return (
                <Link
                  key={item.href}
                  href={navHref(item.href)}
                  aria-current={active ? "page" : undefined}
                  className={`focus-ring mb-1 flex min-h-11 items-center justify-between rounded-lg border px-3 text-sm transition-colors ${
                    active
                      ? "border-selected-border/65 bg-selected font-semibold text-selected-foreground"
                      : isMcp
                        ? "border-primary/20 bg-primary/5 text-primary/90 hover:bg-primary/10 hover:text-primary"
                        : "border-transparent text-foreground/85 hover:bg-accent hover:text-foreground"
                  }`}
                  onClick={() => setMobileMenuOpen(false)}
                >
                  <span className="inline-flex items-center gap-2">
                    {isMcp ? (
                      <PlugZap
                        className="h-4 w-4 shrink-0"
                        aria-hidden="true"
                      />
                    ) : null}
                    {item.label}
                  </span>
                  <span
                    aria-hidden="true"
                    className={
                      active ? "text-primary" : "text-muted-foreground/60"
                    }
                  >
                    {active ? "•" : "→"}
                  </span>
                </Link>
              );
            })}
          </nav>
        </div>
      )}
    </header>
  );
}
