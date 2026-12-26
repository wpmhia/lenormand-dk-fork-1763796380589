import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { BrandMark } from "@/components/BrandMark";

const EXPLORE_LINKS = [
  { href: "/", label: "Home" },
  { href: "/read/new", label: "New reading" },
  { href: "/history", label: "History" },
  { href: "/cards", label: "Cards" },
  { href: "/learn", label: "Learn" },
] as const;

const TECHNOLOGY_LINKS = [
  { href: "/mcp", label: "MCP" },
  { href: "/how-readings-work", label: "How readings work" },
  { href: "/privacy", label: "Privacy" },
  { href: "/terms", label: "Terms" },
] as const;

function FooterLink({ href, label }: { href: string; label: string }) {
  return (
    <li>
      <Link href={href} className="text-muted-foreground hover:text-primary">
        {label}
      </Link>
    </li>
  );
}

export function Footer() {
  return (
    <footer className="mt-4 border-t border-border/50 bg-gradient-to-b from-transparent to-teal/15">
      <div className="container py-9 md:py-12">
        <div className="grid gap-x-8 gap-y-8 md:grid-cols-12">
          <div className="md:col-span-4">
            <Link
              href="/"
              aria-label="Lenormand home"
              className="inline-flex items-center gap-2 font-display text-xl tracking-wide text-foreground transition-opacity hover:opacity-80"
            >
              <BrandMark className="h-5 w-5" />
              Lenormand
            </Link>
            <p className="mt-2 max-w-[21rem] text-xs leading-5 text-muted-foreground">
              Traditional Lenormand readings in your browser and through your
              favourite AI assistant. Your cards, your question, your reading.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-x-6 gap-y-8 sm:grid-cols-3 md:col-span-8">
            <div>
              <h2 className="mb-2.5 text-xs font-medium text-muted-foreground">
                Explore
              </h2>
              <ul className="space-y-2 text-sm">
                {EXPLORE_LINKS.map((link) => (
                  <FooterLink key={link.href} {...link} />
                ))}
              </ul>
            </div>

            <div>
              <h2 className="mb-2.5 text-xs font-medium text-muted-foreground">
                Technology
              </h2>
              <ul className="space-y-2 text-sm">
                {TECHNOLOGY_LINKS.map((link) => (
                  <FooterLink key={link.href} {...link} />
                ))}
              </ul>
            </div>

            <div>
              <h2 className="mb-2.5 text-xs font-medium text-muted-foreground">
                Lenormand
              </h2>
              <ul className="space-y-2 text-sm">
                <FooterLink href="/about" label="About" />
                <li>
                  <a
                    href="https://www.reddit.com/r/LenormandIntelligence/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-muted-foreground hover:text-primary"
                  >
                    Community
                    <ArrowUpRight className="size-3" aria-hidden="true" />
                  </a>
                </li>
                <FooterLink href="/support" label="Support" />
              </ul>
            </div>
          </div>
        </div>

        <div className="mt-8 flex flex-col gap-2 border-t border-border/40 pt-4 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
          <p>
            Made by{" "}
            <a
              href="https://humanstack.dk"
              className="underline underline-offset-2 hover:text-foreground"
            >
              Humanstack
            </a>{" "}
            for Élise Laurent
          </p>
          <p>© {new Date().getFullYear()} Lenormand</p>
        </div>
      </div>
    </footer>
  );
}
