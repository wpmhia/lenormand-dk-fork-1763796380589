import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { BrandMark } from "@/components/BrandMark";

export function Footer() {
  return (
    <footer className="mt-4 border-t border-border/50 bg-gradient-to-b from-transparent to-teal/15">
      <div className="container py-9 md:py-12">
        <div className="grid grid-cols-2 gap-x-6 gap-y-8 md:grid-cols-3 md:gap-8">
          <div className="col-span-2 md:col-span-1">
            <Link href="/" className="inline-flex items-center gap-2 font-display text-xl tracking-wide text-foreground transition-opacity hover:opacity-80">
              <BrandMark className="h-5 w-5" />
              Lenormand
            </Link>
            <p className="mt-2 max-w-[20rem] text-xs leading-5 text-muted-foreground">
              Traditional Lenormand, interpreted on your own device. Your cards, your question, your reading.
            </p>
          </div>

          <div>
            <h2 className="mb-2.5 text-xs font-medium text-muted-foreground">
              Explore
            </h2>
            <ul className="space-y-2 text-sm">
              <li><Link href="/" className="text-muted-foreground hover:text-primary">Home</Link></li>
              <li><Link href="/read/new" className="text-muted-foreground hover:text-primary">Reading</Link></li>
              <li><Link href="/history" className="text-muted-foreground hover:text-primary">History</Link></li>
              <li><Link href="/cards" className="text-muted-foreground hover:text-primary">Cards</Link></li>
              <li><Link href="/learn" className="text-muted-foreground hover:text-primary">Learn</Link></li>
            </ul>
          </div>

          <div>
            <h2 className="mb-2.5 text-xs font-medium text-muted-foreground">
              Links
            </h2>
            <ul className="space-y-2 text-sm">
              <li><Link href="/about" className="text-muted-foreground hover:text-primary">About</Link></li>
              <li>
                <Link href="/support" className="inline-flex items-center gap-1 text-muted-foreground hover:text-primary">
                  Support <ArrowUpRight className="size-3" aria-hidden="true" />
                </Link>
              </li>
              <li><Link href="/how-readings-work" className="text-muted-foreground hover:text-primary">How readings work</Link></li>
              <li><Link href="/mcp" className="text-muted-foreground hover:text-primary">MCP / AI Integration</Link></li>
              <li><Link href="/privacy" className="text-muted-foreground hover:text-primary">Privacy</Link></li>
              <li><Link href="/terms" className="text-muted-foreground hover:text-primary">Terms</Link></li>
            </ul>
          </div>
        </div>

        <div className="mt-8 flex flex-col gap-2 border-t border-border/40 pt-4 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
          <p>Made by <a href="https://humanstack.dk" className="underline underline-offset-2 hover:text-foreground">Humanstack</a></p>
          <p>© {new Date().getFullYear()} Lenormand</p>
        </div>
      </div>
    </footer>
  );
}
