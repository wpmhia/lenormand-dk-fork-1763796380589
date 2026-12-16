"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu, X } from "lucide-react";
import { useEffect, useState } from "react";

const NAV = [
  { href: "/", label: "Home" },
  { href: "/learn", label: "Learn" },
  { href: "/cards", label: "Cards" },
  { href: "/read/new", label: "New reading" },
  { href: "/history", label: "History" },
] as const;

function isActive(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  if (href === "/read/new") return pathname === "/read" || pathname.startsWith("/read/");
  return pathname === href || pathname.startsWith(`${href}/`);
}

function Mark() {
  return (
    <svg viewBox="0 0 32 32" className="h-6 w-6 shrink-0 text-primary" aria-hidden="true" fill="none">
      <rect x="7" y="4" width="12" height="17" rx="2" transform="rotate(-8 7 4)" stroke="currentColor" strokeWidth="1.1" opacity="0.55" />
      <rect x="12" y="7" width="12" height="17" rx="2" transform="rotate(7 12 7)" stroke="currentColor" strokeWidth="1.1" opacity="0.75" />
      <path d="M16 11.5l1.5 3.3 3.6.4-2.7 2.4.8 3.5-3.2-1.9-3.2 1.9.8-3.5-2.7-2.4 3.6-.4L16 11.5z" fill="currentColor" opacity="0.9" />
    </svg>
  );
}

export function Header() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const pathname = usePathname() ?? "/";

  useEffect(() => {
    setMobileMenuOpen(false);
  }, [pathname]);

  return (
    <header
      className="sticky top-0 z-50 w-full border-b border-border/70 bg-background/85 backdrop-blur supports-[backdrop-filter]:bg-background/70"
      style={{ paddingTop: "env(safe-area-inset-top, 0px)" }}
    >
      <div className="container flex h-14 items-center gap-4 md:h-16">
        <Link
          href="/"
          className="group flex min-w-0 items-center gap-2.5 transition-opacity hover:opacity-90"
          aria-label="Lenormand Intelligence home"
        >
          <Mark />
          <span className="flex items-baseline gap-1.5 whitespace-nowrap">
            <span className="font-display text-xl leading-none tracking-wide text-foreground sm:text-[1.35rem]">
              Lenormand
            </span>
            <span className="hidden text-[9px] font-medium uppercase tracking-[0.22em] text-muted-foreground min-[380px]:inline">
              Intelligence
            </span>
          </span>
        </Link>

        <nav className="ml-auto hidden items-center gap-1 md:flex" aria-label="Primary">
          {NAV.map((item) => {
            const active = isActive(pathname, item.href);
            return (
              <Link
                key={item.href}
                href={item.href === "/read/new" ? "/read/new?reset=true" : item.href}
                aria-current={active ? "page" : undefined}
                className={`focus-ring inline-flex min-h-10 items-center gap-1.5 rounded-full border px-3.5 text-sm transition-[background-color,border-color,color,box-shadow] ${
                  active
                    ? "border-selected-border/75 bg-selected font-semibold text-selected-foreground shadow-elevation-1"
                    : "border-transparent text-muted-foreground hover:bg-accent hover:text-foreground"
                }`}
              >
                {active ? <span className="selection-dot" aria-hidden="true" /> : null}
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="ml-auto flex items-center gap-1 md:ml-2">
          <button
            className="inline-flex h-11 w-11 items-center justify-center rounded-full text-foreground transition hover:bg-accent md:hidden"
            aria-label={mobileMenuOpen ? "Close mobile menu" : "Open mobile menu"}
            aria-expanded={mobileMenuOpen}
            type="button"
            onClick={() => setMobileMenuOpen((open) => !open)}
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {mobileMenuOpen && (
        <div className="border-t border-border/70 bg-background md:hidden">
          <nav className="container flex flex-col py-2" aria-label="Mobile">
            {NAV.map((item) => {
              const active = isActive(pathname, item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href === "/read/new" ? "/read/new?reset=true" : item.href}
                  aria-current={active ? "page" : undefined}
                  className={`focus-ring mb-1 flex min-h-11 items-center justify-between rounded-lg border px-3 text-sm transition-colors ${
                    active
                      ? "border-selected-border/65 bg-selected font-semibold text-selected-foreground"
                      : "border-transparent text-foreground/85 hover:bg-accent hover:text-foreground"
                  }`}
                  onClick={() => setMobileMenuOpen(false)}
                >
                  <span>{item.label}</span>
                  <span aria-hidden="true" className={active ? "text-primary" : "text-muted-foreground/60"}>{active ? "•" : "→"}</span>
                </Link>
              );
            })}
          </nav>
        </div>
      )}
    </header>
  );
}
